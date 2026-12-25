import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Waves,
  Sun,
  Moon,
  ArrowDown,
  Check,
  Copy,
  SlidersHorizontal,
  RotateCcw,
  CodeXml,
  Sunrise,
  ArrowUpLeft,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  ArrowDownLeft,
  ArrowDownRight,
  MousePointerClick,
  Star,
  ArrowUp,
  Terminal,
  Menu,
  X,
} from 'lucide-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Slider } from '@/components/ui/slider'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from '@/components/ui/table'
import { Separator } from '@/components/ui/separator'
import { LightRipple } from './LightRipple'
import { colors } from './optics'
import { Ribbons } from './Ribbons'
import { version } from './package.json'
import './demo.css'

const installCommand = `pnpm add theme-switch-light-ripple@v${version}`

const effects = [
  [
    'smooth',
    'Smooth',
    Sunrise,
    'The page stretches toward the glow and springs back as the light moves across it.',
  ],
  [
    'ripple',
    'Ripple',
    Waves,
    'Two soft ripples gently bend text and images as they pass.',
  ],
]
const palettes = {
  aurora: 'Aurora',
  sunset: 'Sunset',
  lagoon: 'Lagoon',
  nebula: 'Nebula',
  white: 'White',
}
const origins = [
  ['top-left', 'Top left', ArrowUpLeft],
  ['top', 'Top', ArrowUp],
  ['top-right', 'Top right', ArrowUpRight],
  ['left', 'Left', ArrowLeft],
  ['click', 'Click', MousePointerClick],
  ['right', 'Right', ArrowRight],
  ['bottom-left', 'Bottom left', ArrowDownLeft],
  ['bottom', 'Bottom', ArrowDown],
  ['bottom-right', 'Bottom right', ArrowDownRight],
]
const defaults = {
  effect: 'smooth',
  palette: 'aurora',
  direction: 'bottom',
  duration: 1650,
  edgeLight: true,
  springStrength: 1,
}
const links = [
  ['preview', 'Preview'],
  ['install', 'Install'],
  ['usage', 'Usage'],
  ['props', 'Props'],
]
const cssText = `body { margin: 0 }
.page { min-height: 100vh; background: #fff; color: #18181b }
.page[data-theme="dark"] { background: #101012; color: #fafafa }`
const usage = ({
  effect,
  palette,
  direction,
  duration,
  edgeLight,
  springStrength,
}) => `import { useState } from 'react'
import { LightRipple } from 'theme-switch-light-ripple'
import 'theme-switch-light-ripple/style.css'
import './theme.css'

export default function App() {
  const [theme, setTheme] = useState('light')

  return (
    <main className="page" data-theme={theme}>
      <LightRipple
        theme={theme}
        onChange={setTheme}
        effect="${effect}"
        palette="${palette}"
        direction="${direction}"
        duration={${duration}}
        edgeLight={${edgeLight}}
        springStrength={${springStrength}}
      >
        Switch theme
      </LightRipple>
    </main>
  )
}`
const props = [
  [
    'theme',
    "'light' | 'dark'",
    'Required',
    'Matches the wrapper’s data-theme value.',
  ],
  [
    'onChange',
    '(theme: Theme) => void',
    'Required',
    'Update the theme synchronously before the overlay fades.',
  ],
  [
    'effect',
    "'smooth' | 'ripple'",
    "'smooth'",
    'Choose a smooth lift or a gentle ripple.',
  ],
  [
    'palette',
    "'aurora' | 'sunset' | 'lagoon' | 'nebula' | 'white'",
    "'aurora'",
    'Colors of the glow and particles.',
  ],
  [
    'direction',
    origins.map(([key]) => `'${key}'`).join(' | '),
    "'bottom'",
    'Start at an edge or corner. Click pulls the page inward at the pointer, then springs back as light spreads outward.',
  ],
  ['duration', 'number', '1650', 'Transition length in milliseconds.'],
  [
    'springStrength',
    'number',
    '1',
    'Scale the press and rebound from 0 to 2. Zero disables the spring and keeps the light and refraction.',
  ],
  [
    'edgeLight',
    'boolean',
    'true',
    'Trace text and borders with light as the theme changes. Turn off to reduce GPU work.',
  ],
  [
    'particles',
    'boolean',
    'true',
    'Show particles and highlights along the wave.',
  ],
  ['children', 'ReactNode', '—', 'Button text or icon.'],
  [
    'triggerRef',
    'Ref<HTMLButtonElement>',
    '—',
    'Trigger the same button from another control.',
  ],
]
function Logo() {
  return (
    <a href="#preview" className="logo" aria-label="LightRipple home">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        aria-hidden="true"
      >
        {[0, 6, 12].map((i) => (
          <path
            key={i}
            d="M2.7 12C7 12 6.5 5 11 5S15 12 19.4 12 24 5 29 5"
            transform={`translate(0 ${i})`}
          />
        ))}
      </svg>
      LightRipple
    </a>
  )
}
function CopyButton({ text, children }) {
  const [result, setResult] = useState('')
  const timer = useRef()
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setResult('Copied')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0'
      document.body.append(ta)
      ta.select()
      setResult(document.execCommand('copy') ? 'Copied' : 'Copy manually')
      ta.remove()
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setResult(''), 1800)
  }
  return (
    <Button
      size={children ? 'sm' : 'icon-sm'}
      className={children ? 'quick-install' : undefined}
      aria-label={result || (children ? 'Copy ' + text : 'Copy code')}
      title={result || (children ? 'Copy install command' : 'Copy code')}
      variant="ghost"
      onClick={copy}
    >
      {children}
      {result === 'Copied' ? <Check /> : result ? <X /> : <Copy />}
    </Button>
  )
}
function Highlight({ text }) {
  return text
    .split(
      /('.*?'|".*?"|\b(?:import|from|export|default|function|const|return)\b|\b\d+\b|LightRipple|useState|App|[A-Za-z]+(?==))/g,
    )
    .map((s, i) => {
      if (!(i % 2)) return s
      const type = /^['"]/.test(s)
        ? 'string'
        : /^(import|from|export|function|const|return|default)$/.test(s)
          ? 'keyword'
          : 'variable'
      return (
        <span key={i} className={type}>
          {s}
        </span>
      )
    })
}
function Code({ text, file }) {
  return (
    <div className="codebox">
      {file && (
        <div className="filename">
          <CodeXml size={15} />
          {file}
          <CopyButton text={text} />
        </div>
      )}
      <div className="source">
        {!file && <Terminal size={16} />}
        <pre>
          <code>{file ? <Highlight text={text} /> : text}</code>
        </pre>
        {!file && <CopyButton text={text} />}
      </div>
    </div>
  )
}
function Controls({ config, setConfig }) {
  const { effect, palette, direction, duration, edgeLight, springStrength } = config
  const update = (key) => (value) =>
    value !== '' && setConfig((prev) => ({ ...prev, [key]: value }))
  return (
    <Tabs defaultValue="design" className="playground">
      <div className="panel-top">
        <TabsList variant="line" aria-label="Playground view">
          <TabsTrigger value="design">
            <SlidersHorizontal />
            Customize
          </TabsTrigger>
          <TabsTrigger value="code">
            <CodeXml />
            Code
          </TabsTrigger>
        </TabsList>
        <Button size="sm" variant="ghost" onClick={() => setConfig(defaults)}>
          <RotateCcw data-icon="inline-start" />
          Reset
        </Button>
      </div>
      <Separator />
      <TabsContent value="design">
        <div className="settings">
          <div className="setting effect-setting">
            <span>Effect</span>
            <ToggleGroup
              className="choices effects"
              type="single"
              value={effect}
              spacing={2}
              variant="outline"
              onValueChange={update('effect')}
              aria-label="Effect"
            >
              {effects.map(([key, name, Icon, info]) => (
                <ToggleGroupItem key={key} value={key} title={info}>
                  <Icon />
                  {name}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <button
              type="button"
              role="switch"
              aria-checked={edgeLight}
              className="edge-switch"
              onClick={() => update('edgeLight')(!edgeLight)}
            >
              Edge lighting
              <i aria-hidden="true" />
            </button>
          </div>
          <div className="setting">
            <span>
              Palette <small>{palettes[palette]}</small>
            </span>
            <ToggleGroup
              className="choices palettes"
              type="single"
              value={palette}
              spacing={2}
              variant="outline"
              onValueChange={update('palette')}
              aria-label="Palette"
            >
              {Object.entries(palettes).map(([key, name]) => {
                const [a, b, c, d] = colors[key]
                return (
                  <ToggleGroupItem key={key} value={key} title={name}>
                    <i
                      className="swatch"
                      data-palette={key}
                      style={{
                        background: `radial-gradient(at 26% 15%,${c},transparent 65%),radial-gradient(at 75% 85%,${d},transparent 73%),linear-gradient(120deg,${a},${b})`,
                      }}
                    />
                    <span className="sr-only">{name}</span>
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
          </div>
          <div className="setting origin">
            <span>
              Light from{' '}
              <small>{origins.find(([key]) => key === direction)[1]}</small>
            </span>
            <ToggleGroup
              className="choices directions"
              type="single"
              value={direction}
              spacing={2}
              variant="outline"
              onValueChange={update('direction')}
              aria-label="Light from"
              onKeyDownCapture={(event) => {
                const step = {
                  ArrowUp: -3,
                  ArrowDown: 3,
                  ArrowLeft: -1,
                  ArrowRight: 1,
                }[event.key]
                if (!step) return
                const buttons = [
                  ...event.currentTarget.querySelectorAll('button'),
                ]
                const i = buttons.indexOf(event.target)
                if (i < 0) return
                event.preventDefault()
                event.stopPropagation()
                const next =
                  buttons[(i + step + buttons.length) % buttons.length]
                next.focus({ preventScroll: true })
                next.click()
              }}
            >
              {origins.map(([key, name, Icon]) => (
                <ToggleGroupItem
                  key={key}
                  value={key}
                  title={
                    key === 'click'
                      ? 'Start where you click or tap the theme button'
                      : `Start at the ${name.toLowerCase()} ${key.includes('-') ? 'corner' : 'edge'}`
                  }
                >
                  <Icon />
                  <span className="sr-only">{name}</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className="setting timing">
            <span>
              Duration <output>{duration} ms</output>
            </span>
            <div className="duration">
              <Slider
                aria-label="Duration in milliseconds"
                min={800}
                max={3000}
                step={50}
                value={[duration]}
                onValueChange={([v]) => update('duration')(v)}
              />
            </div>
            <span>
              Spring strength <output>{Math.round(springStrength * 100)}%</output>
            </span>
            <div className="duration">
              <Slider
                aria-label="Spring strength in percent"
                min={0}
                max={200}
                step={10}
                value={[Math.round(springStrength * 100)]}
                onValueChange={([v]) => update('springStrength')(v / 100)}
              />
            </div>
          </div>
        </div>
      </TabsContent>
      <TabsContent value="code">
        <Code file="App.jsx" text={usage(config)} />
      </TabsContent>
    </Tabs>
  )
}
const sections = [
  ['install', 'Installation'],
  ['usage', 'Usage'],
  ['props', 'Props'],
  ['support', 'Browser support'],
]
function Contents() {
  const [active, setActive] = useState('install')
  useEffect(() => {
    const elements = sections
      .map(([id]) => document.getElementById(id))
      .reverse()
    function update() {
      const atEnd =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1
      const current = atEnd
        ? elements[0]
        : elements.find((section) => section.getBoundingClientRect().top <= 142)
      setActive(current?.id ?? 'install')
    }
    update()
    window.addEventListener('scroll', update)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  return (
    <aside data-ripple-sticky="">
      <strong>Documentation</strong>
      {sections.map(([id, name]) => (
        <a
          key={id}
          href={'#' + id}
          aria-current={id === active ? 'location' : undefined}
        >
          {name}
        </a>
      ))}
    </aside>
  )
}

function Docs({ config }) {
  return (
    <div className="guide">
      <Contents />
      <article className="docs">
        <section id="install">
          <h2>Installation</h2>
          <p>LightRipple requires React and React DOM 18 or later.</p>
          <Tabs defaultValue="npm" className="installation">
            <TabsList aria-label="Package manager">
              <TabsTrigger value="npm">npm</TabsTrigger>
              <TabsTrigger value="pnpm">pnpm</TabsTrigger>
            </TabsList>
            <TabsContent value="npm">
              <Code text="npm install theme-switch-light-ripple" />
            </TabsContent>
            <TabsContent value="pnpm">
              <Code text="pnpm add theme-switch-light-ripple" />
            </TabsContent>
          </Tabs>
        </section>
        <Separator />
        <section id="usage">
          <h2>Usage</h2>
          <p>
            Place the button inside a full-page wrapper with a{' '}
            <code>data-theme</code> attribute. This example follows your{' '}
            <a href="#preview">preview settings</a>.
          </p>
          <Code file="App.jsx" text={usage(config)} />
          <p>
            Define both themes in CSS. Keep the layout the same so the text
            stays in place during the transition.
          </p>
          <Code file="theme.css" text={cssText} />
        </section>
        <Separator />
        <section id="props">
          <h2>Props</h2>
          <p>
            LightRipple renders a button and handles clicks internally. You can
            pass native button props such as <code>className</code>,{' '}
            <code>disabled</code> and <code>aria-label</code>.
          </p>
          <div className="table-frame">
            <Table>
              <TableHeader>
                <TableRow>
                  {['Props', 'Type', 'Default', 'Description'].map((t) => (
                    <TableHead key={t}>{t}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {props.map(([name, type, value, note]) => (
                  <TableRow key={name}>
                    <TableCell>
                      <code>{name}</code>
                    </TableCell>
                    <TableCell>
                      <code>{type}</code>
                    </TableCell>
                    <TableCell>{value}</TableCell>
                    <TableCell>{note}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
        <Separator />
        <section id="support">
          <h2>Browser support</h2>
          <p>
            LightRipple uses WebGL to distort a snapshot of the visible page. If
            the browser cannot render it, the theme fades in or changes
            immediately. Reduced motion skips the animation.
          </p>
          <p>
            External fonts, cross-origin images, video and canvas content can
            look different or disappear during the transition. Mark sticky
            headers with <code>data-ripple-sticky</code> to keep them in place.
          </p>
          <p>
            Hold Shift while clicking the theme button to preview the effect at
            one-third speed.
          </p>
        </section>
      </article>
    </div>
  )
}
function App() {
  const [theme, setTheme] = useState('light')
  const [config, setConfig] = useState(() => {
    const query = new URLSearchParams(window.location.search)
    const palette = query.get('palette')
    const direction = query.get('direction')
    return {
      ...defaults,
      effect: query.get('effect') === 'ripple' ? 'ripple' : defaults.effect,
      edgeLight: query.get('edges') !== 'off',
      palette: Object.hasOwn(palettes, palette) ? palette : defaults.palette,
      direction: origins.some(([key]) => key === direction)
        ? direction
        : defaults.direction,
    }
  })
  const [menu, setMenu] = useState(false)
  return (
    <div id="preview" className="site" data-theme={theme}>
      <header data-ripple-sticky="">
        <div className="nav-wrap">
          <Logo />
          <nav data-open={menu} onClick={() => setMenu(false)}>
            {links.map(([key, name]) => (
              <a key={key} href={'#' + key}>
                {name}
              </a>
            ))}
          </nav>
          <div className="tools">
            <Button asChild size="sm" variant="outline">
              <a
                href="https://github.com/eijil/theme-switch-light-ripple"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Star on GitHub"
                title="Star LightRipple on GitHub"
              >
                <Star data-icon="inline-start" />
                <span>
                  Star<span className="github-label"> on GitHub</span>
                </span>
              </a>
            </Button>
            <LightRipple
              theme={theme}
              onChange={setTheme}
              {...config}
              className={buttonVariants({ variant: 'ghost', size: 'icon' })}
              title="Switch theme. Shift-click for slow motion."
              aria-label="Toggle light and dark mode"
              aria-describedby="slow-motion-hint"
            >
              <Sun className="sun" />
              <Moon className="moon" />
            </LightRipple>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Navigation menu"
              className="nav-trigger"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </Button>
          </div>
        </div>
      </header>
      <main>
        <div
          className="hero"
          style={{
            '--glow-blue': colors[config.palette][0],
            '--glow-purple': colors[config.palette][1],
            '--glow-cyan': colors[config.palette][2],
            '--glow-pink': colors[config.palette][3],
          }}
        >
          <Ribbons palette={config.palette} />
          <div className="intro">
            <CopyButton text={installCommand}>
              <code>
                pnpm add theme-switch-light-ripple<span>@v{version}</span>
              </code>
            </CopyButton>
            <h1>LightRipple</h1>
            <p>
              A React theme switch with flowing light, particles and real-time
              refraction.
            </p>
            <div className="actions">
              <LightRipple
                theme={theme}
                onChange={setTheme}
                {...config}
                className={buttonVariants({ size: 'lg' })}
                aria-describedby="slow-motion-hint"
                title="Shift-click for slow motion"
              >
                <Sun className="sun" data-icon="inline-start" />
                <Moon className="moon" data-icon="inline-start" />
                Switch theme
              </LightRipple>
              <Button asChild size="lg" variant="outline">
                <a href="#install">
                  Get started
                  <ArrowDown data-icon="inline-end" />
                </a>
              </Button>
            </div>
            <small className="motion-hint" id="slow-motion-hint">
              Hold <kbd>Shift</kbd> and click for slow motion.
            </small>
          </div>
        </div>
        <div className="column">
          <Controls config={config} setConfig={setConfig} />
          <Docs config={config} />
        </div>
      </main>
      <footer>
        <div className="nav-wrap">
          <Logo />
          <a href="#preview">
            Back to top <ArrowUp size={15} />
          </a>
        </div>
      </footer>
    </div>
  )
}
createRoot(document.getElementById('app')).render(<App />)
