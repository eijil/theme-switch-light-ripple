import type { ButtonHTMLAttributes, ReactElement, Ref } from 'react'
export type Theme = 'light' | 'dark'
export interface LightRippleProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'onClick'
> {
  theme: Theme
  onChange: (theme: Theme) => void
  /** Older effect names are supported for compatibility with 1.0.1. */
  effect?: 'smooth' | 'ripple' | 'curtain' | 'vortex' | 'dissolve'
  palette?: 'aurora' | 'sunset' | 'lagoon' | 'nebula' | 'white'
  /** The edge, corner or pointer position where the light starts. */
  direction?:
    | 'bottom'
    | 'top'
    | 'left'
    | 'right'
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right'
    | 'click'
  duration?: number
  /** Press and rebound amplitude, from 0 to 2. Defaults to 1. */
  springStrength?: number
  edgeLight?: boolean
  particles?: boolean
  triggerRef?: Ref<HTMLButtonElement>
}
export function LightRipple(props: LightRippleProps): ReactElement
