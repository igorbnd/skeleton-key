import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, diffDays, isValidIsoDate, sortDates, upcoming } from '../src/core/dates';
import type { DateEntry } from '../src/core/schema';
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

describe('dates errors and clamping', () => {
  it('rejects an impossible date', () => {
    expect(addDays('2026-02-30' as IsoDate, 1)).toEqual({ ok: false, error: { code: 'INVALID_DATE' } });
    expect(diffDays('2026-02-30' as IsoDate, '2026-03-01' as IsoDate).ok).toBe(false);
    expect(addMonths('2026-13-01' as IsoDate, 1).ok).toBe(false);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('2028-02-29')).toBe(true);
  });
  it('rejects non-integer offsets', () => {
    expect(addDays('2026-01-01' as IsoDate, 1.5).ok).toBe(false);
    expect(addMonths('2026-01-01' as IsoDate, Number.NaN).ok).toBe(false);
  });
  it('clamps 31 January plus one month to the end of February', () => {
    expect(addMonths('2027-01-31' as IsoDate, 1)).toEqual({ ok: true, value: '2027-02-28' });
    expect(addMonths('2028-01-31' as IsoDate, 1)).toEqual({ ok: true, value: '2028-02-29' });
    expect(addMonths('2027-01-31' as IsoDate, 2)).toEqual({ ok: true, value: '2027-03-31' });
  });
  it('does not mutate input arrays', () => {
    const entries = [
      { id: 'b', kind: 'k', date: '2026-01-02', title: '', memberIds: [], documentIds: [], recurrence: null, done: false },
      { id: 'a', kind: 'k', date: '2026-01-01', title: '', memberIds: [], documentIds: [], recurrence: null, done: false },
    ] as unknown as DateEntry[];
    const before = JSON.stringify(entries);
    sortDates(entries);
    upcoming(entries, '2026-01-01' as IsoDate, 5);
    expect(JSON.stringify(entries)).toBe(before);
  });
});
