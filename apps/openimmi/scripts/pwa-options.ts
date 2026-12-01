import type { VitePWAOptions } from 'vite-plugin-pwa';

// Requirements 13.1 to 13.6. One source for the PWA options, used by vite.config.ts and by pwa-options.test.ts.
// Every URL is same-origin and relative. Nothing here is fetched from another site.

export const THEME_COLOR = '#1d5fa8';
export const BACKGROUND_COLOR = '#fbfaf7';

type Matcher = (ctx: { url: URL }) => boolean;

export const demoVaultMatcher: Matcher = ({ url }) => url.pathname.startsWith('/demo-vault/');
export const decoderMatcher: Matcher = ({ url }) => /\/libheif-bundle[^/]*\.mjs$/.test(url.pathname);
export const apiMatcher: Matcher = ({ url }) => url.pathname.startsWith('/api/');

export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'autoUpdate',
  // The plugin's registration is a same-origin module (registerSW.js or the bundled virtual module), never inline.
  injectRegister: false,
  manifest: {
    name: 'OpenImmi',
    short_name: 'OpenImmi',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: THEME_COLOR,
    background_color: BACKGROUND_COLOR,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    // Shell, locales (bundled JS and JSON) and the demo-vault manifest. Binary specimens and the libheif decoder
    // (.mjs, not matched here) are runtime-cached instead.
    globPatterns: ['**/*.{js,css,html,json,woff2,png}'],
    globIgnores: ['demo-vault/*/**'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api\//],
    runtimeCaching: [
      { urlPattern: demoVaultMatcher, handler: 'CacheFirst', options: { cacheName: 'demo-vault' } },
      { urlPattern: decoderMatcher, handler: 'CacheFirst', options: { cacheName: 'heic-decoder' } },
      { urlPattern: apiMatcher, handler: 'NetworkOnly' },
    ],
  },
};
