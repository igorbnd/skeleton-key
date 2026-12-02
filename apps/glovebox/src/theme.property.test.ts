import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

// Property 64 (app-P64) for Glovebox, mirroring the OpenImmi theme test.
// Validates: Requirements 8.3, 8.7, 12.1. Parses theme.css directly and never imports config.ts.
// apps/glovebox has no package of its own yet (no `@skeleton-key/kit` link) and apps may not
// import into packages/, so the token names are read from the kit's source text and the
// WCAG maths and required pairs (Requirement 12.2) are restated here.
const DESIGN_TOKEN_NAMES: string[] = [
  ...readFileSync(new URL('../../../packages/skeleton-key/src/ui/theme/index.ts', import.meta.url), 'utf8')
    .split('DESIGN_TOKEN_NAMES = [')[1]!
    .split('] as const')[0]!
    .matchAll(/'(--sk-[a-z0-9-]+)'/g),
].map((m) => m[1]!);

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number): number => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
function contrastRatio(fg: string, bg: string): number {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
interface Entry { scheme: string; name: string; fg: string; bg: string; minRatio: number }
function matrixFromTokens(scheme: string, t: Record<string, string>): Entry[] {
  const out: Entry[] = [];
  const add = (fg: string, bg: string, minRatio: number): void => {
    const f = t[`--sk-color-${fg}`];
    const b = t[`--sk-color-${bg}`];
    if (!f || !b || !/^#[0-9a-f]{6}$/i.test(f) || !/^#[0-9a-f]{6}$/i.test(b)) {
      throw new Error(`glovebox ${scheme}: ${fg} or ${bg} missing or not #rrggbb`);
    }
    out.push({ scheme, name: `--sk-color-${fg} on --sk-color-${bg}`, fg: f, bg: b, minRatio });
  };
  for (const text of ['text', 'text-secondary', 'text-muted']) {
    for (const bg of ['bg', 'bg-deep', 'surface', 'surface-2']) add(text, bg, 4.5);
  }
  add('accent', 'surface', 4.5);
  add('accent-contrast', 'accent', 4.5);
  add('accent-contrast', 'accent-hover', 4.5);
  for (const s of ['overdue', 'due-soon', 'upcoming', 'done']) {
    add(`status-${s}-fg`, `status-${s}-bg`, 4.5);
    add(`status-${s}-fg`, 'bg', 4.5);
    add(`status-${s}-fg`, 'surface', 4.5);
  }
  add('nav-active-fg', 'nav-active-bg', 4.5);
  add('focus', 'bg', 3);
  add('focus', 'surface', 3);
  add('border-strong', 'bg', 3);
  add('border-strong', 'surface', 3);
  return out;
}

const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);

function read(url: URL): string {
  return readFileSync(url, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}
const gloveboxCss = read(new URL('./theme.css', import.meta.url));
const openimmiCss = read(new URL('../../openimmi/src/theme.css', import.meta.url));

function blockFor(css: string, selectorStart: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!(m[1] ?? '').trim().startsWith(selectorStart)) continue;
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i >= 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

const schemes = ['light', 'dark'] as const;
const glovebox = {
  light: blockFor(gloveboxCss, `:root[data-theme='light']`),
  dark: blockFor(gloveboxCss, `:root[data-theme='dark']`),
};
const openimmi = {
  light: blockFor(openimmiCss, `:root[data-theme='light']`),
  dark: blockFor(openimmiCss, `:root[data-theme='dark']`),
};
// The system-dark block (media query) is nested, so read its declarations separately.
const systemDark = (() => {
  const m = /@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-theme='light'\]\)\s*\{([^{}]*)\}/.exec(gloveboxCss);
  const out: Record<string, string> = {};
  for (const d of (m?.[1] ?? '').split(';')) {
    const i = d.indexOf(':');
    if (i >= 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
})();

describe('glovebox theme.css', () => {
  it('lists only names in DESIGN_TOKEN_NAMES', () => {
    expect(DESIGN_TOKEN_NAMES.length).toBeGreaterThan(20);
    const known = new Set<string>(DESIGN_TOKEN_NAMES);
    const declared = [...new Set([...Object.keys(glovebox.light), ...Object.keys(glovebox.dark), ...Object.keys(systemDark)])];
    expect(declared.length).toBeGreaterThan(0);
    expect(declared.filter((n) => !known.has(n))).toEqual([]);
  });

  it('defines the same full colour set in light, dark and system-dark', () => {
    const colours = (d: Record<string, string>): string[] => Object.keys(d).filter((n) => n.startsWith('--sk-color-')).sort();
    expect(colours(glovebox.light)).toEqual(colours(glovebox.dark));
    expect(colours(systemDark)).toEqual(colours(glovebox.dark));
    expect(systemDark).toEqual(glovebox.dark);
    // Every colour token the OpenImmi theme sets is also set by Glovebox.
    for (const scheme of schemes) {
      const missing = colours(openimmi[scheme]).filter((n) => !(n in glovebox[scheme]));
      expect(missing, `${scheme} missing`).toEqual([]);
    }
  });

  it('uses a different accent from OpenImmi in both schemes', () => {
    for (const scheme of schemes) {
      const a = glovebox[scheme]['--sk-color-accent'];
      const b = openimmi[scheme]['--sk-color-accent'];
      expect(a, `glovebox ${scheme} accent`).toBeTruthy();
      expect(a?.toLowerCase()).not.toBe(b?.toLowerCase());
    }
  });

  it('app-P64 theme: AA contrast', () => {
    const entries = schemes.flatMap((scheme) => matrixFromTokens(scheme, glovebox[scheme]));
    expect(new Set(entries.map((e) => e.scheme))).toEqual(new Set(schemes));
    fc.assert(
      fc.property(fc.constantFrom(...entries), (e) => {
        const ratio = contrastRatio(e.fg, e.bg);
        expect(
          ratio >= e.minRatio,
          `glovebox ${e.scheme} ${e.name}: ${e.fg} on ${e.bg} = ${ratio.toFixed(2)}:1 (< ${e.minRatio})`,
        ).toBe(true);
      }),
      { numRuns },
    );
  });
});
