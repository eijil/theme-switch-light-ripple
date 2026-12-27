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

function parseUnicodeRange(range) {
  if (!range) return null
  const intervals = []
  for (const raw of range.split(',')) {
    const token = raw.trim().toLowerCase()
    if (!token.startsWith('u+')) continue
    const body = token.slice(2)
    if (body.includes('?')) {
      const start = parseInt(body.replace(/\?/g, '0'), 16)
      const end = parseInt(body.replace(/\?/g, 'f'), 16)
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        intervals.push([start, end])
      }
    } else if (body.includes('-')) {
      const [a, b] = body.split('-')
      const start = parseInt(a, 16)
      const end = parseInt(b, 16)
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        intervals.push([start, end])
      }
    } else {
      const cp = parseInt(body, 16)
      if (!Number.isNaN(cp)) intervals.push([cp, cp])
    }
  }
  return intervals.length ? intervals : null
}

function getUsedCodePoints(root) {
  const text = (root?.textContent || '').slice(0, 60000)
  const points = new Set()
  for (let i = 0; i < text.length; i++) {
    const cp = text.codePointAt(i)
    if (cp > 0xffff) i++
    if (cp > 0x20) points.add(cp)
  }
  return Array.from(points)
}

function rangeMatchesCodePoints(rangeStr, codePoints) {
  if (!rangeStr || !codePoints?.length) return true
  const intervals = parseUnicodeRange(rangeStr)
  if (!intervals) return true
  for (let i = 0; i < codePoints.length; i++) {
    const cp = codePoints[i]
    for (let j = 0; j < intervals.length; j++) {
      if (cp >= intervals[j][0] && cp <= intervals[j][1]) return true
    }
  }
  return false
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
    })
  }
  return loaded
}

function extractUnicodeRange(rule) {
  const prop = rule.style.getPropertyValue('unicode-range')
  if (prop) return prop.trim()
  const match = rule.cssText.match(/unicode-range\s*:\s*([^;}]+)/i)
  return match ? match[1].trim() : ''
}

