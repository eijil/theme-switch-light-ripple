import type {
  ButtonHTMLAttributes,
  MouseEventHandler,
  ReactElement,
  Ref,
} from 'react'
import type {
  LightRippleDirection,
  LightRippleEffect,
  LightRippleOptions,
  LightRipplePalette,
} from './core.js'
export type {
  LightRippleDirection,
  LightRippleEffect,
  LightRippleEvent,
  LightRippleOptions,
  LightRipplePalette,
  TransitionOrigin,
} from './core.js'
export type Theme = 'light' | 'dark'
export interface LightRippleProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'onClick'
> {
  /**
   * General click handler — wrap any state or view update (theme, multi-theme, tabs, etc.)
   * in the transition without distinguishing light or dark mode.
   */
  onClick?: MouseEventHandler<HTMLButtonElement>
  /** Optional shorthand for light/dark toggles. Use together with `onChange`. */
  theme?: Theme
  /** Called with the flipped `'light' | 'dark'` theme when `theme` is provided. */
  onChange?: (theme: Theme) => void
  /** Root element to capture. Defaults to `document.documentElement` (or nearest `[data-theme]` in `theme`/`onChange` mode). */
  target?: HTMLElement | null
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
  triggerRef?: Ref<HTMLButtonElement>
}
export function LightRipple(props: LightRippleProps): ReactElement
export function lightRipple(
  update: () => void | Promise<void>,
  options?: LightRippleOptions,
): Promise<void>
