import type { ButtonHTMLAttributes, ReactElement, Ref } from 'react'
export type Theme = 'light' | 'dark'
export interface LightRippleProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange' | 'onClick'
> {
  theme: Theme
  onChange: (theme: Theme) => void
  effect?: 'smooth' | 'ripple'
  palette?: 'aurora' | 'sunset' | 'lagoon' | 'nebula' | 'white'
  direction?: 'bottom' | 'top' | 'left' | 'right' | 'click'
  duration?: number
  particles?: boolean
  triggerRef?: Ref<HTMLButtonElement>
}
export function LightRipple(props: LightRippleProps): ReactElement
