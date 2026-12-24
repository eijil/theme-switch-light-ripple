# LightRipple demo

Use Node.js 24 and npm. Run `npm ci` followed by `npm run dev` to start the interactive documentation site.

Run `npm run build` to generate the distributable component archive and the self-contained demo at `dist/LightRipple.html`. Open that file directly or serve the dist directory over HTTP.

The root package is a React 19 demo marked private to prevent accidental npm publication. The package build uses esbuild to bundle the component, its shader and CSS while keeping React and React DOM external. The archive contains only the runtime, stylesheet, type declarations, manifest and README.

## Deployment

The Pages workflow builds the site on pushes to `main` and deploys `dist` to [GitHub Pages](https://eijil.github.io/theme-switch-light-ripple/). It does not publish to npm.

The demo uses [shadcn/ui](https://ui.shadcn.com/) components under the [MIT license](components/ui/LICENSE.md).
