import { build } from 'esbuild'
import { mkdirSync, writeFileSync, copyFileSync, appendFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { releaseInfo } from './release.mjs'
import manifest from './package.json' with { type: 'json' }

const { version, tag } = releaseInfo(
  process.env.RELEASE_TAG ?? manifest.version,
  process.env.RELEASE_PRERELEASE === 'true',
)
mkdirSync('.pkg', { recursive: true })
await build({
  entryPoints: ['LightRipple.jsx'],
  bundle: true,
  format: 'esm',
  outdir: '.pkg',
  entryNames: 'index',
  external: ['react', 'react-dom'],
  banner: { js: '"use client";' },
})
const pkg = {
  name: 'theme-switch-light-ripple',
  version,
  homepage: 'https://eijil.github.io/theme-switch-light-ripple/',
  repository: {
    type: 'git',
    url: 'git+https://github.com/eijil/theme-switch-light-ripple.git',
  },
  bugs: { url: 'https://github.com/eijil/theme-switch-light-ripple/issues' },
  description:
    'A React theme switch for light and dark mode with WebGL ripples, refracted light and particles.',
  keywords: [
    'react',
    'react-component',
    'theme-switch',
    'theme-toggle',
    'theme-transition',
    'dark-mode',
    'light-mode',
    'webgl',
    'ripple',
    'animation',
    'particles',
  ],
  files: ['index.js', 'index.css', 'index.d.ts'],
  main: './index.js',
  types: './index.d.ts',
  publishConfig: { access: 'public', registry: 'https://registry.npmjs.org/' },
  type: 'module',
  exports: {
    '.': { types: './index.d.ts', default: './index.js' },
    './style.css': './index.css',
  },
  sideEffects: ['*.css'],
  peerDependencies: { react: '>=18', 'react-dom': '>=18' },
}
writeFileSync('.pkg/package.json', JSON.stringify(pkg, null, 2))
copyFileSync('README.md', '.pkg/README.md')
copyFileSync('index.d.ts', '.pkg/index.d.ts')
const [archive] = JSON.parse(
  execFileSync('npm', ['pack', '--json', '--pack-destination', '..'], {
    cwd: '.pkg',
    encoding: 'utf8',
  }),
)
const expected = [
  'README.md',
  'index.css',
  'index.d.ts',
  'index.js',
  'package.json',
]
const actual = archive.files.map(({ path }) => path).sort()
if (
  actual.join() !== expected.join() ||
  archive.name !== pkg.name ||
  archive.version !== version
) {
  throw new Error('Unexpected component package contents or metadata')
}
console.log(`${archive.filename} (${tag}): ${actual.join(', ')}`)
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `filename=${archive.filename}\nversion=${version}\ntag=${tag}\nintegrity=${archive.integrity}\n`,
  )
}
