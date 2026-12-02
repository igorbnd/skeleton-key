# Third-party licences

Runtime assets shipped with the apps. All are self-hosted and make no network requests.

## Font

- **Source Sans 3 (variable)**, via `@fontsource-variable/source-sans-3` 5.3.1. Licence: SIL Open Font License 1.1 (OFL-1.1). Includes Latin and Cyrillic subsets. Served as same-origin `.woff2` files. https://github.com/adobe-fonts/source-sans
- **Source Serif 4 (variable)**, via `@fontsource-variable/source-serif-4` 5.3.1. Licence: SIL Open Font License 1.1 (OFL-1.1). Display face for headings. Only the latin, latin-ext, cyrillic and cyrillic-ext subsets (normal and italic) are used. Served as same-origin `.woff2` files. https://github.com/adobe-fonts/source-serif

## Icons

- **country-flag-icons**, version 1.6.20. Licence: MIT. Flags are rendered as inline SVG from the `country-flag-icons/react/3x2` components, imported by named subpath only. No network access. https://gitlab.com/catamphetamine/country-flag-icons
- **Lucide**, via `lucide-react` 1.84.0. Licence: ISC. Rendered as inline SVG from tree-shaken components. https://lucide.dev

## Other runtime dependencies

React 19.3.1 and React DOM (MIT), Radix UI primitives (MIT). Development-only tooling is not shipped.

## HEIC decoder
- **libheif-js** 1.23.5. Licence: LGPL-3.0 (npm `license` field and the package's own `LICENSE`, the full LGPLv3 text). Emscripten build of libheif and libde265. https://github.com/catdad-experiments/libheif-js
- Shipped **unmodified** as a separate, replaceable file: `libheif-wasm/libheif-bundle.mjs`, emitted by the build as its own same-origin asset (not merged into the app's JavaScript). The WebAssembly binary is embedded in that file, so it makes no network request. It is loaded only inside a Web Worker, on the first HEIC preview in a browser that cannot decode HEIC natively.
- To replace it, swap the asset for another build of libheif-js that has the same default export, or rebuild the app against a different `libheif-js` version.
- Notice: libheif-js is free software under the GNU Lesser General Public License, version 3. A copy of the licence is in `node_modules/libheif-js/LICENSE`. Source: https://github.com/catdad-experiments/libheif-js (libheif: https://github.com/strukturag/libheif, libde265: https://github.com/strukturag/libde265).

## OpenImmi app dependencies (`apps/openimmi`)

Versions and licences are read from the installed `package.json` files. None of these makes network requests at run time in the shipped app.

| Package | Version | Licence | Shipped? |
|---|---|---|---|
| react, react-dom | 19.3.1 | MIT | Yes (runtime) |
| workbox-window | 7.4.1 | MIT | Yes (service-worker registration helper) |
| vite | 8.4.0 | MIT | Build only |
| @vitejs/plugin-react | 6.3.0 | MIT | Build only |
| vite-plugin-pwa | 2.0.0 | MIT | Build only (generates the service worker and manifest) |
| wrangler | 4.169.1 | MIT OR Apache-2.0 | Deploy tool only |
| tsx | 4.23.15 | MIT | Build and scripts only |
| pdf-lib | 1.17.1 | MIT | Demo-vault generator only (specimen PDFs) |
| pngjs | 7.0.0 | MIT | Demo-vault generator only (specimen PNGs) |
| @testing-library/react | 16.3.3 | MIT | Tests only |

## Dev-time tool, not shipped

- **heif-enc** (libheif 1.23.7), installed separately (`brew install libheif`). It encodes the specimen HEIC photos when you run `write-demo-vault.ts --regenerate-media`. It is not a dependency of the repo and is not bundled or distributed. libheif is LGPL-3.0, and its sample applications such as `heif-enc` are MIT. Only its output (the specimen files, which are our own fictional images) is committed.
