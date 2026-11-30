import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { STATUS_TOKEN_PAIRS, contrastRatio } from '../src/ui/theme/contrast';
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
