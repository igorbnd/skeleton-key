import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { downscale } from '../src/ui/preview/heic';
import { numRuns } from './arbitraries';

const CAP = 2560;
const arbDim = fc.oneof(fc.integer({ min: 1, max: 20_000 }), fc.integer({ min: 1, max: 6000 }), fc.constantFrom(1, 2559, 2560, 2561));

describe('ui-P58 downscale', () => {
  /** **Validates: Requirements 14.5** */
  it('ui-P58 downscale: respects the cap, keeps aspect ratio, never returns a zero dimension', () => {
    fc.assert(
      fc.property(arbDim, arbDim, (w, h) => {
        const out = downscale(w, h, CAP);
        expect(Number.isInteger(out.width)).toBe(true);
        expect(Number.isInteger(out.height)).toBe(true);
        expect(out.width).toBeGreaterThanOrEqual(1);
        expect(out.height).toBeGreaterThanOrEqual(1);
        expect(Math.max(out.width, out.height)).toBeLessThanOrEqual(CAP);
        const long = Math.max(w, h);
        if (long <= CAP) {
          expect(out).toEqual({ width: w, height: h });
        } else {
          const scale = CAP / long;
          expect(Math.abs(out.width - w * scale)).toBeLessThanOrEqual(1);
          expect(Math.abs(out.height - h * scale)).toBeLessThanOrEqual(1);
          expect(Math.max(out.width, out.height)).toBe(CAP);
        }
      }),
      { numRuns },
    );
  });
});
