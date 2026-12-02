import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BACKGROUND_COLOR, THEME_COLOR, apiMatcher, decoderMatcher, demoVaultMatcher, pwaOptions } from './pwa-options';

const appDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = pwaOptions.manifest as Record<string, unknown> & { icons: { src: string; type: string }[] };
const rules = pwaOptions.workbox?.runtimeCaching ?? [];
const at = (path: string): { url: URL } => ({ url: new URL(`https://app.example${path}`) });

describe('PWA options (Requirements 13.1 to 13.6, 16.2)', () => {
  it('carries OpenImmi name and colours', () => {
    expect(manifest.name).toBe('OpenImmi');
    expect(manifest.theme_color).toBe(THEME_COLOR);
    expect(manifest.background_color).toBe(BACKGROUND_COLOR);
  });

  it('uses autoUpdate and a complete manifest', () => {
    expect(pwaOptions.registerType).toBe('autoUpdate');
    for (const k of ['name', 'short_name', 'start_url', 'display', 'theme_color', 'background_color']) {
      expect(manifest[k], k).toBeTruthy();
    }
    expect(manifest.display).toBe('standalone');
  });

  it('has no cross-origin URL anywhere in the manifest or workbox options', () => {
    const urls = JSON.stringify({ manifest, workbox: pwaOptions.workbox }).match(/[a-z][a-z0-9+.-]*:\/\/[^"\\\s]+|\/\/[a-z0-9.-]+\.[a-z]{2,}/gi);
    expect(urls).toBeNull();
    expect(String(manifest.start_url).startsWith('/')).toBe(true);
    for (const icon of manifest.icons) expect(icon.src.startsWith('/icons/')).toBe(true);
  });

  it('commits the icons the manifest names, as PNG files', () => {
    for (const icon of manifest.icons) {
      const file = join(appDir, 'public', icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      expect(readFileSync(file).subarray(1, 4).toString('latin1')).toBe('PNG');
    }
  });

  it('caches the demo vault and the decoder CacheFirst, and never caches /api/', () => {
    const handlerFor = (path: string): unknown =>
      rules.find((r) => typeof r.urlPattern === 'function' && (r.urlPattern as (c: { url: URL }) => boolean)(at(path)))?.handler;
    expect(handlerFor('/demo-vault/manifest.json')).toBe('CacheFirst');
    expect(handlerFor('/assets/libheif-bundle-abc.mjs')).toBe('CacheFirst');
    expect(handlerFor('/api/news?country=GB')).toBe('NetworkOnly');
    expect(apiMatcher(at('/api/where'))).toBe(true);
    expect(demoVaultMatcher(at('/api/x'))).toBe(false);
    expect(decoderMatcher(at('/index.html'))).toBe(false);
  });

  it('falls back to the app shell for navigation but not for /api/', () => {
    expect(pwaOptions.workbox?.navigateFallback).toBe('/index.html');
    expect(pwaOptions.workbox?.navigateFallbackDenylist?.some((re) => re.test('/api/news'))).toBe(true);
  });

  it('keeps registration out of inline script in the built page (when dist exists)', () => {
    const html = join(appDir, 'dist', 'index.html');
    if (!existsSync(html)) return;
    const inline = [...readFileSync(html, 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)];
    expect(inline.filter((m) => (m[1] ?? '').trim() !== '')).toEqual([]);
  });
});
