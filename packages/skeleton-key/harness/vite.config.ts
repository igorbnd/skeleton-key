// Dev-only. There is no build script for the harness and nothing imports it.
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { serializeVault } from '../src/core';
import type { IsoDate } from '../src/core';
import { buildCsp } from './csp';
import { SPECIMEN_OTHER, SPECIMEN_PDF, SPECIMEN_PNG, buildVault, harnessConfig } from './fixture';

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

// Serves a demo vault whose dates are relative to today, so every status is always present.
const DEMO_FILES: Record<string, string> = {
  '01 Identity/item-front.txt': 'front page\n',
  '01 Identity/item-back.txt': 'back page\n',
  '01 Identity/plain.txt': 'plain text\n',
  '02 Records/soon.txt': 'soon doc\n',
  '02 Records/old.txt': 'old doc\n',
  'Loose/unsorted.txt': 'unsorted file\n',
};
const BINARY_FILES: Record<string, { type: string; body: string | Uint8Array }> = {
  '01 Identity/scan.pdf': { type: 'application/pdf', body: SPECIMEN_PDF },
  '01 Identity/photo.png': { type: 'image/png', body: SPECIMEN_PNG },
  // A larger HEIC than the 16x16 probe sample, so the decoded preview is visible (harness only).
  '01 Identity/phone.heic': { type: 'image/heic', body: new Uint8Array(readFileSync(new URL('./specimen-photo.heic', import.meta.url))) },
  '01 Identity/letter.eml': { type: 'message/rfc822', body: SPECIMEN_OTHER },
};

function demoVaultPlugin(): Plugin {
  const today = (): IsoDate => {
    const d = new Date();
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as IsoDate;
  };
  const prefix = '/demo-vault/';
  return {
    name: 'harness-demo-vault',
    configureServer(server) {
      server.middlewares.use(serveDemo);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveDemo);
    },
  };
  function serveDemo(req: IncomingMessage, res: ServerResponse, next: () => void): void {
    {
        const url = (req.url ?? '').split('?')[0] ?? '';
        if (!url.startsWith(prefix)) return next();
        const rel = decodeURIComponent(url.slice(prefix.length));
        const send = (type: string, body: string): void => {
          res.setHeader('Content-Type', type);
          res.end(body);
        };
        if (rel === 'manifest.json') {
          const files = [...Object.keys(DEMO_FILES), ...Object.keys(BINARY_FILES), `${harnessConfig.dataDir}/vault.json`].map((path) => ({ path }));
          return send('application/json', JSON.stringify({ files }));
        }
        if (rel === `${harnessConfig.dataDir}/vault.json`) {
          return send('application/json', serializeVault(buildVault(today())));
        }
        const bin = BINARY_FILES[rel];
        if (bin !== undefined) {
          res.setHeader('Content-Type', bin.type);
          res.end(typeof bin.body === 'string' ? bin.body : Buffer.from(bin.body));
          return;
        }
        const text = DEMO_FILES[rel];
        if (text !== undefined) return send('text/plain', text);
        res.statusCode = 404;
        res.end();
    }
  }
}
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react(), tailwindcss(), cspPlugin(), demoVaultPlugin()],
  server: { host: '127.0.0.1' },
});
