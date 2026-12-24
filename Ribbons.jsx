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
export const Ribbons = memo(function Ribbons({ palette }) {
  const svg = useRef(null)
  useEffect(() => {
    const node = svg.current
    const [silk, echo, dust] = node.querySelectorAll('[data-wave]')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame,
      last,
      overlay,
      visible = false,
      t = 0
    function flow(now) {
      frame = requestAnimationFrame(flow)
      overlay ??= document.querySelector('.lr-optics')
      // Keep the current SVG transforms in the page snapshots. Pause behind
      // the WebGL transition so its final frame lines up with the live page.
      if (overlay?.style.visibility === 'visible') {
        last = now
        return
      }
      const dt = now - (last ?? now)
      last ??= now
      if (dt < 1000 / 30) return
      last = now
      t += Math.min(dt, 80) / 1000
      const swell = Math.sin(t * 0.82)
      const drift = Math.sin(t * 0.55)
      silk.setAttribute(
        'transform',
        `translate(${720 + 27 * drift} ${348 + 6 * swell}) skewY(${1.8 * swell}) scale(1 ${1 + 0.1 * drift}) translate(-720 -348)`,
      )
      echo.setAttribute(
        'transform',
        `translate(${720 - 32 * swell} ${348 - 7 * drift}) skewY(${-2.4 * drift}) scale(1 ${1 - 0.13 * swell}) translate(-720 -348)`,
      )
      dust.setAttribute('transform', `translate(${-9 * drift} ${-13 * swell})`)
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
    observer.observe(node)
    reduced.addEventListener('change', sync)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      reduced.removeEventListener('change', sync)
    }
  }, [])
  // Give white ribbons a silver edge against the light page background.
  const [blue, purple, cyan, pink] =
    palette === 'white'
      ? ['#777777', '#b0b0b0', '#fafafa', '#979797']
      : colors[palette]
  return (
    <svg
      ref={svg}
      className="ribbons"
      viewBox="0 0 1440 433"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="silk" x1="0" x2="1" y1="0" y2="0">
          {[purple, blue, cyan, purple, pink, purple, blue].map((c, i) => (
            <stop key={i} offset={i / 6} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="haze">
          {[cyan, purple, pink, blue, cyan, pink, purple].map((c, i) => (
            <stop key={i} offset={i / 6} stopColor={c} />
          ))}
        </linearGradient>
        <filter
          id="soft"
          x="-25%"
          y="-100%"
          width="150%"
          height="300%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="34" />
        </filter>
        <filter
          id="bloom"
          x="-10%"
          y="-60%"
          width="120%"
          height="220%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="9" />
        </filter>
      </defs>
      <g data-wave="" fill="none" stroke="url(#silk)">
        <path
          d={curves[21].line}
          strokeWidth="114"
          opacity=".17"
          filter="url(#soft)"
        />
        <path
          d={curves[10].line}
          strokeWidth="26"
          opacity=".2"
          filter="url(#bloom)"
        />
        {curves.map(({ line, a }, i) => (
          <path key={i} d={line} strokeWidth=".85" opacity={0.14 + 0.37 * a} />
        ))}
      </g>
      <g data-wave="" fill="none" stroke="url(#haze)">
        <path
          d={curves[15].echo}
          stroke="url(#haze)"
          strokeWidth="78"
          opacity=".18"
          filter="url(#soft)"
        />

        {curves.map(({ echo, a }, i) => (
          <path key={i} d={echo} strokeWidth=".85" opacity={0.11 + 0.26 * a} />
        ))}
      </g>
      <g data-wave="">
        {Array.from({ length: 78 }, (_, i) => {
          const x = Math.abs(point(i + 100)) * 1440
          return (
            <circle
              key={i}
              cx={x}
              cy={
                184 + point(i + 8) * 126 + 140 * Math.sin((Math.PI * x) / 1440)
              }
              r={0.55 + Math.abs(point(i + 2)) * 1.45}
              fill={[blue, purple, cyan, pink][i % 4]}
              opacity=".42"
            />
          )
        })}
      </g>
    </svg>
  )
})
