// The two bundler-specific references, kept in one file. `new Worker(new URL(..., import.meta.url))` must stay
// a literal so Vite bundles the (small) worker script. The libheif bundle is referenced with `?url`, so the
// build emits it untouched as its own asset (Req 14.11) and the worker imports it from the page's origin.
import libheifUrl from 'libheif-js/libheif-wasm/libheif-bundle.mjs?url';

export const LIBHEIF_URL: string = libheifUrl;

export function createHeicWorker(): Worker {
  return new Worker(new URL('./heic.worker.ts', import.meta.url), { type: 'module' });
}