function extractPrimaryFontUrl(cssText, baseHref) {
  const match = cssText.match(/url\(\s*(['"]?)([^'")]+)\1\s*\)/)
  if (!match) return ''
  const raw = match[2].trim()
  if (!raw || raw.startsWith('data:') || raw.startsWith('blob:')) return raw
  try {
    return new URL(raw, baseHref).href
  } catch {
    return raw
  }
}

function isFontRuleRelevant(rule, loadedFonts, codePoints) {
  if (!loadedFonts.length) return false
  const family = normalizeFontName(rule.style.getPropertyValue('font-family'))
  if (!family) return false
  const style = (rule.style.getPropertyValue('font-style') || 'normal')
    .trim()
    .toLowerCase()
  const weight = parseWeightRange(
    rule.style.getPropertyValue('font-weight') || '400',
  )
  const matchesLoaded = loadedFonts.some(
    (face) =>
      face.family === family &&
      face.style === style &&
      weightsOverlap(weight, face.weight),
  )
  if (!matchesLoaded) return false
  const range = extractUnicodeRange(rule)
  if (!rangeMatchesCodePoints(range, codePoints)) return false
  return { family, style, weight, range }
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

async function inlineFontRule(cssText, baseHref, mergedWeight) {
  const urlPattern = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g
  const matches = Array.from(cssText.matchAll(urlPattern))
  let out = cssText
  if (matches.length) {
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
    out = out.replace(urlPattern, () => replacements[index++])
  }
  if (mergedWeight) {
    const weightValue =
      mergedWeight[0] === mergedWeight[1]
        ? String(mergedWeight[0])
        : `${mergedWeight[0]} ${mergedWeight[1]}`
    if (/font-weight\s*:/i.test(out)) {
      out = out.replace(
        /font-weight\s*:\s*[^;}]+/i,
        `font-weight: ${weightValue}`,
      )
    } else {
      out = out.replace(/\}\s*$/, `; font-weight: ${weightValue}; }`)
    }
  }
  return out.replace(/font-display\s*:\s*[^;}\s]+/gi, 'font-display: block')
}

// Keep base64 font payloads unescaped (RFC 2397 allows [A-Za-z0-9+/=] verbatim)
// so Safari/Chrome avoid percent-decoding hundreds of KB of %2B/%2F/%3D.
function encodeSerializedStyle(serialized) {
  const dataUriRe = /data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi
  let result = ''
  let lastIndex = 0
  for (const match of serialized.matchAll(dataUriRe)) {
    const idx = match.index
    if (idx > lastIndex) {
      result += encodeURIComponent(serialized.slice(lastIndex, idx))
    }
    result += match[0]
    lastIndex = idx + match[0].length
  }
  if (lastIndex < serialized.length) {
    result += encodeURIComponent(serialized.slice(lastIndex))
  }
  return result
}

function viewportRules(rules, baseHref, fontCollector, loadedFonts, codePoints) {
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
          fontCollector,
          loadedFonts,
          codePoints,
        )
        return rule.layerName ? `@layer ${rule.layerName} { ${inner} }` : inner
      } catch {
        return ''
      }
    }
    if (
      fontCollector &&
      typeof CSSFontFaceRule !== 'undefined' &&
      rule instanceof CSSFontFaceRule
    ) {
      const info = isFontRuleRelevant(rule, loadedFonts, codePoints)
      if (!info) return ''
      const absUrl = extractPrimaryFontUrl(rule.cssText, baseHref)
      const dedupeKey = absUrl
        ? `${info.family}|${info.style}|${absUrl}`
        : null
      if (dedupeKey && fontCollector.byKey.has(dedupeKey)) {
        // Merge duplicate @font-face rules pointing to the exact same variable font URL
        // (e.g. Google Fonts emitting separate 400/500/600/700 blocks for one woff2).
        const existing = fontCollector.byKey.get(dedupeKey)
        existing.weight = [
          Math.min(existing.weight[0], info.weight[0]),
          Math.max(existing.weight[1], info.weight[1]),
        ]
        return ''
      }
      const token = `__LR_FONT_${fontCollector.items.length}__`
      const entry = {
        token,
        cssText: rule.cssText,
        baseHref,
        weight: info.weight,
      }
      fontCollector.items.push(entry)
      if (dedupeKey) fontCollector.byKey.set(dedupeKey, entry)
      return token
    }
    if (rule instanceof CSSMediaRule)
      return matchMedia(rule.conditionText).matches
        ? viewportRules(
            rule.cssRules,
            baseHref,
            fontCollector,
            loadedFonts,
            codePoints,
          )
        : ''
    if (
      typeof CSSSupportsRule !== 'undefined' &&
      rule instanceof CSSSupportsRule
    )
      return CSS.supports(rule.conditionText)
        ? viewportRules(
            rule.cssRules,
            baseHref,
            fontCollector,
            loadedFonts,
            codePoints,
          )
        : ''
    if (
      typeof CSSLayerBlockRule !== 'undefined' &&
      rule instanceof CSSLayerBlockRule
    ) {
      const inner = viewportRules(
        rule.cssRules,
        baseHref,
        fontCollector,
        loadedFonts,
        codePoints,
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
        .map((f) => `${f.family}|${f.style}|${f.weightRaw}`)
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

function collectEncodedStyle(embedFonts, textSource) {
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

  const codePoints = embedFonts
    ? getUsedCodePoints(textSource || document.body)
    : null
  const promise = (async () => {
    const fontCollector = embedFonts ? { items: [], byKey: new Map() } : null
    const sheetTexts = await Promise.all(
      Array.from(document.styleSheets, async (sheet) => {
        if (sheet.disabled) return ''
        const baseHref = sheet.href || location.href
        try {
          return viewportRules(
            sheet.cssRules,
            baseHref,
            fontCollector,
            loadedFonts,
            codePoints,
          )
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
              fontCollector,
              loadedFonts,
              codePoints,
            )
          } catch {
            return embedFonts ? inlineFontRule(raw, baseHref) : ''
          }
        }
      }),
    )
    let css =
      sheetTexts.join('\n') +
      '\n*{animation:none!important;transition:none!important;-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important}'
    if (fontCollector?.items.length) {
      const resolved = await Promise.all(
        fontCollector.items.map((item) =>
          inlineFontRule(item.cssText, item.baseHref, item.weight),
        ),
      )
      fontCollector.items.forEach((item, i) => {
        css = css.replace(item.token, () => resolved[i])
      })
    }
    const styleEl = document.createElement('style')
    styleEl.textContent = css
    const serialized = new XMLSerializer().serializeToString(styleEl)
    return encodeSerializedStyle(serialized)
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
    void collectEncodedStyle(true, document.body).catch(() => {})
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

// Prune completely offscreen block subtrees before SVG serialization so the
// browser does not lay out or rasterize thousands of pixels clipped outside
// the viewport (including offscreen tables, code blocks, and SVG filters).
function pruneOffscreen(sourceRoot, copyRoot, bounds) {
  const keepAncestors = new WeakSet()
  sourceRoot
    .querySelectorAll('[data-ripple-sticky],canvas')
    .forEach((node) => {
      let cur = node
      while (cur && cur !== sourceRoot) {
        keepAncestors.add(cur)
        cur = cur.parentElement
      }
    })

  const margin = 96
  const topEdge = bounds.top - margin
  const bottomEdge = bounds.bottom + margin

  function walk(srcParent, dstParent, depth) {
    if (depth > 4) return
    const srcChildren = srcParent.children
    const dstChildren = dstParent.children
    if (!srcChildren.length || srcChildren.length !== dstChildren.length) return
    const parentDisplay = getComputedStyle(srcParent).display
    const isBlockFlow =
      parentDisplay === 'block' || parentDisplay === 'flow-root'

    for (let i = 0; i < srcChildren.length; i++) {
      const src = srcChildren[i]
      const dst = dstChildren[i]
      const tag = src.tagName
      if (
        tag === 'STYLE' ||
        tag === 'LINK' ||
        tag === 'SCRIPT' ||
        tag === 'IFRAME' ||
        src.hasAttribute('data-ripple-exclude') ||
        src.hasAttribute('data-ripple-sticky') ||
        keepAncestors.has(src)
      ) {
        continue
      }
      const rect = src.getBoundingClientRect()
      if (!rect.width && !rect.height) continue
      const cs = getComputedStyle(src)
      if (cs.position === 'fixed' || cs.position === 'sticky') continue

      if (rect.top > bottomEdge && isBlockFlow) {
        // Below the viewport in normal block flow: safe to hide/empty without
        // shifting anything above.
        dst.textContent = ''
        dst.style.display = 'none'
        continue
      }
      if (
        rect.bottom < topEdge &&
        isBlockFlow &&
        rect.height > 0 &&
        (cs.overflow !== 'visible' ||
          ((parseFloat(cs.paddingTop) > 0 ||
            parseFloat(cs.borderTopWidth) > 0) &&
            (parseFloat(cs.paddingBottom) > 0 ||
              parseFloat(cs.borderBottomWidth) > 0)))
      ) {
        // Above the viewport in normal block flow with non-collapsing edges:
        // preserve exact vertical space while dropping heavy inner DOM.
        dst.textContent = ''
        dst.style.boxSizing = 'border-box'
        dst.style.height = rect.height + 'px'
        dst.style.minHeight = rect.height + 'px'
        dst.style.overflow = 'hidden'
        continue
      }
      if (
        rect.bottom > topEdge &&
        rect.top < bottomEdge &&
        src.children.length > 0 &&
        (cs.display === 'block' ||
          cs.display === 'flow-root' ||
          cs.display === 'grid' ||
          cs.display === 'flex')
      ) {
        walk(src, dst, depth + 1)
      }
    }
  }

  walk(sourceRoot, copyRoot, 0)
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
    pruneOffscreen(document.body, bodyCopy, bounds)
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
      webkitTextSizeAdjust: '100%',
      textSizeAdjust: '100%',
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
  pruneOffscreen(element, copy, bounds)
  copy
    .querySelectorAll('script,iframe,[data-ripple-exclude]')
    .forEach((n) => n.remove())
  replaceCanvases(element, copy)
  const viewport = document.createElement('div')
  const base = getComputedStyle(element)
  viewport.append(styleSlot, copy)
  const rect = element.getBoundingClientRect()
  viewport.style.cssText = `position:relative;overflow:clip;width:${w}px;height:${h}px;margin:0;padding:0;border:0;-webkit-text-size-adjust:100%;text-size-adjust:100%`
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${metrics.imageWidth}" height="${metrics.imageHeight}" ${metrics.viewBox} style="font-size:${metrics.rootFontSize};-webkit-text-size-adjust:100%;text-size-adjust:100%"><foreignObject width="${metrics.w}" height="${metrics.h}">${body}</foreignObject></svg>`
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
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${metrics.imageWidth}" height="${metrics.imageHeight}" ${metrics.viewBox} style="font-size:${metrics.rootFontSize};-webkit-text-size-adjust:100%;text-size-adjust:100%"><foreignObject width="${metrics.w}" height="${metrics.h}">${body}</foreignObject></svg>`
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
      const encodedStylePromise = collectEncodedStyle(embedFonts, page)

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
