import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CONTRAST_MATRIX, STATUS_TOKEN_PAIRS, checkContrastMatrix, contrastRatio, type ContrastEntry } from '../src/ui/theme/contrast';
import { numRuns } from './arbitraries';
import { appThemeMatrix } from './support/theme-css';

describe('ui-P54 contrast: every status token pair meets AA in both schemes', () => {
  it('table covers 4 statuses in both schemes', () => {
    expect(STATUS_TOKEN_PAIRS).toHaveLength(8);
    expect(new Set(STATUS_TOKEN_PAIRS.map((p) => `${p.scheme}/${p.status}`)).size).toBe(8);
  });

  it('ui-P54 contrast: contrastRatio(fg, bg) >= 4.5 for every pair', () => {
    // **Validates: Requirements 4.7**
    fc.assert(
      fc.property(fc.constantFrom(...STATUS_TOKEN_PAIRS), (pair) => {
        const ratio = contrastRatio(pair.fg, pair.bg);
        expect(Number.isFinite(ratio)).toBe(true);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      }),
      { numRuns },
    );
  });
});

const channel = fc.integer({ min: 0, max: 255 });
const hexColour = fc
  .tuple(channel, channel, channel)
  .map(([r, g, b]) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`);

describe('ui-P60 contrast: ratio is symmetric and bounded', () => {
  it('ui-P60 contrast: contrastRatio(a, b) === contrastRatio(b, a) and lies in [1, 21]', () => {
    // Feature: ui-visual-refresh, Property 1: Contrast is symmetric and bounded
    // **Validates: Requirements 12.4**
    fc.assert(
      fc.property(hexColour, hexColour, (a, b) => {
        const ratio = contrastRatio(a, b);
        expect(ratio).toBe(contrastRatio(b, a));
        expect(Number.isFinite(ratio)).toBe(true);
        expect(ratio).toBeGreaterThanOrEqual(1);
        expect(ratio).toBeLessThanOrEqual(21);
      }),
      { numRuns },
    );
  });
});

describe('ui-P61 contrast: every matrix pair meets its required ratio', () => {
  // Kit theme plus the app themes enabled so far (openimmi joins in task 7.1).
  // Glovebox defines every matrix token itself, so it needs no kit base values.
  const glovebox = appThemeMatrix('glovebox', new URL('../../../apps/glovebox/src/theme.css', import.meta.url), {
    light: {},
    dark: {},
  });
  const openimmi = appThemeMatrix('openimmi', new URL('../../../apps/openimmi/src/theme.css', import.meta.url), {
    light: {},
    dark: {},
  });
  const enabled = [...CONTRAST_MATRIX.filter((e) => e.theme === 'kit'), ...openimmi, ...glovebox];
  it('covers the kit and openimmi themes in both schemes', () => {
    for (const theme of ['kit', 'openimmi']) {
      expect(new Set(enabled.filter((e) => e.theme === theme).map((e) => e.scheme))).toEqual(new Set(['light', 'dark']));
    }
  });
  it('ui-P61 contrast: contrastRatio(fg, bg) >= minRatio for every pair', () => {
    // Feature: ui-visual-refresh, Property 2: Every token pair in the contrast matrix meets its required ratio
    // **Validates: Requirements 1.3, 8.2, 12.1, 12.2, 12.3, 12.6**
    fc.assert(
      fc.property(fc.constantFrom(...enabled), (e) => {
        const checked = checkContrastMatrix([e]);
        expect(checked.ok ? 'ok' : checked.error).toBe('ok');
      }),
      { numRuns },
    );
  });
});

describe('ui-P62 contrast: a failing override is reported by theme, scheme and pair', () => {
  const themeId = fc.constantFrom('kit', 'app-a', 'app-b');
  const scheme = fc.constantFrom('light' as const, 'dark' as const);
  const pairName = fc.constantFrom(...CONTRAST_MATRIX.map((e) => e.name));
  const minRatio = fc.constantFrom(3 as const, 4.5 as const);
  // Both colours drawn from a narrow luminance band, so the ratio stays far below 3:1.
  const band = fc.integer({ min: 100, max: 120 }).map((c) => `#${c.toString(16).repeat(3)}`);
  const bad = fc.record({ theme: themeId, scheme, name: pairName, fg: band, bg: band, minRatio });
  it('ui-P62 contrast: checkContrastMatrix names the theme, scheme and pair of a bad override', () => {
    // Feature: ui-visual-refresh, Property 3: An app theme override that fails a required pair is reported by theme, mode and pair
    // **Validates: Requirements 12.5**
    fc.assert(
      fc.property(bad, (entry: ContrastEntry) => {
        const good = CONTRAST_MATRIX.filter((e) => e.theme === 'kit');
        const result = checkContrastMatrix([...good, entry]);
        expect(result.ok).toBe(false);
        if (result.ok) return;
        expect(result.error).toContain(entry.theme);
        expect(result.error).toContain(entry.scheme);
        expect(result.error).toContain(entry.name);
      }),
      { numRuns },
    );
  });
  it('passes the unmodified kit matrix', () => {
    expect(checkContrastMatrix(CONTRAST_MATRIX.filter((e) => e.theme === 'kit')).ok).toBe(true);
  });
});
