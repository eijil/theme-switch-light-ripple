import { createOptics } from './optics.js'

const fontDataCache = new Map()
const externalSheetCache = new Map()
const STYLE_TOKEN = '__LR_STYLE_SLOT__'
const ENCODED_STYLE_TOKEN = encodeURIComponent(
  `<style xmlns="http://www.w3.org/1999/xhtml">${STYLE_TOKEN}</style>`,
)
const ENCODED_STYLE_TOKEN_PLAIN = encodeURIComponent(
  `<style>${STYLE_TOKEN}</style>`,
)

const styleCaches = new Map()
let warmScheduled = false

function rewriteRuleText(text) {
  return text
    .replace(/:root\b/g, '[data-lr-root]')
    .replace(
      /(\d*\.?\d+)(vw|vh)\b/g,
      (_, n, u) =>
        (Number(n) * (u === 'vw' ? window.innerWidth : window.innerHeight)) /
          100 +
        'px',
    )
}

function normalizeFontName(name) {
  return (name || '').replace(/^['"]|['"]$/g, '').trim().toLowerCase()
}

function normalizeUnicodeRange(range) {
  return (range || '')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/(u\+|-)0+([0-9a-f])/g, '$1$2')
}

function parseWeightRange(weight) {
  const raw = (weight || '400').trim().toLowerCase()
  if (raw === 'normal') return [400, 400]
  if (raw === 'bold') return [700, 700]
  const nums = raw.match(/\d+/g)?.map(Number)
  if (!nums?.length) return [400, 400]
  return nums.length === 1 ? [nums[0], nums[0]] : [nums[0], nums[1]]
}

function weightsOverlap(a, b) {
  return a[0] <= b[1] && b[0] <= a[1]
}

function getLoadedFonts() {
  if (typeof document === 'undefined' || !document.fonts) return []
  const loaded = []
  for (const face of document.fonts) {
    if (face.status !== 'loaded') continue
    loaded.push({
      family: normalizeFontName(face.family),
      style: (face.style || 'normal').toLowerCase(),
      weight: parseWeightRange(face.weight),
      weightRaw: (face.weight || '400').trim(),
      unicodeRange: normalizeUnicodeRange(face.unicodeRange),
    })
  }
  return loaded
}

function extractUnicodeRange(rule) {
  const prop = rule.style.getPropertyValue('unicode-range')
  if (prop) return normalizeUnicodeRange(prop)
  const match = rule.cssText.match(/unicode-range\s*:\s*([^;}]+)/i)
  return match ? normalizeUnicodeRange(match[1]) : ''
}

function isFontRuleLoaded(rule, loadedFonts) {
  if (!loadedFonts.length) return false
  const family = normalizeFontName(rule.style.getPropertyValue('font-family'))
  if (!family) return false
  const style = (rule.style.getPropertyValue('font-style') || 'normal')
    .trim()
    .toLowerCase()
  const weight = parseWeightRange(
    rule.style.getPropertyValue('font-weight') || '400',
  )
  const range = extractUnicodeRange(rule)
  return loadedFonts.some((face) => {
    if (face.family !== family) return false
    if (face.style !== style) return false
    if (!weightsOverlap(weight, face.weight)) return false
    if (range && face.unicodeRange && face.unicodeRange !== range) return false
    return true
  })
}

function fetchFontDataUrl(absUrl) {
  if (fontDataCache.has(absUrl)) return fontDataCache.get(absUrl)
  const task = fetch(absUrl)
    .then((res) => (res.ok ? res.blob() : null))
    .then(
      (blob) =>
        blob &&
        new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () =>
            resolve(typeof reader.result === 'string' ? reader.result : null)
          reader.onerror = () => resolve(null)
          reader.readAsDataURL(blob)
        }),
    )
    .catch(() => null)
  fontDataCache.set(absUrl, task)
  return task
}

function fetchExternalSheet(href) {
  if (externalSheetCache.has(href)) return externalSheetCache.get(href)
  const task = fetch(href)
    .then((res) => (res.ok ? res.text() : ''))
    .catch(() => '')
  externalSheetCache.set(href, task)
  return task
}

