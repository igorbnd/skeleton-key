// Cyrillic-locale fit (ui-visual-refresh 9.1, Req 5.8, 11.2 to 11.5). jsdom, no network.
// Strings are padded 40% longer; the layout must size by content and wrap, never fix a width.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import uk from '../src/i18n/locales/uk.json';
import { fixtureAppConfig } from './arbitraries';
import { mountApp } from './support/mount-app';

const pad = (s: string): string => (s.includes('{') ? s : `${s} ${s.slice(0, Math.ceil(s.length * 0.4))}`);
const padded: Record<string, string> = Object.fromEntries(
  Object.entries(uk as Record<string, string>)
    .filter(([k]) => k.startsWith('ui.welcome.') || k.startsWith('ui.nav.'))
    .map(([k, v]) => [k, pad(v)]),
);
const config = { ...fixtureAppConfig.twoTypes, locales: { uk: padded } };
const css = (rel: string): string => readFileSync(join(__dirname, '..', 'src', 'ui', rel), 'utf8');

beforeEach(() => {
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue('uk');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.location.hash = '';
});

describe('uk strings 40% longer', () => {
  it('render in full on the welcome screen with no inline or fixed-width styling', () => {
    const { container } = mountApp({ config });
    for (const k of ['ui.welcome.eyebrow', 'ui.welcome.lead', 'ui.welcome.card.mode.chip', 'ui.welcome.steps.one.title']) {
      expect(screen.getByText(padded[k] as string)).toBeTruthy();
    }
    expect(container.querySelectorAll('[style]')).toHaveLength(0);
    for (const el of container.querySelectorAll('button, .sk-chip, .sk-nav a')) {
      expect(el.getAttribute('class') ?? '').not.toMatch(/(^|[\s-])(w|width|fixed)-?\d/);
    }
  });

  it('render in full in the shell navigation', async () => {
    const { container } = mountApp({ config });
    fireEvent.click(screen.getByRole('button', { name: padded['ui.welcome.tryDemo'] as string }));
    await waitFor(() => expect(container.querySelector('.sk-nav')).not.toBeNull());
    expect(container.querySelectorAll('.sk-nav a').length).toBeGreaterThan(0);
    expect(container.querySelector('.sk-nav')?.textContent).toContain(padded['ui.nav.dashboard'] as string);
    expect(container.querySelectorAll('.sk-nav [style]')).toHaveLength(0);
  });
});

describe('layout CSS sizes by content and wraps', () => {
  const FIXED = /^\s*(width|flex-basis):\s*[0-9.]+(px|rem|em|ch)\b/m;
  const ruleFor = (sheet: string, selector: RegExp): string[] =>
    [...sheet.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter((m) => selector.test(m[1] as string)).map((m) => m[2] as string);

  it('buttons, chips and nav items have no fixed width (min-width only)', () => {
    const shell = css('app/shell.css');
    const rules = [
      ...ruleFor(shell, /\.sk-button\b(?!-)/),
      ...ruleFor(shell, /\.sk-nav a/),
      ...ruleFor(css('primitives/status-chip.css'), /\.sk-chip/),
      ...ruleFor(css('screens/welcome/welcome.css'), /\.sk-(callout-card \.sk-button|welcome-card \.sk-chip)/),
    ];
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(r).not.toMatch(FIXED);
  });

  it('cards, chips and buttons wrap long words', () => {
    const tokens = css('tokens.css');
    const group = ruleFor(tokens, /\.sk-chip/).find((r) => /overflow-wrap:\s*anywhere/.test(r));
    expect(group).toBeDefined();
    const sel = tokens.match(/([^{}]*\.sk-chip[^{}]*)\{[^}]*overflow-wrap/)?.[1] ?? '';
    for (const s of ['.sk-card', '.sk-chip', '.sk-button']) expect(sel).toContain(s);
  });
});
