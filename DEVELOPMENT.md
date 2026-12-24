# LightRipple demo

Use Node.js 24 and npm. Run `npm ci` followed by `npm run dev` to start the interactive documentation site.

Run `npm run build` to generate the static site in `dist` and the self-contained demo at `dist/LightRipple.html`. Open that file directly or serve the dist directory over HTTP.

The root package is a React 19 demo marked private to prevent accidental npm publication. Run `npm run build:package` to build the component separately. The package build uses esbuild to bundle the component, its shader and CSS while keeping React and React DOM external. The archive contains only the runtime, stylesheet, type declarations, manifest and README.

## Deployment

The Pages workflow builds the site on pushes to `main` and deploys `dist` to [GitHub Pages](https://eijil.github.io/theme-switch-light-ripple/). It does not publish to npm.

The demo uses [shadcn/ui](https://ui.shadcn.com/) components under the [MIT license](components/ui/LICENSE.md).

## Publishing a release

Use a tag such as `v2.0.0` or `2.0.0` when publishing a [GitHub Release](https://github.com/eijil/theme-switch-light-ripple/releases/new). The release tag supplies the component version. The private demo's version is only a local build fallback.

- A published stable release goes to the npm `latest` tag.
- A GitHub prerelease or a version such as `v2.1.0-beta.1` goes to `next`.
- Drafts, tag pushes and edits do not publish. Use a new version for each release.
- To test packaging without publishing, run [Publish Release to npm](https://github.com/eijil/theme-switch-light-ripple/actions/workflows/publish.yml) manually. Run `npm test` for the version rules.

The publish job uses npm trusted publishing with GitHub OIDC. Its trust configuration is scoped to `eijil/theme-switch-light-ripple`, workflow `publish.yml` and the tag-only `npm` environment. The job verifies the archive integrity before upload and checks the published version against the same digest.
