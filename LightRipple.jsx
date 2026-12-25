import React, { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { createOptics } from './optics.js'
import './ripple.css'

// Render two isolated copies of the visible viewport. No live theme mutation during capture.
async function pageImages(element, themes, bounds, scale) {
  const { width: w, height: h } = bounds
  // WebKit can paint positioned HTML inside foreignObject without applying
  // the SVG viewBox scale. Keep its layout and image in the same CSS pixels.
  // WebGL samples the whole texture regardless of the output pixel density.
  const webkit =
    navigator.vendor?.startsWith('Apple') ||
    CSS.supports('-webkit-touch-callout', 'none')
  const imageScale = webkit ? 1 : scale
  const imageWidth = Math.max(1, Math.round(w * imageScale))
  const imageHeight = Math.max(1, Math.round(h * imageScale))
  const viewBox = webkit
    ? ''
    : `viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"`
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
        (_, n, u) =>
          (Number(n) * (u === 'vw' ? window.innerWidth : window.innerHeight)) /
            100 +
          'px',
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
  viewport.style.cssText = `position:relative;overflow:clip;width:${w}px;height:${h}px;margin:0;padding:0;border:0`
  for (const prop of [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'lineHeight',
    'letterSpacing',
    'fontStyle',
    // The SVG has no body to inherit the live page’s text antialiasing.
    'webkitFontSmoothing',
    'MozOsxFontSmoothing',
    'textRendering',
    'fontKerning',
    'fontFeatureSettings',
  ])
    viewport.style[prop] = base[prop]
  // Both rectangles are in client coordinates. Keep the measured border box
  // even when the wrapper has padding, margins or a left scrollbar gutter.
  Object.assign(copy.style, {
    position: 'absolute',
    inset: 'auto',
    margin: '0',
    boxSizing: 'border-box',
    left: rect.left - bounds.left + 'px',
    top: rect.top - bounds.top + 'px',
    width: rect.width + 'px',
  })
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
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${imageWidth}" height="${imageHeight}" ${viewBox}><foreignObject width="${w}" height="${h}">${body}</foreignObject></svg>`
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode()
      return img
    }),
  )
}

// Keep one out-of-flow surface for all mounted switches. Never insert or
// remove page nodes on click, even if the app has not loaded the stylesheet.
let shared
function createOverlay() {
  const canvas = document.createElement('canvas')
  canvas.className = 'lr-optics'
  canvas.setAttribute('aria-hidden', 'true')
  canvas.setAttribute('data-ripple-exclude', '')
  canvas.width = canvas.height = 1
  canvas.style.cssText = `
    position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;
    display:block;margin:0;padding:0;border:0;contain:strict;pointer-events:none;
    z-index:2147483646;visibility:hidden;transition:none!important;`
  document.body.append(canvas)
  const overlay = { canvas, renderer: null, job: null, users: 0, dispose }
  function init() {
    try {
      overlay.renderer = createOptics(canvas)
    } catch (error) {
      console.warn(error)
    }
  }
  function stop() {
    overlay.job?.finish()
  }
  function lost(event) {
    event.preventDefault()
    stop()
    overlay.renderer = null
  }
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const events = ['resize', 'scroll', 'pagehide']
  events.forEach((k) => window.addEventListener(k, stop))
  media.addEventListener('change', stop)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', init)
  init()
  function dispose() {
    events.forEach((k) => window.removeEventListener(k, stop))
    media.removeEventListener('change', stop)
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', init)
    overlay.renderer?.dispose()
    canvas.remove()
  }
  return overlay
}

export function LightRipple({
  theme,
  onChange,
  duration = 1650,
  particles = true,
  edgeLight = true,
  springStrength = 1,
  effect = 'smooth',
  palette = 'aurora',
  direction = 'bottom',
  children,
  triggerRef,
  ...buttonProps
}) {
  const owner = useRef(null)
  useEffect(() => {
    const overlay = (shared ??= createOverlay())
    owner.current = overlay
    overlay.users++
    return () => {
      owner.current = null
      if (overlay.job?.owner === owner) overlay.job.finish(false)
      if (--overlay.users === 0) {
        overlay.dispose()
        shared = null
      }
    }
  }, [])
  async function toggle(e) {
    const overlay = owner.current
    if (overlay?.job) return
    const next = theme === 'light' ? 'dark' : 'light'
    const page = e.currentTarget.closest('[data-theme]')
    const ms = (e.shiftKey ? 3 : 1) * duration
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
      !overlay ||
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
      const tr = document.startViewTransition(() => {
        if (owner.current === overlay) commitTheme()
      })
      const job = { owner, finish: () => tr.skipTransition() }
      overlay.job = job
      tr.finished.finally(() => {
        root.classList.remove('lr-simple')
        root.style.removeProperty('--lr-duration')
        if (overlay.job === job) overlay.job = null
      })
    }
    const { canvas: el, renderer } = overlay
    // A fixed surface excludes classic scrollbars, unlike window.innerWidth.
    // Use its exact box for capture, pointer coordinates and WebGL.
    const bounds = el.getBoundingClientRect()
    const { width: w, height: h } = bounds
    if (!renderer || !w || !h) {
      fallback()
      return
    }
    // Measure before awaiting snapshots. Client coordinates and the overlay
    // both use viewport pixels, including after scrolling and on HiDPI screens.
    let origin = null
    if (direction === 'click') {
      const box = e.currentTarget.getBoundingClientRect()
      const x = e.detail ? e.clientX : box.left + box.width / 2
      const y = e.detail ? e.clientY : box.top + box.height / 2
      origin = [
        Math.min(1, Math.max(0, (x - bounds.left) / w)),
        1 - Math.min(1, Math.max(0, (y - bounds.top) / h)),
      ]
    }
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (w * h)))
    let frame, started
    const session = {
      owner,
      finish(commit = true) {
        if (overlay.job !== session) return
        overlay.job = null
        cancelAnimationFrame(frame)
        try {
          if (commit) commitTheme()
        } finally {
          el.style.visibility = 'hidden'
          el.style.opacity = '0'
          renderer.release()
          el.width = el.height = 1
        }
      },
    }
    overlay.job = session
    try {
      const images = await pageImages(page, [theme, next], bounds, scale)
      if (overlay.job !== session) return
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
        edgeLight,
        springStrength,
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
          if (overlay.job !== session) return
        }
        renderer.draw(t)
        const fade = Math.min(1, ((1 - t) * ms) / Math.min(ms * 0.1, 150))
        el.style.opacity = String(fade * fade * (3 - 2 * fade))
        el.style.visibility = 'visible'
        frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
    } catch (error) {
      if (overlay.job !== session) return
      console.warn('Using simplified ripple', error)
      session.finish(false)
      fallback()
    }
  }
  return (
    <button ref={triggerRef} type="button" {...buttonProps} onClick={toggle}>
      {children}
    </button>
  )
}