async function inlineFontRule(cssText, baseHref) {
  const urlPattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g
  const matches = Array.from(cssText.matchAll(urlPattern))
  if (!matches.length) return cssText
  const replacements = await Promise.all(
    matches.map(async (match) => {
      const raw = match[2].trim()
      if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) {
        return match[0]
      }
      try {
        const absUrl = new URL(raw, baseHref).href
        const dataUrl = await fetchFontDataUrl(absUrl)
        return dataUrl ? `url("${dataUrl}")` : match[0]
      } catch {
        return match[0]
      }
    }),
  )
  let index = 0
  return cssText.replace(urlPattern, () => replacements[index++])
}

function viewportRules(rules, baseHref, fontTasks, loadedFonts) {
  return Array.from(rules, (rule) => {
    if (
      typeof CSSImportRule !== 'undefined' &&
      rule instanceof CSSImportRule &&
      rule.styleSheet
    ) {
      try {
        const inner = viewportRules(
          rule.styleSheet.cssRules,
          rule.styleSheet.href || baseHref,
          fontTasks,
          loadedFonts,
        )
        return rule.layerName ? `@layer ${rule.layerName} { ${inner} }` : inner
      } catch {
        return ''
      }
    }
    if (
      fontTasks &&
      typeof CSSFontFaceRule !== 'undefined' &&
      rule instanceof CSSFontFaceRule
    ) {
      if (!isFontRuleLoaded(rule, loadedFonts)) return ''
      const token = `__LR_FONT_${fontTasks.length}__`
      fontTasks.push({ token, promise: inlineFontRule(rule.cssText, baseHref) })
      return token
    }
    if (rule instanceof CSSMediaRule)
      return matchMedia(rule.conditionText).matches
        ? viewportRules(rule.cssRules, baseHref, fontTasks, loadedFonts)
        : ''
    if (
      typeof CSSSupportsRule !== 'undefined' &&
      rule instanceof CSSSupportsRule
    )
      return CSS.supports(rule.conditionText)
        ? viewportRules(rule.cssRules, baseHref, fontTasks, loadedFonts)
        : ''
    if (
      typeof CSSLayerBlockRule !== 'undefined' &&
      rule instanceof CSSLayerBlockRule
    ) {
      const inner = viewportRules(
        rule.cssRules,
        baseHref,
        fontTasks,
        loadedFonts,
      )
      return rule.name
        ? `@layer ${rule.name} { ${inner} }`
        : `@layer { ${inner} }`
    }
    return rewriteRuleText(rule.cssText)
  }).join('\n')
}

function getStyleSignature(embedFonts, loadedFonts) {
  const sheets = Array.from(document.styleSheets)
  const parts = [
    embedFonts ? '1' : '0',
    window.innerWidth,
    window.innerHeight,
    sheets.length,
  ]
  const inlineTexts = []
  for (const sheet of sheets) {
    let ruleCount = -1
    try {
      ruleCount = sheet.cssRules.length
    } catch {
      // Cross-origin sheet.
    }
    parts.push(sheet.disabled ? 'd' : 'e', sheet.href || '', ruleCount)
    if (!sheet.href && sheet.ownerNode) {
      inlineTexts.push(sheet.ownerNode.textContent || '')
    }
  }
  if (embedFonts) {
    parts.push(
      loadedFonts
        .map((f) => `${f.family}|${f.style}|${f.weightRaw}|${f.unicodeRange}`)
        .join(';'),
    )
  }
  return { key: parts.join('\0'), inlineTexts }
}

function sameInlineTexts(a, b) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function collectEncodedStyle(embedFonts) {
  const loadedFonts = embedFonts ? getLoadedFonts() : []
  const sig = getStyleSignature(embedFonts, loadedFonts)
  const cached = styleCaches.get(embedFonts)
  if (
    cached &&
    cached.key === sig.key &&
    sameInlineTexts(cached.inlineTexts, sig.inlineTexts)
  ) {
    return cached.promise
  }

  const promise = (async () => {
    const fontTasks = embedFonts ? [] : null
    const sheetTexts = await Promise.all(
      Array.from(document.styleSheets, async (sheet) => {
        if (sheet.disabled) return ''
        const baseHref = sheet.href || location.href
        try {
          return viewportRules(sheet.cssRules, baseHref, fontTasks, loadedFonts)
        } catch {
          if (!sheet.href) return ''
          const raw = await fetchExternalSheet(sheet.href)
          if (!raw) return ''
          try {
            const parsed = new CSSStyleSheet()
            parsed.replaceSync(raw)
            return viewportRules(
              parsed.cssRules,
              baseHref,
              fontTasks,
              loadedFonts,
            )
          } catch {
            return embedFonts ? inlineFontRule(raw, baseHref) : ''
          }
        }
      }),
    )
    let css =
      sheetTexts.join('\n') +
      '\n*{animation:none!important;transition:none!important}'
    if (fontTasks?.length) {
      const resolved = await Promise.all(fontTasks.map((item) => item.promise))
      fontTasks.forEach((item, i) => {
        css = css.replace(item.token, () => resolved[i])
      })
    }
    const styleEl = document.createElement('style')
    styleEl.textContent = css
    const serialized = new XMLSerializer().serializeToString(styleEl)
    return encodeURIComponent(serialized)
  })()

  styleCaches.set(embedFonts, {
    key: sig.key,
    inlineTexts: sig.inlineTexts,
    promise,
  })
  promise.catch(() => {
    if (styleCaches.get(embedFonts)?.promise === promise) {
      styleCaches.delete(embedFonts)
    }
  })
  return promise
}

