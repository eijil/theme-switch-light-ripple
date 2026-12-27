import React, { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import {
  getSharedOverlay,
  releaseSharedOverlay,
  runRipple,
} from './core.js'
import './ripple.css'

export function lightRipple(update, options = {}) {
  if (typeof document === 'undefined' || !document.body) {
    return Promise.resolve(update()).then(() => undefined)
  }
  return runRipple(update, {
    ...options,
    overlay: getSharedOverlay(),
    flush: flushSync,
  })
}

export function LightRipple({
  theme,
  onChange,
  onClick,
  target,
  duration = 1800,
  particles = true,
  edgeLight = true,
  embedFonts = true,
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
    const overlay = getSharedOverlay()
    owner.current = overlay
    overlay.users++
    return () => {
      owner.current = null
      releaseSharedOverlay(overlay, owner)
    }
  }, [])

  function handleClick(e) {
    const legacyToggle = theme !== undefined && typeof onChange === 'function'
    const next = theme === 'light' ? 'dark' : 'light'
    const update = legacyToggle
      ? () => onChange(next)
      : () => onClick?.(e)
    const page =
      target !== undefined
        ? target
        : legacyToggle
          ? (e.currentTarget.closest('[data-theme]') ?? document.documentElement)
          : document.documentElement
    const fastPair =
      legacyToggle &&
      target === undefined &&
      page &&
      page.getAttribute('data-theme') === theme
        ? { attr: 'data-theme', before: theme, after: next }
        : null

    void runRipple(update, {
      overlay: owner.current,
      owner,
      flush: flushSync,
      target: page,
      fastPair,
      event: e,
      interrupt: false,
      duration,
      particles,
      edgeLight,
      embedFonts,
      springStrength,
      effect,
      palette,
      direction,
    })
  }

  return (
    <button
      ref={triggerRef}
      type="button"
      {...buttonProps}
      onClick={handleClick}
    >
      {children}
    </button>
  )
}
