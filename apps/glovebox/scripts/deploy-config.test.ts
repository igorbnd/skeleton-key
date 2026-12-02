import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildHeaders } from './write-headers';
import { apiMatcher, demoVaultMatcher, pwaOptions } from './pwa-options';
import { checkDeploy } from './check-wrangler-login';

// Requirements 6.1 to 6.5, 6.7.
const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const at = (path: string): { url: URL } => ({ url: new URL(`https://app.example${path}`) });

describe('glovebox _headers', () => {
  const committed = read('public/_headers');
  it('matches the generator output', () => {
    expect(committed).toBe(buildHeaders());
  });
  it('carries the CSP, one pinned style hash and the security headers', () => {
    expect(committed).toContain("default-src 'self'");
    expect(committed).toContain("connect-src 'self'");
    expect(committed).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(committed.match(/'sha256-[A-Za-z0-9+/=]+'/g)).toHaveLength(1);
    expect(committed).toMatch(/style-src-elem 'self' 'sha256-/);
    expect(committed).toContain('Referrer-Policy: no-referrer');
    expect(committed).toContain('Permissions-Policy: camera=()');
    expect(committed).toContain('X-Content-Type-Options: nosniff');
  });
});

describe('glovebox wrangler.jsonc', () => {
  const cfg = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, '')) as Record<string, unknown>;
  it('is assets-only with SPA fallback and observability off', () => {
    expect(cfg.name).toBe('glovebox');
    const assets = cfg.assets as Record<string, unknown>;
    expect(assets.directory).toBe('./dist');
    expect(assets.not_found_handling).toBe('single-page-application');
    expect(assets).not.toHaveProperty('binding');
    expect(assets).not.toHaveProperty('run_worker_first');
    expect((cfg.observability as { enabled: boolean }).enabled).toBe(false);
    for (const key of ['main', 'kv_namespaces', 'triggers']) expect(cfg).not.toHaveProperty(key);
  });
});

describe('glovebox PWA options', () => {
  it('uses Glovebox name and caches /demo-vault/ but never /api/', () => {
    expect(pwaOptions.manifest.name).toBe('Glovebox');
    const rules = pwaOptions.workbox.runtimeCaching;
    const handlerFor = (path: string): string | undefined =>
      rules.find((r) => r.urlPattern(at(path)))?.handler;
    expect(handlerFor('/demo-vault/manifest.json')).toBe('CacheFirst');
    expect(handlerFor('/api/news')).toBe('NetworkOnly');
    expect(demoVaultMatcher(at('/api/x'))).toBe(false);
    expect(apiMatcher(at('/api/x'))).toBe(true);
  });
});

describe('glovebox scripts and deploy guard', () => {
  const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
  it('builds in the required order', () => {
    const build = scripts.build ?? '';
    const order = ['check-style-hash', 'write-headers', 'write-demo-vault', 'vite build'].map((s) => build.indexOf(s));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('runs the guard before wrangler deploy', () => {
    const deploy = scripts.deploy ?? '';
    expect(deploy.indexOf('check-wrangler-login')).toBeGreaterThanOrEqual(0);
    expect(deploy.indexOf('check-wrangler-login')).toBeLessThan(deploy.indexOf('wrangler deploy'));
  });
  it('stops with WRANGLER_NOT_LOGGED_IN and passes when logged in (no KV needed)', () => {
    const readConfig = (): string => read('wrangler.jsonc');
    expect(checkDeploy({ runWrangler: () => ({ status: 1, output: '' }), readConfig })).toBe('WRANGLER_NOT_LOGGED_IN');
    expect(checkDeploy({ runWrangler: () => ({ status: 0, output: 'ok' }), readConfig })).toBeNull();
  });
});
