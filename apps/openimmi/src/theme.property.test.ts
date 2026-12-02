import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STATUS_TOKEN_PAIRS, contrastRatio, matrixFromTokens } from '@skeleton-key/kit/ui';

// Property 64 (app-P64). Validates: Requirements 9.4, 9.5.
// Does not import config.ts: the app's own pairs are parsed from theme.css.
const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);
const MIN_RATIO = 4.5;

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function blockFor(selectorStart: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (m[1] ?? '').trim();
    if (!selector.startsWith(selectorStart)) continue;
    for (const d of (m[2] ?? '').split(';')) {
      const i = d.indexOf(':');
      if (i >= 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

interface NamedPair {
  readonly scheme: 'light' | 'dark';
  readonly name: string;
  readonly fg: string;
  readonly bg: string;
}

function ownPairs(scheme: 'light' | 'dark', decls: Record<string, string>): NamedPair[] {
  const get = (token: string): string => {
    const v = decls[token];
    if (v === undefined) throw new Error(`theme.css missing ${token} for ${scheme}`);
    return v;
  };
  const accent = get('--sk-color-accent');
  return [
    { scheme, name: '--sk-color-accent on --sk-color-surface', fg: accent, bg: get('--sk-color-surface') },
    { scheme, name: '--sk-color-accent-contrast on --sk-color-accent', fg: get('--sk-color-accent-contrast'), bg: accent },
  ];
}

const appOwnPairs: NamedPair[] = [
  ...ownPairs('light', blockFor(`:root[data-theme='light']`)),
  ...ownPairs('dark', blockFor(`:root[data-theme='dark']`)),
];
// The theme's own status tokens (the Kept look sets them in theme.css).
const themeStatusPairs: NamedPair[] = (['light', 'dark'] as const).flatMap((scheme) => {
  const d = blockFor(`:root[data-theme='${scheme}']`);
  return ['overdue', 'due-soon', 'upcoming', 'done'].map((st) => ({
    scheme,
    name: `theme status-${st} on its tint`,
    fg: d[`--sk-color-status-${st}-fg`] ?? '',
    bg: d[`--sk-color-status-${st}-bg`] ?? '',
  }));
});

const statusPairs: NamedPair[] = STATUS_TOKEN_PAIRS.map((p) => ({
  scheme: p.scheme,
  name: `status-${p.status} on its tint`,
  fg: p.fg,
  bg: p.bg,
}));

const matrixEntries = (['light', 'dark'] as const).flatMap((scheme) =>
  matrixFromTokens('openimmi', scheme, blockFor(`:root[data-theme='${scheme}']`)),
);
describe('theme.css', () => {
  it('app-P64 theme: every contrast matrix pair meets its required ratio', () => {
    expect(new Set(matrixEntries.map((e) => e.scheme))).toEqual(new Set(['light', 'dark']));
    fc.assert(
      fc.property(fc.constantFrom(...matrixEntries), (e) => {
        const ratio = contrastRatio(e.fg, e.bg);
        expect(ratio >= e.minRatio, `${e.scheme} ${e.name}: ${ratio.toFixed(2)}:1 (< ${e.minRatio})`).toBe(true);
      }),
      { numRuns },
    );
  });

  it('app-P64 theme: AA contrast', () => {
    fc.assert(
      fc.property(fc.constantFrom(...statusPairs, ...themeStatusPairs, ...appOwnPairs), (pair) => {
        const ratio = contrastRatio(pair.fg, pair.bg);
        expect(
          ratio >= MIN_RATIO,
          `${pair.scheme} ${pair.name}: ${pair.fg} on ${pair.bg} = ${ratio.toFixed(2)}:1 (< ${MIN_RATIO})`,
        ).toBe(true);
      }),
      { numRuns },
    );
  });

  it('app-P64 theme: carries the Glovebox colour style (literal values) and every colour token', async () => {
    const light = blockFor(`:root[data-theme='light']`);
    const dark = blockFor(`:root[data-theme='dark']`);
    expect(light['--sk-color-bg']).toBe('#eef1f4');
    expect(light['--sk-color-accent']).toBe('#b3430b');
    expect(dark['--sk-color-bg']).toBe('#11161c');
    expect(dark['--sk-color-accent']).toBe('#ff9a5c');
    const { DESIGN_TOKEN_NAMES } = await import('@skeleton-key/kit/ui');
    for (const [scheme, decls] of [['light', light], ['dark', dark]] as const) {
      const missing = DESIGN_TOKEN_NAMES.filter((n) => n.startsWith('--sk-color-') && decls[n] === undefined);
      expect(missing, `openimmi ${scheme}`).toEqual([]);
    }
  });
  it('covers both schemes with own pairs and status pairs', () => {
    expect(appOwnPairs.map((p) => p.scheme)).toEqual(['light', 'light', 'dark', 'dark']);
    expect(statusPairs).toHaveLength(8);
  });
});
