# LightRipple

[Live demo](https://eijil.github.io/theme-switch-light-ripple/) · [Try click origin](https://eijil.github.io/theme-switch-light-ripple/?direction=click) · [npm](https://www.npmjs.com/package/theme-switch-light-ripple)

An animated React theme switch for light and dark mode. A soft glow gathers at the selected edge or corner and moves across the page to reveal the next theme. Choose Smooth or Ripple and one of five color palettes.

## Installation

Requires React and React DOM 18 or later. Includes TypeScript declarations and a small stylesheet. No Tailwind or UI library required.

**npm**

```sh
npm install theme-switch-light-ripple
```

**pnpm**

```sh
pnpm add theme-switch-light-ripple
```

## Usage

Put the button inside a full-page wrapper. Keep its `data-theme` value in sync with the `theme` prop.

```jsx
import { useState } from 'react'
import { LightRipple } from 'theme-switch-light-ripple'
import 'theme-switch-light-ripple/style.css'
import './theme.css'

export default function App() {
  const [theme, setTheme] = useState('light')

  return (
    <main className="page" data-theme={theme}>
      <LightRipple theme={theme} onChange={setTheme}>
        Switch theme
      </LightRipple>
      <h1>Morning light</h1>
      <p>Watch the text bend as the light rises.</p>
    </main>
  )
}
```

Define the two themes in `theme.css`. Give the wrapper an opaque background and keep its layout consistent across themes.

```css
body { margin: 0 }
.page { min-height: 100vh; background: #fff; color: #18181b }
.page[data-theme="dark"] { background: #101012; color: #fafafa }
```

For a React Server Components app, put the state and the button in a client component with `'use client'`.

## Customize

```jsx
<LightRipple
  theme={theme}
  onChange={setTheme}
  effect="ripple"
  palette="white"
  direction="click"
  duration={1400}
  particles
>
  Switch theme
</LightRipple>
```

| Effect | Motion |
| --- | --- |
| `smooth` | The page stretches toward the glow and springs back as the light moves across it. |
| `ripple` | Two soft ripples gently bend text and images as they pass. |

Set `direction="top-left"` to start in the upper left and sweep toward the lower right. All four corners work with both Smooth and Ripple.

With `direction="click"`, the page pulls inward where you click or tap, then springs back as the light spreads outward without a central flash. Keyboard activation and programmatic clicks start at the center of the button.

If you used the default animation in 1.0.1, set `effect="ripple"` to keep the wave. The new default is Smooth.

## Props

| Prop | Default | Description |
| --- | --- | --- |
| `theme` | Required | Current theme, either `'light'` or `'dark'`. |
| `onChange` | Required | Receives the next theme. Update state synchronously so the new colors are ready when the overlay fades. |
| `effect` | `'smooth'` | Choose `'smooth'` or `'ripple'`. |
| `palette` | `'aurora'` | Choose `'aurora'`, `'sunset'`, `'lagoon'`, `'nebula'` or `'white'`. |
| `direction` | `'bottom'` | Choose an edge (`'bottom'`, `'top'`, `'left'`, `'right'`), a corner (`'top-left'`, `'top-right'`, `'bottom-left'`, `'bottom-right'`), or `'click'` for the pointer. |
| `duration` | `1650` | Length in milliseconds. Use `0` for an instant switch. |
| `springStrength` | `1` | Scale the press and rebound from `0` to `2`. Use `0` to keep only light and refraction. |
| `edgeLight` | `true` | Highlight text and borders along the moving front. Set to `false` to reduce GPU work. |
| `particles` | `true` | Show drifting particles and glints. |
| `children` | Optional | Button label or icon. Provide an `aria-label` for an icon-only button. |
| `triggerRef` | Optional | Ref to the native button. Call `ref.current?.click()` to trigger the same switch elsewhere. |

The component handles clicks internally and accepts other native button props such as `className` and `disabled`. It exports the types `Theme` and `LightRippleProps`.

## Rendering and accessibility

- Hold Shift while clicking to preview the transition at one-third speed. The component skips animation when reduced motion is enabled.
- LightRipple takes two local snapshots of the nearest `[data-theme]` wrapper and uses WebGL to refract the visible region. If snapshot rendering or WebGL fails, the component uses a simpler browser view transition when available or switches immediately.
- Cross-origin assets, external fonts, iframes, video, canvas and live content may be missing or look different in the snapshots. Mark sticky headers with `data-ripple-sticky`. Use `data-ripple-exclude` to omit elements from the snapshots.
- Multiple switches share one fixed canvas outside the page layout. The canvas fits the visible area between scrollbars. LightRipple leaves page scrolling enabled and ignores additional clicks while a transition is running.
- Scrolling or resizing ends the transition early so the page stays aligned.