function scheduleWarmCache() {
  if (warmScheduled || typeof document === 'undefined') return
  warmScheduled = true
  const run = () => {
    void collectEncodedStyle(true).catch(() => {})
  }
  const idle = () => {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(run, { timeout: 1500 })
    } else {
      setTimeout(run, 300)
    }
  }
  if (document.fonts?.ready) {
    document.fonts.ready.then(idle, idle)
  } else {
    idle()
  }
}

function replaceCanvases(sourceRoot, copyRoot) {
  const originals = Array.from(sourceRoot.querySelectorAll('canvas')).filter(
    (node) => !node.closest('[data-ripple-exclude]'),
  )
  if (!originals.length) return
  const clones = copyRoot.querySelectorAll('canvas')
  clones.forEach((clone, i) => {
    const orig = originals[i]
    if (!orig || !orig.width || !orig.height) return
    try {
      const url = orig.toDataURL()
      const img = document.createElement('img')
      img.src = url
      img.className = orig.className
      img.style.cssText = orig.style.cssText
      const box = orig.getBoundingClientRect()
      if (!img.style.width && box.width) img.style.width = box.width + 'px'
      if (!img.style.height && box.height) img.style.height = box.height + 'px'
      clone.replaceWith(img)
    } catch {
      // Skip cross-origin tainted canvases.
    }
  })
}

function repositionSticky(sourceRoot, copyRoot, refRect) {
  const originals = Array.from(
    sourceRoot.querySelectorAll('[data-ripple-sticky]'),
  ).filter((node) => !node.closest('[data-ripple-exclude]'))
  if (!originals.length) return
  copyRoot.querySelectorAll('[data-ripple-sticky]').forEach((node, i) => {
    const orig = originals[i]
    if (!orig) return
    const box = orig.getBoundingClientRect()
    const spacer = document.createElement('div')
    spacer.style.height = box.height + 'px'
    node.before(spacer)
    node.style.position = 'absolute'
    node.style.inset = 'auto'
    node.style.top = box.top - refRect.top + 'px'
    node.style.left = box.left - refRect.left + 'px'
    node.style.width = box.width + 'px'
  })
}

function collectScrollEntries(sourceRoot) {
  const entries = []
  const walker = document.createTreeWalker(
    sourceRoot,
    NodeFilter.SHOW_ELEMENT,
    {
      acceptNode(node) {
        const tag = node.tagName
        if (
          tag === 'SVG' ||
          tag === 'svg' ||
          tag === 'SCRIPT' ||
          tag === 'IFRAME' ||
          node.hasAttribute('data-ripple-exclude')
        ) {
          return NodeFilter.FILTER_REJECT
        }
        return NodeFilter.FILTER_ACCEPT
      },
    },
  )
  let current = walker.nextNode()
  while (current) {
    if (current.scrollTop || current.scrollLeft) {
      const path = []
      let cursor = current
      while (cursor && cursor !== sourceRoot) {
        const parent = cursor.parentElement
        if (!parent) break
        path.push(Array.prototype.indexOf.call(parent.children, cursor))
        cursor = parent
      }
      if (cursor === sourceRoot) {
        path.reverse()
        entries.push({
          node: current,
          path,
          dx: -current.scrollLeft,
          dy: -current.scrollTop,
        })
      }
    }
    current = walker.nextNode()
  }
  return entries
}

