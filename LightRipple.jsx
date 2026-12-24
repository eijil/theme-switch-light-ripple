import React, { useEffect, useRef } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createOptics } from './optics.js'
import './ripple.css'

// Render two isolated copies of the visible viewport. No live theme mutation during capture.
async function pageImages(element, themes, w, h, scale) {
  const copy = element.cloneNode(true)
  copy
    .querySelectorAll('script,iframe,[data-ripple-exclude]')
    .forEach((n) => n.remove())
  // SVG rasterization may use a higher device scale. Resolve media queries
  // and viewport lengths against the live window, not the image's backing size.
  function viewportRules(rules) {
    return Array.from(rules, (rule) => {
      if (rule instanceof CSSMediaRule)
        return matchMedia(rule.conditionText).matches
          ? viewportRules(rule.cssRules)
          : ''
      return rule.cssText.replace(
        /(\d*\.?\d+)(vw|vh)\b/g,
        (_, n, u) => (Number(n) * (u === 'vw' ? w : h)) / 100 + 'px',
      )
    }).join('\n')
  }
  const styles = document.createElement('style')
  styles.textContent =
    Array.from(document.styleSheets, (sheet) => {
      try {
        return viewportRules(sheet.cssRules)
      } catch {
        return ''
      }
    }).join('\n') + '\n*{animation:none!important;transition:none!important}'
  const viewport = document.createElement('div')
  const base = getComputedStyle(element)
  viewport.append(styles, copy)
  const rect = element.getBoundingClientRect()
  viewport.style.cssText =
    'position:relative;overflow:hidden;width:100%;height:100%'
  for (const prop of [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'fontStyle',
    'textRendering',
    'fontKerning',
    'fontFeatureSettings',
  ])
    viewport.style[prop] = base[prop]
  copy.style.cssText +=
    ';position:absolute;left:' +
    rect.left +
    'px;top:' +
    rect.top +
    'px;width:' +
    rect.width +
    'px'
  // Re-position sticky elements at their actual on-screen locations inside the snapshot.
  const originals = element.querySelectorAll('[data-ripple-sticky]')
  copy.querySelectorAll('[data-ripple-sticky]').forEach((node, i) => {
    const box = originals[i].getBoundingClientRect()
    const spacer = document.createElement('div')
    spacer.style.height = box.height + 'px'
    node.before(spacer)
    node.style.position = 'absolute'
    node.style.inset = 'auto'
    node.style.top = box.top - rect.top + 'px'
    node.style.left = box.left - rect.left + 'px'
    node.style.width = box.width + 'px'
  })
  const serializer = new XMLSerializer()
  return Promise.all(
    themes.map(async (theme) => {
      copy.dataset.theme = theme
      const body = serializer.serializeToString(viewport)
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><foreignObject width="100%" height="100%">${body}</foreignObject></svg>`
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode()
      return img
    }),
  )
}

export function LightRipple({
  theme,
  onChange,
  duration = 1650,
  particles = true,
  effect = 'smooth',
  palette = 'aurora',
  direction = 'bottom',
  children,
  triggerRef,
  ...buttonProps
}) {
  const canvas = useRef(null)
  const engine = useRef(null)
  const current = useRef(null)
  useEffect(() => {
    const el = canvas.current
    function init() {
      try {
        engine.current = createOptics(el)
      } catch (e) {
        console.warn(e)
      }
    }
    function stop() {
      current.current?.finish()
    }
    init()
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const events = ['resize', 'scroll', 'pagehide']
    events.forEach((k) => window.addEventListener(k, stop))
    media.addEventListener('change', stop)
    el.addEventListener('webglcontextlost', stop)
    el.addEventListener('webglcontextrestored', init)
    return () => {
      events.forEach((k) => window.removeEventListener(k, stop))
      media.removeEventListener('change', stop)
      el.removeEventListener('webglcontextlost', stop)
      el.removeEventListener('webglcontextrestored', init)
      current.current?.finish(false)
      engine.current?.dispose()
      engine.current = null
    }
  }, [])
  async function toggle(e) {
    if (current.current) return
    const next = theme === 'light' ? 'dark' : 'light'
    const page = e.currentTarget.closest('[data-theme]')
    const ms = (e.shiftKey ? 3 : 1) * duration
    const renderer = engine.current
    const el = canvas.current
    // Commit under the snapshot without replaying the old theme's CSS transitions.
    let committed = false
    function commitTheme() {
      if (committed) return
      committed = true
      const mark = page && !page.hasAttribute('data-lr-commit')
      if (mark) page.setAttribute('data-lr-commit', '')
      try {
        flushSync(() => onChange(next))
        // Force the new colors to resolve before restoring normal hover transitions.
        if (page) void page.offsetWidth
      } finally {
        if (mark) page.removeAttribute('data-lr-commit')
      }
    }
    if (
      !page ||
      !Number.isFinite(ms) ||
      ms <= 0 ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      commitTheme()
      return
    }
    function fallback() {
      if (!document.startViewTransition) {
        commitTheme()
        return
      }
      const root = document.documentElement
      root.classList.add('lr-simple')
      root.style.setProperty('--lr-duration', ms + 'ms')
      const tr = document.startViewTransition(commitTheme)
      const job = { finish: () => tr.skipTransition() }
      current.current = job
      tr.finished.finally(() => {
        root.classList.remove('lr-simple')
        root.style.removeProperty('--lr-duration')
        if (current.current === job) current.current = null
      })
    }
    if (!renderer) {
      fallback()
      return
    }
    const w = innerWidth,
      h = innerHeight
    // Measure before awaiting snapshots. Client coordinates and the overlay
    // both use viewport pixels, including after scrolling and on HiDPI screens.
    let origin = null
    if (direction === 'click') {
      const box = e.currentTarget.getBoundingClientRect()
      const x = e.detail ? e.clientX : box.left + box.width / 2
      const y = e.detail ? e.clientY : box.top + box.height / 2
      origin = [
        Math.min(1, Math.max(0, x / w)),
        1 - Math.min(1, Math.max(0, y / h)),
      ]
    }
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (w * h)))
    let frame, started
    const session = {
      finish(commit = true) {
        if (current.current !== session) return
        current.current = null
        cancelAnimationFrame(frame)
        try {
          if (commit) commitTheme()
        } finally {
          el.style.visibility = 'hidden'
          el.style.opacity = '0'
          renderer.release()
        }
      },
    }
    current.current = session
    try {
      const images = await pageImages(page, [theme, next], w, h, scale)
      if (current.current !== session) return
      el.width = Math.round(w * scale)
      el.height = Math.round(h * scale)
      renderer.setup(
        images,
        w,
        h,
        next === 'light',
        particles,
        effect,
        palette,
        direction,
        origin,
      )
      function draw(now) {
        started ??= now
        const t = (now - started) / ms
        if (t >= 1) {
          session.finish()
          return
        }
        // Allow the browser to paint the live theme before handing off. The
        // short blend also masks antialiasing and hover differences in the SVG.
        if (t >= 0.82 && !committed) {
          commitTheme()
          if (current.current !== session) return
        }
        renderer.draw(t)
        const fade = Math.min(1, ((1 - t) * ms) / Math.min(ms * 0.1, 150))
        el.style.opacity = String(fade * fade * (3 - 2 * fade))
        el.style.visibility = 'visible'
        frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    } catch (error) {
      if (current.current !== session) return
      console.warn('Using simplified ripple', error)
      session.finish(false)
      fallback()
    }
  }
  return (
    <>
      {typeof document !== 'undefined' &&
        createPortal(
          <canvas
            width="1"
            height="1"
            ref={canvas}
            className="lr-optics"
            aria-hidden="true"
          />,
          document.body,
        )}
      <button ref={triggerRef} type="button" {...buttonProps} onClick={toggle}>
        {children}
      </button>
    </>
  )
}
