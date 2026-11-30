import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '../src/core/dates';
import type { IsoDate } from '../src/core/dates';
import { isoDate, numRuns } from './arbitraries';

const MIN: IsoDate = '0000-01-01' as IsoDate;
const MAX: IsoDate = '9999-12-31' as IsoDate;
const MAX_SPAN = 3_700_000;
const inRange = (s: string): boolean => s >= MIN && s <= MAX;

describe('dates bounds', () => {
  it('9999-12-31 is the last representable day', () => {
    expect(addDays(MAX, 0)).toEqual({ ok: true, value: MAX });
    expect(addDays(MAX, 1).ok).toBe(false);
    expect(addDays(MIN, 0)).toEqual({ ok: true, value: MIN });
    expect(addDays(MIN, -1).ok).toBe(false);
  });
});

describe('dates properties', () => {
  it('addDays succeeds iff the result is within 0000-01-01..9999-12-31, and diffDays inverts it', () => {
    fc.assert(
      fc.property(isoDate as fc.Arbitrary<IsoDate>, fc.integer({ min: -MAX_SPAN, max: MAX_SPAN }), (d, n) => {
        const r = addDays(d, n);
        if (r.ok) {
          expect(inRange(r.value)).toBe(true);
          expect(diffDays(d, r.value)).toEqual({ ok: true, value: n });
          expect(addDays(r.value, -n)).toEqual({ ok: true, value: d });
        } else {
          // Failure must mean out of range: reaching the bound exactly must be possible.
          const dist = diffDays(d, n > 0 ? MAX : MIN);
          expect(dist.ok).toBe(true);
          if (dist.ok) expect(Math.abs(n)).toBeGreaterThan(Math.abs(dist.value));
        }
      }),
      { numRuns },
    );
  });
});