function applyScrollEntries(copyRoot, entries) {
  if (!entries.length) return
  for (let i = entries.length - 1; i >= 0; i--) {
    const { node: src, path, dx, dy } = entries[i]
    let dst = copyRoot
    for (const idx of path) {
      dst = dst?.children[idx]
      if (!dst) break
    }
    if (!dst) continue
    Array.from(dst.children).forEach((child, idx) => {
      const origChild = src.children[idx]
      if (origChild && getComputedStyle(origChild).position === 'fixed') return
      child.style.translate = `${dx}px ${dy}px`
    })
    dst.style.overflow = 'hidden'
  }
}

function createStyleSlot() {
  const slot = document.createElement('style')
  slot.textContent = STYLE_TOKEN
  return slot
}

function buildSnapshotRoot(element, bounds) {
  const { width: w, height: h } = bounds
  const isDocRoot = element === document.documentElement
  const styleSlot = createStyleSlot()

  if (isDocRoot) {
    const scrollEntries = collectScrollEntries(document.body)
    const htmlCopy = element.cloneNode(false)
    htmlCopy.setAttribute('data-lr-root', '')
    const head = document.createElement('head')
    head.append(styleSlot)
    const bodyCopy = document.body.cloneNode(true)
    applyScrollEntries(bodyCopy, scrollEntries)
    bodyCopy
      .querySelectorAll('script,iframe,[data-ripple-exclude]')
      .forEach((n) => n.remove())
    replaceCanvases(document.body, bodyCopy)
    const bodyRect = document.body.getBoundingClientRect()
    repositionSticky(document.body, bodyCopy, bodyRect)
    Object.assign(htmlCopy.style, {
      width: w + 'px',
      height: h + 'px',
      margin: '0',
      padding: '0',
      overflow: 'clip',
      position: 'relative',
    })
    if (window.scrollX || window.scrollY) {
      Object.assign(bodyCopy.style, {
        position: 'relative',
        left: bodyRect.left - bounds.left + 'px',
        top: bodyRect.top - bounds.top + 'px',
      })
    }
    htmlCopy.append(head, bodyCopy)
    return { root: htmlCopy, targetCopy: htmlCopy }
  }

  const scrollEntries = collectScrollEntries(element)
  const copy = element.cloneNode(true)
  copy.setAttribute('data-lr-root', '')
  applyScrollEntries(copy, scrollEntries)
  copy
    .querySelectorAll('script,iframe,[data-ripple-exclude]')
    .forEach((n) => n.remove())
  replaceCanvases(element, copy)
  const viewport = document.createElement('div')
  const base = getComputedStyle(element)
  viewport.append(styleSlot, copy)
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
  repositionSticky(element, copy, rect)
  return { root: viewport, targetCopy: copy }
}

function getSvgMetrics(bounds, scale) {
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
  const rootFontSize = getComputedStyle(document.documentElement).fontSize
  return { w, h, imageWidth, imageHeight, viewBox, rootFontSize }
}

async function decodeSnapshotRoot(root, metrics, encodedStyle) {
  const body = new XMLSerializer().serializeToString(root)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${metrics.imageWidth}" height="${metrics.imageHeight}" ${metrics.viewBox} style="font-size:${metrics.rootFontSize}"><foreignObject width="${metrics.w}" height="${metrics.h}">${body}</foreignObject></svg>`
  let encoded = encodeURIComponent(svg)
  if (encoded.includes(ENCODED_STYLE_TOKEN)) {
    encoded = encoded.replace(ENCODED_STYLE_TOKEN, () => encodedStyle)
  } else {
    encoded = encoded.replace(ENCODED_STYLE_TOKEN_PLAIN, () => encodedStyle)
  }
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encoded
  await img.decode()
  return img
}

// Capture a single live snapshot of the visible viewport.
async function captureSnapshot(element, bounds, scale, encodedStylePromise) {
  const metrics = getSvgMetrics(bounds, scale)
  const { root } = buildSnapshotRoot(element, bounds)
  const encodedStyle = await encodedStylePromise
  return decodeSnapshotRoot(root, metrics, encodedStyle)
}

