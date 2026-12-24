// Run with npm run dev, then open /tests/viewport.html in a WebGL browser.
// Exercise both switches on short and long pages, including rapid clicks.
import React, { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LightRipple } from '../LightRipple.jsx'

function geometry() {
  const root = document.documentElement
  const { x, y } = document.querySelector('section').getBoundingClientRect()
  return [
    root.clientWidth,
    root.clientHeight,
    root.scrollWidth,
    root.scrollHeight,
    scrollX,
    scrollY,
    x,
    y,
  ].join(' ')
}

let running = false
let commits = 0
function check(event) {
  if (running || !event.target.closest('button')) return
  running = true
  commits = 0
  const output = document.querySelector('output')
  output.textContent = 'Checking…'
  const before = geometry()
  const canvas = document.querySelector('.lr-optics')
  const observer = new MutationObserver(() => fail('Page nodes changed'))
  observer.observe(document.body, { childList: true, subtree: true })
  const start = performance.now()
  let visible = false

  function finish(message) {
    observer.disconnect()
    running = false
    output.textContent = message
  }
  function fail(reason) {
    finish('FAIL — ' + reason)
  }
  function sample() {
    if (!running) return
    if (geometry() !== before) return fail('Page geometry changed')
    if (
      !canvas?.isConnected ||
      document.querySelectorAll('.lr-optics').length !== 1
    )
      return fail('Expected a single shared canvas')
    if (getComputedStyle(canvas).visibility === 'visible') {
      visible = true
      const { width, height } = canvas.getBoundingClientRect()
      const scale = Math.min(
        devicePixelRatio,
        2,
        Math.sqrt(3600000 / (width * height)),
      )
      if (
        canvas.width !== Math.round(width * scale) ||
        canvas.height !== Math.round(height * scale)
      )
        return fail('Backing pixels include scrollbar space')
    } else if (visible) {
      if (commits !== 1) return fail('Expected one theme change')
      return finish('PASS — ' + before)
    }
    if (performance.now() - start > 6000)
      return fail('No completed WebGL animation')
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}

function Fixture() {
  const [theme, setTheme] = useState('light')
  function change(next) {
    commits++
    setTheme(next)
  }
  return (
    <main data-theme={theme} onClickCapture={check}>
      <section>
        <label>
          <input type="checkbox" /> Long page
        </label>
        <LightRipple theme={theme} onChange={change} direction="click">
          Click origin
        </LightRipple>
        <LightRipple theme={theme} onChange={change} effect="ripple">
          Bottom ripple
        </LightRipple>
        <output data-ripple-exclude="">Click a switch to test</output>
      </section>
    </main>
  )
}
createRoot(document.querySelector('#root')).render(
  <StrictMode>
    <Fixture />
  </StrictMode>,
)
