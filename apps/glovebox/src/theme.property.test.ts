import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DESIGN_TOKEN_NAMES, contrastRatio, matrixFromTokens } from '@skeleton-key/kit/ui';

// Property 64 (app-P64) for Glovebox. Validates: Requirements 3.1 to 3.6.
// Parses theme.css only. It reads no other app's files and no kit source.
const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);
const MIN_RATIO = 4.5;
const schemes = ['light', 'dark'] as const;
type Scheme = (typeof schemes)[number];

const rawCss = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');

function declarations(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const d of body.split(';')) {
    const i = d.indexOf(':');
    if (i >= 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
  }
  return out;
}

const LIGHT_SELECTOR = `:root[data-theme='light'],\n:root:not([data-theme='dark'])`;
const SYSTEM_DARK_SELECTOR = `:root:not([data-theme='light'])`;
const DARK_SELECTOR = `:root[data-theme='dark']`;

// Every rule as { context, selector, decls }. Context is '' or the @media prelude.
interface Rule { context: string; selector: string; decls: Record<string, string> }
const rules: Rule[] = [];
for (const m of css.matchAll(/(@media[^{]*)\{\s*([^{}]+)\{([^{}]*)\}\s*\}|([^{}@]+)\{([^{}]*)\}/g)) {
  if (m[1] !== undefined) {
    rules.push({ context: m[1].trim(), selector: (m[2] ?? '').trim().replace(/\s+/g, ' '), decls: declarations(m[3] ?? '') });
  } else {
    rules.push({ context: '', selector: (m[4] ?? '').trim().replace(/\s+/g, ' '), decls: declarations(m[5] ?? '') });
  }
}
const norm = (s: string): string => s.replace(/\s+/g, ' ');
const find = (context: string, selector: string): Record<string, string> =>
  rules.find((r) => r.context === context && r.selector === norm(selector))?.decls ?? {};

const tokens: Record<Scheme, Record<string, string>> = {
  light: find('', LIGHT_SELECTOR),
  dark: find('', DARK_SELECTOR),
};
const systemDark = find('@media (prefers-color-scheme: dark)', SYSTEM_DARK_SELECTOR);

interface NamedPair { scheme: Scheme; name: string; fg: string; bg: string; minRatio: number }

const matrix: NamedPair[] = schemes.flatMap((scheme) =>
  matrixFromTokens('glovebox', scheme, tokens[scheme]).map((e) => ({
    scheme,
    name: e.name,
    fg: e.fg,
    bg: e.bg,
    minRatio: e.minRatio,
  })),
);
// Glovebox's own pairs: accent on surface, accent contrast on accent.
const ownPairs: NamedPair[] = schemes.flatMap((scheme) => {
  const t = tokens[scheme];
  const get = (n: string): string => t[`--sk-color-${n}`] ?? '';
  return [
    { scheme, name: '--sk-color-accent on --sk-color-surface', fg: get('accent'), bg: get('surface'), minRatio: MIN_RATIO },
    { scheme, name: '--sk-color-accent-contrast on --sk-color-accent', fg: get('accent-contrast'), bg: get('accent'), minRatio: MIN_RATIO },
  ];
});

describe('glovebox theme.css', () => {
  it('app-P64 theme: every contrast pair meets its ratio in light and dark', () => {
    expect(new Set(matrix.map((e) => e.scheme))).toEqual(new Set(schemes));
    fc.assert(
      fc.property(fc.constantFrom(...matrix, ...ownPairs), (p) => {
        const ratio = contrastRatio(p.fg, p.bg);
        expect(
          ratio >= p.minRatio,
          `glovebox ${p.scheme}: ${p.name}: ${p.fg} on ${p.bg} = ${ratio.toFixed(2)}:1 (< ${p.minRatio})`,
        ).toBe(true);
      }),
      { numRuns },
    );
  });

  it('app-P64 theme: own pairs reach 4.5:1 explicitly', () => {
    expect(ownPairs).toHaveLength(4);
    for (const p of ownPairs) {
      const ratio = contrastRatio(p.fg, p.bg);
      expect(ratio >= MIN_RATIO, `glovebox ${p.scheme}: ${p.name}: ${p.fg} on ${p.bg} = ${ratio.toFixed(2)}:1`).toBe(true);
    }
  });

  it('app-P64 theme: overrides design tokens only, in light, system dark and data-theme blocks', () => {
    expect(rules.map((r) => `${r.context}|${r.selector}`)).toEqual([
      `|${norm(LIGHT_SELECTOR)}`,
      `@media (prefers-color-scheme: dark)|${SYSTEM_DARK_SELECTOR}`,
      `|${DARK_SELECTOR}`,
    ]);
    const known = new Set<string>(DESIGN_TOKEN_NAMES);
    for (const r of rules) {
      const unknown = Object.keys(r.decls).filter((n) => !known.has(n));
      expect(unknown, `${r.selector} declares non-token names`).toEqual([]);
      expect(Object.keys(r.decls).length).toBeGreaterThan(0);
    }
    expect(systemDark).toEqual(tokens.dark);
  });

  it('app-P64 theme: cool slate page and rust-orange accent (literal values)', () => {
    expect(tokens.light['--sk-color-bg']).toBe('#eef1f4');
    expect(tokens.light['--sk-color-accent']).toBe('#b3430b');
    expect(tokens.dark['--sk-color-bg']).toBe('#11161c');
    expect(tokens.dark['--sk-color-accent']).toBe('#ff9a5c');
    // OpenImmi carries the same values by human decision (news-page Requirement 13), so the
    // old "visibly different accent" assertion is gone. Completeness is asserted below.
  });

  it('app-P64 theme: every design token is present in light and dark', () => {
    for (const scheme of schemes) {
      const missing = DESIGN_TOKEN_NAMES.filter((n) => n.startsWith('--sk-color-') && tokens[scheme][n] === undefined);
      expect(missing, `glovebox ${scheme}`).toEqual([]);
    }
  });
  it('app-P64 theme: no @import, remote url() or font declaration', () => {
    expect(rawCss).not.toMatch(/@import/i);
    expect(rawCss).not.toMatch(/url\s*\(/i);
    expect(rawCss).not.toMatch(/@font-face/i);
    expect(rawCss).not.toMatch(/font(-family|-face)?\s*:/i);
  });
});
