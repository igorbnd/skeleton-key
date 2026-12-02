// Feature: ui-visual-refresh, Property 7: The Cyrillic-script locale renders every heading in the Display_Font.
// A fixed-list jsdom check (not generated input): each heading-bearing screen is mounted under `uk`
// and the computed `font-family` of every h1, h2 and the Header tagline must start with the display family.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../src/core';
import uk from '../src/i18n/locales/uk.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

const UI_DIR = join(__dirname, '..', 'src', 'ui');
const DISPLAY_FAMILY = 'Source Serif 4 Variable';

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : [],
  );
}

const config: AppConfig = {
  ...fixtureAppConfig.oneTypeNoNews,
  tagline: 'app.tagline',
  locales: {
    en: { 'app.tagline': 'Kept in order' },
    uk: { 'app.tagline': 'Усе під контролем' },
  },
};

const SCREENS = ['dashboard', 'library', 'timeline', 'members', 'settings', 'privacy'] as const;

/** Every h1 and h2 on the page plus the Header tagline. */
function headings(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>('h1, h2, .sk-header-tagline'));
}

function expectDisplayFont(els: HTMLElement[], where: string): void {
  expect(els.length, `${where}: no headings found`).toBeGreaterThan(0);
  for (const el of els) {
    // jsdom drops the quotes around family names, so compare the unquoted first family.
    const family = getComputedStyle(el).fontFamily;
    const first = (family.split(',')[0] ?? '').trim().replace(/^['"]|['"]$/g, '');
    const label = `${where} <${el.tagName.toLowerCase()} class="${el.className}">`;
    expect(first, `${label}: ${family}`).toBe(DISPLAY_FAMILY);
  }
}

let style: HTMLStyleElement;
beforeAll(() => {
  // Tokens first so later files can use them. jsdom does not load CSS imports, so inject the sources.
  const files = cssFiles(UI_DIR).sort((a, b) => Number(b.endsWith('tokens.css')) - Number(a.endsWith('tokens.css')));
  style = document.createElement('style');
  style.textContent = files.map((f) => readFileSync(f, 'utf8')).join('\n');
  document.head.appendChild(style);
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => setTimeout(() => f(0), 0));
  Object.defineProperty(window.navigator, 'language', { value: 'uk-UA', configurable: true });
});
afterAll(() => {
  style.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, 'language');
});
afterEach(() => {
  cleanup();
  window.location.hash = '';
});

describe('ui-P66 theme: the uk locale renders every heading in the Display_Font', () => {
  it('uses the uk locale for this suite', () => {
    const { container } = mountApp({ config });
    expect(document.documentElement.lang).toBe('uk');
    expect(container.querySelector('.sk-header-tagline')?.textContent).toBe('Усе під контролем');
  });

  it('welcome: h1, h2 and the Header tagline', () => {
    const { container } = mountApp({ config });
    expect(container.querySelector('h1')).not.toBeNull();
    expect(container.querySelector('h2')).not.toBeNull();
    expectDisplayFont(headings(container), 'welcome');
  });

  for (const screenName of SCREENS) {
    it(`${screenName}: h1, h2 and the Header tagline`, async () => {
      const { container } = mountApp({ config });
      fireEvent.click(screen.getByRole('button', { name: uk['ui.welcome.tryDemo'] }));
      await waitFor(() => expect(screen.getByRole('navigation')).toBeTruthy());
      window.location.hash = `#/${screenName}`;
      await waitFor(() => expect(container.querySelector('h1')).not.toBeNull());
      await waitFor(() => expect(container.querySelector('h2')).not.toBeNull());
      expectDisplayFont(headings(container), screenName);
    });
  }
});
