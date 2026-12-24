import React, { memo } from 'react'
import { Sun, Moon } from 'lucide-react'
import { LightRipple } from './LightRipple'
import { colors } from './optics'

// Each ring has a slightly different curvature and a tight ridge of reflected light.
const rings = [109, 157, 222, 308, 416, 545].map((r, i) => {
  const h = r * 0.32
  const phase = i % 2 ? 1 : -1
  return `M${-r} 0 C${-r} ${-h * 0.64} ${-r * 0.42} ${-h * (1 + phase * 0.12)} 0 ${-h}
    S${r} ${-h * 0.6} ${r} 0 C${r} ${h * 0.57} ${0.41 * r} ${h * (1 + phase * 0.1)} 0 ${h}
    S${-r} ${h * 0.53} ${-r} 0Z`
})
const random = (n) => Math.abs(Math.sin(n * 127.1 + 1) * 43758.5453) % 1
const Water = memo(function Water({ particles }) {
  return (
    <svg
      className="water"
      viewBox="-550 -326 1100 580"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="glaze" x1="0" x2="1" y1=".25" y2=".75">
          {['--b', '--c', '--a', '--b', '--d', '--c', '--a'].map((c, i) => (
            <stop key={i} offset={i / 6} stopColor={'var(' + c + ')'} />
          ))}
        </linearGradient>
        <linearGradient id="glint" x1="0" x2="1" y1=".6" y2=".4">
          {[0, 0.98, 0.04, 0.9, 0.06, 1, 0.3].map((v, i) => (
            <stop key={i} offset={i / 6} stopColor="white" stopOpacity={v} />
          ))}
        </linearGradient>
        <filter
          id="haze"
          x="-50%"
          width="200%"
          y="-150%"
          height="400%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur stdDeviation="9 4" />
        </filter>
        <filter id="sheen" x="-25%" y="-100%" width="150%" height="300%">
          <feGaussianBlur stdDeviation="2.5 1.4" />
        </filter>
        <path
          id="spark"
          d="M0 -10Q.5 -.5 7 0Q.5 .5 0 10Q-.5 .5 -7 0Q-.5 -.5 0 -10"
        />
      </defs>
      <g transform="translate(0 38) rotate(-6)" stroke="url(#glaze)">
        {rings.map((path, i) => (
          <g key={i} opacity={[0.96, 0.98, 0.88, 0.66, 0.4, 0.15][i]}>
            <path d={path} strokeWidth="34" filter="url(#haze)" opacity=".31" />
            <path d={path} strokeWidth="9" filter="url(#sheen)" opacity=".46" />
            <path d={path} strokeWidth="3" opacity=".65" />
            <path
              d={path}
              strokeWidth="3.5"
              stroke="url(#glint)"
              transform="translate(1 -2)"
            />
            <path
              d={path}
              strokeWidth="1.2"
              stroke="white"
              transform="translate(0 2)"
            />
            <path
              d={path}
              strokeWidth="1"
              opacity=".55"
              transform="translate(0 6)"
            />
            <path
              d={path}
              strokeWidth="1"
              stroke="url(#glint)"
              transform="translate(0 9)"
            />
          </g>
        ))}
      </g>
      {particles && (
        <g>
          {Array.from({ length: 130 }, (_, i) => {
            const x = random(i) * 790 - 395,
              y = random(i + 200) * 370 - 245
            return (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={0.4 + random(i + 500) * 1.8}
                fill={i % 3 ? 'white' : 'var(--b)'}
                opacity={i % 3 ? 0.9 : 0.48}
              />
            )
          })}
          {[
            [-248, -104, 1.2],
            [179, -161, 1.35],
            [275, -28, 0.8],
            [-144, 114, 1],
            [70, 87, 0.65],
            [-93, -191, 0.7],
            [319, 65, 0.65],
          ].map(([x, y, s]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <use href="#spark" fill="var(--b)" filter="url(#sheen)" />
              <use href="#spark" fill="white" />
            </g>
          ))}
        </g>
      )}
    </svg>
  )
})

export function PreviewSwitch({ theme, onChange, config }) {
  const [a, b, c, d] =
    config.palette === 'white'
      ? ['#8e97ae', '#b8bdce', '#effaff', '#c6cadd']
      : colors[config.palette]
  return (
    <div className="scene" style={{ '--a': a, '--b': b, '--c': c, '--d': d }}>
      <Water particles={config.particles} />
      <LightRipple
        className="glass"
        theme={theme}
        onChange={onChange}
        {...config}
        role="switch"
        aria-checked={theme === 'dark'}
        aria-label="Dark mode"
        aria-describedby="slow-motion-hint"
      >
        <span className="glass-track" aria-hidden="true" />
        <span className="glass-knob" aria-hidden="true">
          <Sun strokeWidth={1.45} className="day-icon" />
          <Moon strokeWidth={1.45} className="night-icon" />
        </span>
        <Moon strokeWidth={1.4} className="track-moon" />
        <Sun strokeWidth={1.4} className="track-sun" />
      </LightRipple>
    </div>
  )
}
