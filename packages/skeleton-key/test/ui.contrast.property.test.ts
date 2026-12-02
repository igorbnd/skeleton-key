import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CONTRAST_MATRIX, STATUS_TOKEN_PAIRS, contrastRatio } from '../src/ui/theme/contrast';
import { numRuns } from './arbitraries';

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
  // Only the kit theme is enabled here. App themes join in the app theme tasks.
  const enabled = CONTRAST_MATRIX.filter((e) => e.theme === 'kit');
  it('covers the kit theme in both schemes', () => {
    expect(new Set(enabled.map((e) => e.scheme))).toEqual(new Set(['light', 'dark']));
  });
  it('ui-P61 contrast: contrastRatio(fg, bg) >= minRatio for every pair', () => {
    // Feature: ui-visual-refresh, Property 2: Every token pair in the contrast matrix meets its required ratio
    // **Validates: Requirements 1.3, 8.2, 12.1, 12.2, 12.3, 12.6**
    fc.assert(
      fc.property(fc.constantFrom(...enabled), (e) => {
        const ratio = contrastRatio(e.fg, e.bg);
        expect(ratio, `${e.theme} ${e.scheme}: ${e.name} (${e.fg} on ${e.bg})`).toBeGreaterThanOrEqual(e.minRatio);
      }),
      { numRuns },
    );
  });
});
