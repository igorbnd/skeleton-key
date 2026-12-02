// One source for the PWA options of every app (used by vite.config.ts and the tests).
// Every URL is same-origin and relative. Nothing here is fetched from another site.

type Matcher = (ctx: { url: URL }) => boolean;

export const demoVaultMatcher: Matcher = ({ url }) => url.pathname.startsWith('/demo-vault/');
export const decoderMatcher: Matcher = ({ url }) => /\/libheif-bundle[^/]*\.mjs$/.test(url.pathname);
export const apiMatcher: Matcher = ({ url }) => url.pathname.startsWith('/api/');

/**
 * The subset of vite-plugin-pwa's options these scripts produce. Declared here so the root scripts need no
 * dependency on the plugin; the object is structurally assignable to `Partial<VitePWAOptions>`.
 */
export interface PwaOptions {
  registerType: 'autoUpdate';
  injectRegister: false;
  manifest: {
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: 'standalone';
    theme_color: string;
    background_color: string;
    icons: { src: string; sizes: string; type: string; purpose?: string }[];
  };
  workbox: {
    globPatterns: string[];
    globIgnores: string[];
    navigateFallback: string;
    navigateFallbackDenylist: RegExp[];
    runtimeCaching: { urlPattern: Matcher; handler: 'CacheFirst' | 'NetworkOnly'; options?: { cacheName: string } }[];
  };
}

export interface PwaOptionsInput {
  name: string;
  shortName: string;
  themeColor: string;
  backgroundColor: string;
  /** Path prefix that is runtime-cached. Default '/demo-vault/'. */
  demoVaultPath?: string;
}

export function makePwaOptions(input: PwaOptionsInput): PwaOptions {
  const vaultPath = input.demoVaultPath ?? '/demo-vault/';
  const vaultMatcher: Matcher =
    vaultPath === '/demo-vault/' ? demoVaultMatcher : ({ url }) => url.pathname.startsWith(vaultPath);
  return {
    registerType: 'autoUpdate',
    // The plugin's registration is a same-origin module (registerSW.js or the bundled virtual module), never inline.
    injectRegister: false,
    manifest: {
      name: input.name,
      short_name: input.shortName,
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: input.themeColor,
      background_color: input.backgroundColor,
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
      globIgnores: [`${vaultPath.replace(/^\/|\/$/g, '')}/*/**`],
      navigateFallback: '/index.html',
      navigateFallbackDenylist: [/^\/api\//],
      runtimeCaching: [
        { urlPattern: vaultMatcher, handler: 'CacheFirst', options: { cacheName: 'demo-vault' } },
        { urlPattern: decoderMatcher, handler: 'CacheFirst', options: { cacheName: 'heic-decoder' } },
        { urlPattern: apiMatcher, handler: 'NetworkOnly' },
      ],
    },
  };
}
