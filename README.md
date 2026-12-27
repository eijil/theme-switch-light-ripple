# LightRipple

[Live demo](https://eijil.github.io/theme-switch-light-ripple/) · [Try click origin](https://eijil.github.io/theme-switch-light-ripple/?direction=click) · [npm](https://www.npmjs.com/package/theme-switch-light-ripple)

A drop-in WebGL light-ripple transition for any UI switch — light/dark mode, multi-theme menus (Tailwind, daisyUI), language switches, tabs or layout changes. A soft glow gathers at the selected edge, corner or click position and refracts across the page to reveal the new view.

Works with **React**, **Next.js**, **Astro**, **Vue**, **Nuxt**, **Svelte**, and **vanilla JS** — no light/dark classification or custom snapshot hooks required.

## Installation

Includes TypeScript declarations and a small stylesheet. No Tailwind or UI library required.

```sh
npm install theme-switch-light-ripple
```

```sh
pnpm add theme-switch-light-ripple
```

- **React / Next.js** (React 18+): import `<LightRipple>` or `lightRipple` from `'theme-switch-light-ripple'`.
- **Astro, Vue, Nuxt, Svelte, vanilla JS** (zero React dependency): import `lightRipple` from `'theme-switch-light-ripple/core'`.

---

## Quick start by framework

### React (Vite / SPA)

Just replace your `<button onClick={...}>` with `<LightRipple onClick={...}>` — works with any state update, CSS variable, class or multi-theme store.

```jsx
import { useState } from 'react'
import { LightRipple } from 'theme-switch-light-ripple'
import 'theme-switch-light-ripple/style.css'

export default function App() {
  const [theme, setTheme] = useState('light')

  return (
    <main className="page" data-theme={theme}>
      <LightRipple onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
        Switch theme
      </LightRipple>
      <h1>Morning light</h1>
      <p>Watch the text bend as the light rises.</p>
    </main>
  )
}
```

### Next.js (App Router + `next-themes`)

Put `<LightRipple>` in a `'use client'` component. Works out of the box with `attribute="class"`, `attribute="data-theme"`, or custom themes.

```tsx
'use client'

import { useTheme } from 'next-themes'
import { LightRipple } from 'theme-switch-light-ripple'
import 'theme-switch-light-ripple/style.css'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <LightRipple
      direction="click"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
    >
      Switch theme
    </LightRipple>
  )
}
```

### Multi-theme menus (daisyUI, Tailwind, custom switches)

Wrap any update callback with `lightRipple(() => ...)` — just like `document.startViewTransition`.

```ts
import { lightRipple } from 'theme-switch-light-ripple' // or 'theme-switch-light-ripple/core'
import 'theme-switch-light-ripple/style.css'

function onSelectTheme(nextTheme: string, e?: MouseEvent) {
  lightRipple(() => setTheme(nextTheme), {
    direction: 'bottom',
    event: e,
  })
}
```

### Astro / Starlight

Use the zero-dependency `theme-switch-light-ripple/core` entry directly inside a `<script>` tag — no React required.

```astro
---
// ThemeToggle.astro
---
<button id="theme-toggle" type="button">Switch theme</button>

<script>
  import { lightRipple } from 'theme-switch-light-ripple/core'
  import 'theme-switch-light-ripple/style.css'

  const root = document.documentElement
  const button = document.querySelector<HTMLButtonElement>('#theme-toggle')

  button?.addEventListener('click', (e) => {
    lightRipple(
      () => {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark'
        root.dataset.theme = next
        root.classList.toggle('dark', next === 'dark')
        root.style.colorScheme = next
        localStorage.setItem('theme', next)
      },
      { direction: 'click', event: e },
    )
  })
</script>
```

### Vue 3 / Nuxt

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { lightRipple } from 'theme-switch-light-ripple/core'
import 'theme-switch-light-ripple/style.css'

const theme = ref('light')

function toggle(e: MouseEvent) {
  lightRipple(
    async () => {
      theme.value = theme.value === 'light' ? 'dark' : 'light'
      document.documentElement.dataset.theme = theme.value
      await nextTick()
    },
    { direction: 'click', event: e },
  )
}
</script>

<template>
  <button type="button" @click="toggle">Switch theme</button>
</template>
```

### Svelte / SvelteKit

```svelte
<script lang="ts">
  import { tick } from 'svelte'
  import { lightRipple } from 'theme-switch-light-ripple/core'
  import 'theme-switch-light-ripple/style.css'

  let theme = $state('light')

  function toggle(e: MouseEvent) {
    lightRipple(
      async () => {
        theme = theme === 'light' ? 'dark' : 'light'
        document.documentElement.dataset.theme = theme
        await tick()
      },
      { direction: 'click', event: e },
    )
  }
</script>

<button type="button" onclick={toggle}>Switch theme</button>
```

### Vanilla JS / HTML

```js
import { lightRipple } from 'theme-switch-light-ripple/core'
import 'theme-switch-light-ripple/style.css'

const button = document.querySelector('#theme-toggle')

button.addEventListener('click', (e) => {
  lightRipple(
    () => {
      document.documentElement.classList.toggle('dark')
    },
    { direction: 'click', event: e },
  )
})
```

---

## Customize

```jsx
<LightRipple
  onClick={toggleTheme}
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

---

## API reference

### `lightRipple(update, options?)`

Wraps any synchronous or async update callback in the transition and returns `Promise<void>`.

| Option | Default | Description |
| --- | --- | --- |
| `effect` | `'smooth'` | Choose `'smooth'` or `'ripple'`. |
| `palette` | `'aurora'` | Choose `'aurora'`, `'sunset'`, `'lagoon'`, `'nebula'` or `'white'`. |
| `direction` | `'bottom'` | Choose an edge (`'bottom'`, `'top'`, `'left'`, `'right'`), a corner (`'top-left'`, `'top-right'`, `'bottom-left'`, `'bottom-right'`), or `'click'`. |
| `duration` | `1800` | Length in milliseconds. Use `0` for an instant switch. |
| `springStrength` | `1` | Scale the press and rebound from `0` to `2`. Use `0` to keep only light and refraction. |
| `edgeLight` | `true` | Highlight text and borders along the moving front. Set to `false` to reduce GPU work. |
| `embedFonts` | `true` | Inline loaded `@font-face` rules as cached data URLs so web fonts stay crisp in snapshots. |
| `particles` | `true` | Show drifting particles and glints. |
| `event` | `null` | Pass a click/pointer event to auto-fill `origin` (for `direction: 'click'`) and `slow` (Shift-click). |
| `origin` | `null` | Explicit starting point for `direction: 'click'`: viewport `{ x, y }` coordinates or a DOM `Element`. |
| `target` | `document.documentElement` | Root element to capture. |
| `interrupt` | `true` | Interrupt any running transition instead of ignoring rapid switches. |
| `slow` | `event?.shiftKey ?? false` | Play the transition at one-third speed. |

### `<LightRipple>` props

Accepts all visual options above plus native button props (`className`, `disabled`, `aria-label`, `triggerRef`, `children`):

| Prop | Description |
| --- | --- |
| `onClick` | General click handler wrapped in the transition — works for any theme, multi-theme, or UI change. |
| `theme` & `onChange` | Optional shorthand for `'light' \| 'dark'` toggles (fully backwards-compatible with 1.0.x). |

---

## Rendering and accessibility

- Hold Shift while clicking `<LightRipple>` (or pass `event: e` / `slow: true` to `lightRipple`) to preview the transition at one-third speed. Animations are skipped when `prefers-reduced-motion: reduce` is enabled.
- LightRipple captures the current view, freezes it on a shared WebGL overlay while your `update` callback runs, captures the new view, automatically adapts glow intensity to page brightness, and animates seamlessly between the two. If snapshot rendering or WebGL fails, it falls back to a browser view transition or switches immediately.
- Loaded web fonts (`@font-face`) and same-origin `<canvas>` elements are embedded into snapshots automatically and cached in memory. Mark sticky headers with `data-ripple-sticky`. Use `data-ripple-exclude` to omit elements from snapshots.
- Multiple switches share one fixed canvas outside the page layout. The canvas fits the visible area between scrollbars and leaves page scrolling enabled.
- Scrolling or resizing ends the transition early so the page stays aligned.
