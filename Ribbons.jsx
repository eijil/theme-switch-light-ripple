import React, { memo, useEffect, useRef } from 'react'
import { colors } from './optics'

// The two wave layers move independently around the low point below the controls.
const curves = Array.from({ length: 43 }, (_, i) => {
  const f = i / 42
  const a = Math.sin(f * Math.PI)
  return {
    line: `M-50 ${92 + 151 * f} C185 ${90 + 360 * f},235 ${425 - 90 * f},502 ${345 + 22 * a} S802 ${380 - 58 * f},986 ${322 + 8 * a} S1260 ${125 - 82 * f},1490 ${88 + 165 * f}`,
    echo: `M-60 ${220 + 102 * f} C120 ${420 - 63 * f},224 ${125 + 190 * f},430 ${314 + 23 * f} S817 369,980 ${362 - 53 * f} S1330 ${447 - 176 * f},1500 ${220 - 90 * f}`,
    a,
  }
})
const point = (i) => (Math.sin(i * 155.23) * 7812) % 1
const dots = Array.from({ length: 78 }, (_, i) => {
  const x = Math.abs(point(i + 100)) * 1440
  return {
    x,
    y: 184 + point(i + 8) * 126 + 140 * Math.sin((Math.PI * x) / 1440),
    r: 0.55 + Math.abs(point(i + 2)) * 1.45,
    colorIndex: i % 4,
  }
})

// Layered soft strokes replace CPU-heavy SVG feGaussianBlur filters so both
// live rendering and SVG snapshots rasterize quickly on Safari and mobile.
const silkGlow = [
  [240, 0.028],
  [176, 0.042],
  [120, 0.055],
  [72, 0.05],
]
const silkBloom = [
  [54, 0.045],
  [34, 0.068],
  [18, 0.08],
]
const echoGlow = [
  [192, 0.03],
  [136, 0.045],
  [88, 0.055],
  [48, 0.05],
]

function isWebKit() {
  return (
    typeof navigator !== 'undefined' &&
    (navigator.vendor?.startsWith('Apple') ||
      (typeof CSS !== 'undefined' &&
        CSS.supports('-webkit-touch-callout', 'none')))
  )
}

export const Ribbons = memo(function Ribbons({ palette }) {
  const wrap = useRef(null)
  const silkRef = useRef(null)
  const echoRef = useRef(null)
  const dustRef = useRef(null)
  const staticMode = isWebKit()

  useEffect(() => {
    // Keep the hero ribbons static on Safari / WebKit so the page stays crisp
    // and transition snapshots have minimal CPU overhead.
    if (staticMode) return
    const container = wrap.current
    const silk = silkRef.current
    const echo = echoRef.current
    const dust = dustRef.current
    if (!container || !silk || !echo || !dust) return

    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame,
      last,
      overlay,
      visible = false,
      t = 0

    function flow(now) {
      frame = requestAnimationFrame(flow)
      overlay ??= document.querySelector('.lr-optics')
      // Keep the current transforms in the page snapshots. Pause behind
      // the WebGL transition so its final frame lines up with the live page.
      if (overlay?.style.visibility === 'visible') {
        last = now
        return
      }
      const dt = now - (last ?? now)
      last = now
      t += Math.min(dt, 80) / 1000
      const swell = Math.sin(t * 0.82)
      const drift = Math.sin(t * 0.55)
      silk.style.transform = `translate3d(${((27 * drift) / 14.4).toFixed(3)}%,${((6 * swell) / 4.33).toFixed(3)}%,0) skewY(${(1.8 * swell).toFixed(3)}deg) scaleY(${(1 + 0.1 * drift).toFixed(4)})`
      echo.style.transform = `translate3d(${((-32 * swell) / 14.4).toFixed(3)}%,${((-7 * drift) / 4.33).toFixed(3)}%,0) skewY(${(-2.4 * drift).toFixed(3)}deg) scaleY(${(1 - 0.13 * swell).toFixed(4)})`
      dust.style.transform = `translate3d(${((-9 * drift) / 14.4).toFixed(3)}%,${((-13 * swell) / 4.33).toFixed(3)}%,0)`
    }
    function sync() {
      cancelAnimationFrame(frame)
      last = undefined
      if (visible && !reduced.matches) frame = requestAnimationFrame(flow)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(container)
    reduced.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
    }
  }, [staticMode])

  // Give white ribbons a silver edge against the light page background.
  const [blue, purple, cyan, pink] =
    palette === 'white'
      ? ['#777777', '#b0b0b0', '#fafafa', '#979797']
      : colors[palette]
  const paletteColors = [blue, purple, cyan, pink]

  return (
    <div
      ref={wrap}
      className="ribbons"
      data-animated={staticMode ? undefined : ''}
      aria-hidden="true"
    >
      <svg
        ref={silkRef}
        className="ribbon-layer ribbon-wave"
        viewBox="0 0 1440 433"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="ribbon-silk" x1="0" x2="1" y1="0" y2="0">
            {[purple, blue, cyan, purple, pink, purple, blue].map((c, i) => (
              <stop key={i} offset={i / 6} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#ribbon-silk)" strokeLinecap="round">
          {silkGlow.map(([w, op], i) => (
            <path
              key={`sg-${i}`}
              d={curves[21].line}
              strokeWidth={w}
              opacity={op}
            />
          ))}
          {silkBloom.map(([w, op], i) => (
            <path
              key={`sb-${i}`}
              d={curves[10].line}
              strokeWidth={w}
              opacity={op}
            />
          ))}
          {curves.map(({ line, a }, i) => (
            <path key={i} d={line} strokeWidth=".85" opacity={0.14 + 0.37 * a} />
          ))}
        </g>
      </svg>

      <svg
        ref={echoRef}
        className="ribbon-layer ribbon-wave"
        viewBox="0 0 1440 433"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id="ribbon-haze">
            {[cyan, purple, pink, blue, cyan, pink, purple].map((c, i) => (
              <stop key={i} offset={i / 6} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <g fill="none" stroke="url(#ribbon-haze)" strokeLinecap="round">
          {echoGlow.map(([w, op], i) => (
            <path
              key={`eg-${i}`}
              d={curves[15].echo}
              strokeWidth={w}
              opacity={op}
            />
          ))}
          {curves.map(({ echo, a }, i) => (
            <path key={i} d={echo} strokeWidth=".85" opacity={0.11 + 0.26 * a} />
          ))}
        </g>
      </svg>

      <svg
        ref={dustRef}
        className="ribbon-layer"
        viewBox="0 0 1440 433"
        preserveAspectRatio="none"
      >
        <g>
          {dots.map((dot, i) => (
            <circle
              key={i}
              cx={dot.x}
              cy={dot.y}
              r={dot.r}
              fill={paletteColors[dot.colorIndex]}
              opacity=".42"
            />
          ))}
        </g>
      </svg>
    </div>
  )
})