// Fast path when both states are purely determined by a root attribute flip
// (e.g. legacy <LightRipple theme onChange>): single DOM clone + parallel decode.
async function captureAttributePair(
  element,
  bounds,
  scale,
  encodedStylePromise,
  attr,
  values,
) {
  const metrics = getSvgMetrics(bounds, scale)
  const { root, targetCopy } = buildSnapshotRoot(element, bounds)
  const encodedStyle = await encodedStylePromise
  const serializer = new XMLSerializer()
  const encodedSvgs = values.map((val) => {
    targetCopy.setAttribute(attr, val)
    const body = serializer.serializeToString(root)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${metrics.imageWidth}" height="${metrics.imageHeight}" ${metrics.viewBox} style="font-size:${metrics.rootFontSize}"><foreignObject width="${metrics.w}" height="${metrics.h}">${body}</foreignObject></svg>`
    let encoded = encodeURIComponent(svg)
    if (encoded.includes(ENCODED_STYLE_TOKEN)) {
      encoded = encoded.replace(ENCODED_STYLE_TOKEN, () => encodedStyle)
    } else {
      encoded = encoded.replace(ENCODED_STYLE_TOKEN_PLAIN, () => encodedStyle)
    }
    return encoded
  })
  return Promise.all(
    encodedSvgs.map(async (encoded) => {
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encoded
      await img.decode()
      return img
    }),
  )
}

function parseColorLightness(color) {
  if (!color || color === 'transparent') return null
  const rgb = color.match(
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+%?))?\s*\)/i,
  )
  if (rgb) {
    const a = rgb[4]
      ? rgb[4].endsWith('%')
        ? parseFloat(rgb[4]) / 100
        : parseFloat(rgb[4])
      : 1
    if (a < 0.5) return null
    return (
      (0.2126 * parseFloat(rgb[1]) +
        0.7152 * parseFloat(rgb[2]) +
        0.0722 * parseFloat(rgb[3])) /
      255
    )
  }
  const srgb = color.match(
    /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)/i,
  )
  if (srgb) {
    const a = srgb[4]
      ? srgb[4].endsWith('%')
        ? parseFloat(srgb[4]) / 100
        : parseFloat(srgb[4])
      : 1
    if (a < 0.5) return null
    return (
      0.2126 * parseFloat(srgb[1]) +
      0.7152 * parseFloat(srgb[2]) +
      0.0722 * parseFloat(srgb[3])
    )
  }
  return null
}

// Estimate destination brightness (0..1) from computed background color first
// (zero GPU readback), falling back to a tiny image sample only when needed.
function estimateLightness(page, img) {
  for (const el of [page, document.body, document.documentElement]) {
    if (!el) continue
    const luma = parseColorLightness(getComputedStyle(el).backgroundColor)
    if (luma !== null) return luma
  }
  try {
    const sample = document.createElement('canvas')
    sample.width = sample.height = 4
    const ctx = sample.getContext('2d', { willReadFrequently: true })
    if (!ctx) return 0.5
    ctx.drawImage(img, 0, 0, 4, 4)
    const data = ctx.getImageData(0, 0, 4, 4).data
    let sum = 0
    for (let i = 0; i < data.length; i += 4) {
      sum +=
        (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
    }
    return sum / (data.length / 4)
  } catch {
    return 0.5
  }
}

// Keep one out-of-flow surface for all mounted switches. Never insert or
// remove page nodes on click, even if the app has not loaded the stylesheet.
let shared
export function getSharedOverlay() {
  return (shared ??= createOverlay())
}

export function releaseSharedOverlay(overlay, owner) {
  if (overlay.job?.owner === owner) overlay.job.finish(false)
  if (--overlay.users === 0) {
    overlay.dispose()
    if (shared === overlay) shared = null
  }
}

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
  const media = window.matchMedia?.('(prefers-reduced-motion: reduce)')
  const events = ['resize', 'scroll', 'pagehide']
  events.forEach((k) => window.addEventListener(k, stop))
  media?.addEventListener('change', stop)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', init)
  init()
  scheduleWarmCache()
  function dispose() {
    events.forEach((k) => window.removeEventListener(k, stop))
    media?.removeEventListener('change', stop)
    canvas.removeEventListener('webglcontextlost', lost)
    canvas.removeEventListener('webglcontextrestored', init)
    overlay.renderer?.dispose()
    canvas.remove()
  }
  return overlay
}

