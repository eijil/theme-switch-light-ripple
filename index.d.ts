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
  direction?: 'bottom' | 'top' | 'left' | 'right' | 'click'
  duration?: number
  particles?: boolean
  triggerRef?: Ref<HTMLButtonElement>
}
export function LightRipple(props: LightRippleProps): ReactElement
