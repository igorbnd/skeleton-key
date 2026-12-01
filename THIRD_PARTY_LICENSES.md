# Third-party licences

Runtime assets shipped with the apps. All are self-hosted and make no network requests.

## Font

- **Source Sans 3 (variable)**, via `@fontsource-variable/source-sans-3` 5.3.1. Licence: SIL Open Font License 1.1 (OFL-1.1). Includes Latin and Cyrillic subsets. Served as same-origin `.woff2` files. https://github.com/adobe-fonts/source-sans

## Icons

- **Lucide**, via `lucide-react` 1.84.0. Licence: ISC. Rendered as inline SVG from tree-shaken components. https://lucide.dev

## Other runtime dependencies

React 19.3.1 and React DOM (MIT), Radix UI primitives (MIT). Development-only tooling is not shipped.

## HEIC decoder
- **libheif-js** 1.23.5. Licence: LGPL-3.0 (npm `license` field and the package's own `LICENSE`, the full LGPLv3 text). Emscripten build of libheif and libde265. https://github.com/catdad-experiments/libheif-js
- Shipped **unmodified** as a separate, replaceable file: `libheif-wasm/libheif-bundle.mjs`, emitted by the build as its own same-origin asset (not merged into the app's JavaScript). The WebAssembly binary is embedded in that file, so it makes no network request. It is loaded only inside a Web Worker, on the first HEIC preview in a browser that cannot decode HEIC natively.
- To replace it, swap the asset for another build of libheif-js that has the same default export, or rebuild the app against a different `libheif-js` version.
- Notice: libheif-js is free software under the GNU Lesser General Public License, version 3. A copy of the licence is in `node_modules/libheif-js/LICENSE`. Source: https://github.com/catdad-experiments/libheif-js (libheif: https://github.com/strukturag/libheif, libde265: https://github.com/strukturag/libde265).