function resolveOrigin(origin, event, bounds) {
  let source = origin
  if (!source && event) {
    source = event.detail
      ? { x: event.clientX, y: event.clientY }
      : event.currentTarget instanceof Element
        ? event.currentTarget
        : null
  }
  if (!source) return null
  let x, y
  if (source instanceof Element) {
    const box = source.getBoundingClientRect()
    x = box.left + box.width / 2
    y = box.top + box.height / 2
  } else if (typeof source.x === 'number' && typeof source.y === 'number') {
    x = source.x
    y = source.y
  } else {
    return null
  }
  return [
    Math.min(1, Math.max(0, (x - bounds.left) / bounds.width)),
    1 - Math.min(1, Math.max(0, (y - bounds.top) / bounds.height)),
  ]
}

const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()))

const afterMacrotask = () =>
  new Promise((resolve) => {
    if (typeof MessageChannel !== 'undefined') {
      const ch = new MessageChannel()
      ch.port1.onmessage = () => resolve()
      ch.port2.postMessage(null)
    } else {
      setTimeout(resolve, 0)
    }
  })

export function runRipple(
  update,
  {
    overlay,
    owner = null,
    flush = (fn) => fn(),
    target,
    fastPair = null,
    origin: originInput = null,
    event = null,
    interrupt = true,
    slow,
    duration = 1800,
    particles = true,
    edgeLight = true,
    embedFonts = true,
    springStrength = 1,
    effect = 'smooth',
    palette = 'aurora',
    direction = 'bottom',
  } = {},
) {
  if (overlay?.job) {
    if (!interrupt) return Promise.resolve()
    overlay.job.finish(true)
  }
  const page = target === undefined ? document.documentElement : target
  const isSlow = slow ?? Boolean(event?.shiftKey)
  const ms = (isSlow ? 3 : 1) * duration
  let committed = false
  let pendingUpdate = null
  let returnedPromise = false

  function commitUpdate() {
    if (committed) return pendingUpdate
    committed = true
    const mark = page && !page.hasAttribute('data-lr-commit')
    if (mark) page.setAttribute('data-lr-commit', '')
    let result
    try {
      flush(() => {
        result = update()
      })
      if (page) void page.offsetWidth
    } catch (error) {
      if (mark) page.removeAttribute('data-lr-commit')
      throw error
    }
    returnedPromise = Boolean(result && typeof result.then === 'function')
    const done = Promise.resolve(result).finally(() => {
      if (mark) page.removeAttribute('data-lr-commit')
    })
    pendingUpdate = done
    return done
  }

  if (
    !overlay ||
    !page ||
    !Number.isFinite(ms) ||
    ms <= 0 ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  ) {
    return Promise.resolve(commitUpdate()).then(() => undefined)
  }

  function fallback() {
    if (!document.startViewTransition) {
      return Promise.resolve(commitUpdate()).then(() => undefined)
    }
    const root = document.documentElement
    root.classList.add('lr-simple')
    root.style.setProperty('--lr-duration', ms + 'ms')
    const tr = document.startViewTransition(() => {
      if (!owner || owner.current === overlay) return commitUpdate()
    })
    const job = {
      owner,
      finish(commit = true) {
        if (overlay.job !== job) return
        overlay.job = null
        if (commit) void commitUpdate()
        tr.skipTransition()
      },
    }
    overlay.job = job
    return tr.finished.finally(() => {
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
    return fallback()
  }
  // Measure before awaiting snapshots. Client coordinates and the overlay
  // both use viewport pixels, including after scrolling and on HiDPI screens.
  const origin =
    direction === 'click' ? resolveOrigin(originInput, event, bounds) : null
  const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3600000 / (w * h)))
  let frame, started, resolveDone
  const done = new Promise((resolve) => {
    resolveDone = resolve
  })
  const session = {
    owner,
    finish(commit = true) {
      if (overlay.job !== session) return
      overlay.job = null
      cancelAnimationFrame(frame)
      try {
        if (commit) void commitUpdate()
      } finally {
        el.style.visibility = 'hidden'
        el.style.opacity = '0'
        renderer.release()
        el.width = el.height = 1
        resolveDone()
      }
    },
  }
  overlay.job = session

  return (async () => {
    try {
      const encodedStylePromise = collectEncodedStyle(embedFonts)

      // Fast path: single DOM clone + parallel SVG decode (e.g. <LightRipple theme onChange>).
      if (
        fastPair &&
        page.getAttribute(fastPair.attr) === fastPair.before
      ) {
        const images = await captureAttributePair(
          page,
          bounds,
          scale,
          encodedStylePromise,
          fastPair.attr,
          [fastPair.before, fastPair.after],
        )
        if (overlay.job !== session) return
        el.width = Math.round(w * scale)
        el.height = Math.round(h * scale)
        const day =
          fastPair.after === 'light'
            ? 1
            : fastPair.after === 'dark'
              ? 0
              : estimateLightness(page, images[1])
        renderer.setup(
          images,
          w,
          h,
          day,
          particles,
          effect,
          palette,
          direction,
          origin,
          edgeLight,
          springStrength,
        )
        started = performance.now()
        renderer.draw(0)
        el.style.opacity = '1'
        el.style.visibility = 'visible'

        function drawFast(now) {
          const t = Math.max(0, (now - started) / ms)
          if (t >= 1) {
            session.finish(true)
            return
          }
          // Hand off to the live theme before the final fade-out.
          if (t >= 0.82 && !committed) {
            void commitUpdate()
            if (overlay.job !== session) return
          }
          renderer.draw(t)
          const fade = Math.min(1, ((1 - t) * ms) / Math.min(ms * 0.1, 150))
          el.style.opacity = String(fade * fade * (3 - 2 * fade))
          el.style.visibility = 'visible'
          frame = requestAnimationFrame(drawFast)
        }
        frame = requestAnimationFrame(drawFast)
        await done
        return
      }

      // General path: capture before, freeze frame with a single texture upload,
      // commit arbitrary sync/async update, then capture after and upload only texture 1.
      const beforeImg = await captureSnapshot(
        page,
        bounds,
        scale,
        encodedStylePromise,
      )
      if (overlay.job !== session) return

      // Freeze the old view on the overlay so the live DOM update is invisible.
      el.width = Math.round(w * scale)
      el.height = Math.round(h * scale)
      renderer.freeze(beforeImg, w, h)
      el.style.opacity = '1'
      el.style.visibility = 'visible'

      const holdCommit = !page.hasAttribute('data-lr-commit')
      if (holdCommit) page.setAttribute('data-lr-commit', '')
      let afterImg
      try {
        let mutated = false
        let observer = null
        if (typeof MutationObserver !== 'undefined') {
          observer = new MutationObserver(() => {
            mutated = true
          })
          const opts = {
            attributes: true,
            childList: true,
            subtree: true,
            characterData: true,
          }
          observer.observe(page, opts)
          if (page !== document.documentElement) {
            observer.observe(document.documentElement, { attributes: true })
          }
        }
        try {
          await commitUpdate()
          if (observer && observer.takeRecords().length) mutated = true
          if (overlay.job !== session) return
          // Only wait for deferred effects (e.g. next-themes useEffect) when a
          // synchronous update did not mutate the DOM directly.
          if (!returnedPromise && !mutated) {
            await afterMacrotask()
            if (observer && observer.takeRecords().length) mutated = true
            if (overlay.job !== session) return
            if (!mutated) {
              await nextFrame()
              if (overlay.job !== session) return
            }
          }
        } finally {
          observer?.disconnect()
        }
        afterImg = await captureSnapshot(
          page,
          bounds,
          scale,
          encodedStylePromise,
        )
      } finally {
        if (holdCommit) page.removeAttribute('data-lr-commit')
      }
      if (overlay.job !== session) return

      const day = estimateLightness(page, afterImg)
      // Texture 0 already holds beforeImg from freeze(); upload only afterImg.
      renderer.setup(
        [null, afterImg],
        w,
        h,
        day,
        particles,
        effect,
        palette,
        direction,
        origin,
        edgeLight,
        springStrength,
      )
      started = performance.now()
      renderer.draw(0)

      function draw(now) {
        const t = Math.max(0, (now - started) / ms)
        if (t >= 1) {
          session.finish(false)
          return
        }
        renderer.draw(t)
        const fade = Math.min(1, ((1 - t) * ms) / Math.min(ms * 0.1, 150))
        el.style.opacity = String(fade * fade * (3 - 2 * fade))
        el.style.visibility = 'visible'
        frame = requestAnimationFrame(draw)
      }
      frame = requestAnimationFrame(draw)
      await done
    } catch (error) {
      if (overlay.job !== session) return
      console.warn('Using simplified ripple', error)
      const alreadyCommitted = committed
      session.finish(false)
      if (!alreadyCommitted) return fallback()
    }
  })()
}

export function lightRipple(update, options = {}) {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve(update()).then(() => undefined)
  }
  return runRipple(update, { ...options, overlay: getSharedOverlay() })
}
