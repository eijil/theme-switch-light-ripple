/** Older effect names are supported for compatibility with 1.0.1. */
export type LightRippleEffect =
  | 'smooth'
  | 'ripple'
  | 'curtain'
  | 'vortex'
  | 'dissolve'
export type LightRipplePalette =
  | 'aurora'
  | 'sunset'
  | 'lagoon'
  | 'nebula'
  | 'white'
/** The edge, corner or pointer position where the light starts. */
export type LightRippleDirection =
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'click'
export interface TransitionOrigin {
  x: number
  y: number
}
export interface LightRippleEvent {
  clientX: number
  clientY: number
  detail: number
  shiftKey: boolean
  currentTarget: EventTarget | null
}
export interface LightRippleOptions {
  /** Root element to capture. Defaults to `document.documentElement`. */
  target?: HTMLElement | null
  /** Starting point when `direction === 'click'`, in viewport client coordinates or an element. */
  origin?: TransitionOrigin | Element | null
  /** Pass a click/pointer event to auto-fill `origin` (for `direction: 'click'`) and `slow` (Shift-click). */
  event?: LightRippleEvent | null
  /** Interrupt any running transition instead of ignoring the call. Defaults to `true`. */
  interrupt?: boolean
  /** Play the transition at one-third speed. Defaults to `event?.shiftKey ?? false`. */
  slow?: boolean
  effect?: LightRippleEffect
  palette?: LightRipplePalette
  direction?: LightRippleDirection
  duration?: number
  /** Press and rebound amplitude, from 0 to 2. Defaults to 1. */
  springStrength?: number
  edgeLight?: boolean
  /** Inline loaded @font-face rules as cached data URLs so web fonts stay consistent in snapshots. Defaults to `true`. */
  embedFonts?: boolean
  particles?: boolean
}
/**
 * Wrap any synchronous or async DOM / state update in a WebGL light-ripple transition.
 * Works for light/dark toggles, multi-theme pickers, language switches, tabs, or any view change.
 */
export function lightRipple(
  update: () => void | Promise<void>,
  options?: LightRippleOptions,
): Promise<void>
