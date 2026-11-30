# Third-party licences

Runtime assets shipped with the apps. All are self-hosted and make no network requests.

## Font

- **Source Sans 3 (variable)**, via `@fontsource-variable/source-sans-3` 5.3.1. Licence: SIL Open Font License 1.1 (OFL-1.1). Includes Latin and Cyrillic subsets. Served as same-origin `.woff2` files. https://github.com/adobe-fonts/source-sans

## Icons

- **Lucide**, via `lucide-react` 1.84.0. Licence: ISC. Rendered as inline SVG from tree-shaken components. https://lucide.dev

## Other runtime dependencies

React 19.3.1 and React DOM (MIT), Radix UI primitives (MIT). Development-only tooling is not shipped.

## Planned

- `libheif-js` (LGPL-3.0), shipped unmodified as a separate replaceable file. Added in task 17.4 of `skeleton-key-ui`.
