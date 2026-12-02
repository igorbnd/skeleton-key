import { describe, expect, it } from 'vitest';
import { apiMatcher, decoderMatcher, demoVaultMatcher, makePwaOptions } from './pwa-options';

// Requirements 4.2, 6.7.
const options = makePwaOptions({ name: 'Test App', shortName: 'Test', themeColor: '#112233', backgroundColor: '#ffeedd' });
const manifest = options.manifest as Record<string, unknown> & { icons: { src: string }[] };
const rules = options.workbox?.runtimeCaching ?? [];
const at = (path: string): { url: URL } => ({ url: new URL(`https://app.example${path}`) });

describe('makePwaOptions', () => {
  it('uses autoUpdate and takes names and colours from its input', () => {
    expect(options.registerType).toBe('autoUpdate');
    expect(manifest.name).toBe('Test App');
    expect(manifest.short_name).toBe('Test');
    expect(manifest.theme_color).toBe('#112233');
    expect(manifest.background_color).toBe('#ffeedd');
    expect(manifest.display).toBe('standalone');
  });

  it('has no cross-origin URL', () => {
    const urls = JSON.stringify({ manifest, workbox: options.workbox }).match(
      /[a-z][a-z0-9+.-]*:\/\/[^"\\\s]+|\/\/[a-z0-9.-]+\.[a-z]{2,}/gi,
    );
    expect(urls).toBeNull();
    expect(String(manifest.start_url).startsWith('/')).toBe(true);
    for (const icon of manifest.icons) expect(icon.src.startsWith('/icons/')).toBe(true);
  });

  it('caches /demo-vault/ CacheFirst and never caches /api/', () => {
    const handlerFor = (path: string): unknown =>
      rules.find((r) => typeof r.urlPattern === 'function' && (r.urlPattern as (c: { url: URL }) => boolean)(at(path)))?.handler;
    expect(handlerFor('/demo-vault/manifest.json')).toBe('CacheFirst');
    expect(handlerFor('/api/news?country=GB')).toBe('NetworkOnly');
    expect(apiMatcher(at('/api/where'))).toBe(true);
    expect(demoVaultMatcher(at('/api/x'))).toBe(false);
    expect(decoderMatcher(at('/assets/libheif-bundle-abc.mjs'))).toBe(true);
    expect(decoderMatcher(at('/index.html'))).toBe(false);
  });

  it('honours a custom demo vault path', () => {
    const custom = makePwaOptions({ name: 'A', shortName: 'A', themeColor: '#000', backgroundColor: '#fff', demoVaultPath: '/specimens/' });
    const match = custom.workbox?.runtimeCaching?.[0]?.urlPattern as (c: { url: URL }) => boolean;
    expect(match(at('/specimens/a.pdf'))).toBe(true);
    expect(match(at('/demo-vault/a.pdf'))).toBe(false);
  });

  it('falls back to the app shell for navigation but not for /api/', () => {
    expect(options.workbox?.navigateFallback).toBe('/index.html');
    expect(options.workbox?.navigateFallbackDenylist?.some((re) => re.test('/api/news'))).toBe(true);
  });
});
