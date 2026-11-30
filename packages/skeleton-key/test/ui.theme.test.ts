import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DESIGN_TOKEN_NAMES, applyTheme } from '../src/ui/theme';
import { STATUS_TOKEN_PAIRS, contrastRatio, relativeLuminance } from '../src/ui/theme/contrast';

const read = (f: string): string => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8');

describe('ui theme: applyTheme', () => {
  it('applies known tokens via setProperty and reports unknown ones by code', () => {
    const set: Array<[string, string]> = [];
    const codes: string[] = [];
    const applied = applyTheme(
      { style: { setProperty: (n, v) => void set.push([n, v]) } },
      { '--sk-color-accent': 'x', '--evil': 'y', color: 'red' },
      (c) => codes.push(c),
    );
    expect(applied).toEqual(['--sk-color-accent']);
    expect(set).toEqual([['--sk-color-accent', 'x']]);
    expect(codes).toEqual(['INVALID_THEME_TOKEN', 'INVALID_THEME_TOKEN']);
  });
});

describe('ui theme: contrast', () => {
  it('computes known ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 5);
  });

  it('has 8 status pairs that all reach AA and match the CSS', () => {
    expect(STATUS_TOKEN_PAIRS).toHaveLength(8);
    const light = read('tokens.css');
    const dark = read('tokens.dark.css');
    for (const p of STATUS_TOKEN_PAIRS) {
      expect(contrastRatio(p.fg, p.bg), `${p.scheme} ${p.status}`).toBeGreaterThanOrEqual(4.5);
      const css = p.scheme === 'light' ? light : dark;
      expect(css).toContain(`--sk-color-status-${p.status}-fg: ${p.fg};`);
      expect(css).toContain(`--sk-color-status-${p.status}-bg: ${p.bg};`);
    }
  });

  it('defines every design token in the light CSS', () => {
    const light = read('tokens.css');
    for (const n of DESIGN_TOKEN_NAMES) expect(light, n).toContain(`${n}:`);
  });
});
