// Dev-only. There is no build script for the harness and nothing imports it.
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { buildCsp } from './csp';

// Enforces a dev-relaxed policy (Vite's client needs inline script and a websocket) and also sends the exact
// production policy as Report-Only, so a violation of the real CSP shows up in the console while developing.
function cspPlugin(): Plugin {
  const apply = (res: { setHeader(k: string, v: string): void }, next: () => void): void => {
    res.setHeader('Content-Security-Policy', buildCsp(undefined, true));
    res.setHeader('Content-Security-Policy-Report-Only', buildCsp());
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    next();
  };
  return {
    name: 'harness-csp',
    configureServer(server) {
      server.middlewares.use((_req, res, next) => apply(res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => apply(res, next));
    },
  };
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), cspPlugin()],
  server: { host: '127.0.0.1' },
});
