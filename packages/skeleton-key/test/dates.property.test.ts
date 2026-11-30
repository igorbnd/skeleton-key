import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, addMonths, compareIso, diffDays } from '../src/core/dates';
import type { IsoDate } from '../src/core/schema';
import { isoDate, numRuns } from './arbitraries';

/**
 * Reference model: a plain calendar table built by walking forward one day at a
 * time (no formulas shared with the implementation). The index of a date is its
 * day count; `ORIGIN` is the index of 1900-01-01. The table spans 1700 to 2400 so
 * offsets from dates in 1900..2100 stay inside it.
 */
const leap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const mlen = (y: number, m: number): number => [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
const pad = (n: number, w: number): string => String(n).padStart(w, '0');

const table: string[] = [];
const indexOf = new Map<string, number>();
const monthStart = new Map<string, number>(); // "y-m" -> index of the 1st
let ORIGIN = 0;
for (let y = 1700; y <= 2400; y++) {
  for (let m = 1; m <= 12; m++) {
    monthStart.set(`${y}-${m}`, table.length);
    for (let d = 1; d <= mlen(y, m); d++) {
      const s = `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
      if (s === '1900-01-01') ORIGIN = table.length;
      indexOf.set(s, table.length);
      table.push(s);
    }
  }
}
const dayCount = (s: string): number => indexOf.get(s)! - ORIGIN;
const fromCount = (n: number): string | undefined => table[ORIGIN + n];

function refAddMonths(s: string, n: number): string | undefined {
  const y = Number(s.slice(0, 4));
  const m = Number(s.slice(5, 7));
  const d = Number(s.slice(8, 10));
  const total = y * 12 + (m - 1) + n;
  const ty = Math.floor(total / 12);
  const tm = (total % 12 + 12) % 12 + 1;
  const start = monthStart.get(`${ty}-${tm}`);
  return start === undefined ? undefined : table[start + Math.min(d, mlen(ty, tm)) - 1];
}

/** Dates in 1900..2100 with extra weight on 29 February. */
const feb29 = fc
  .constantFrom(...table.filter((s) => s.endsWith('-02-29') && s >= '1900' && s < '2101'))
  .map((s) => s as IsoDate);
const date = fc.oneof({ weight: 4, arbitrary: isoDate as fc.Arbitrary<IsoDate> }, { weight: 1, arbitrary: feb29 });

describe('core dates reference model', () => {
  it('core-P24 dates: ISO arithmetic matches a reference model', () => {
    // Feature: skeleton-key-core, Property 24: ISO date arithmetic matches a reference model
    // Validates: Requirements 7.3
    fc.assert(
      fc.property(
        date,
        date,
        fc.integer({ min: -40000, max: 40000 }),
        fc.integer({ min: -1200, max: 1200 }),
        (a, b, n, k) => {
          const added = addDays(a, n);
          const expectedDay = fromCount(dayCount(a) + n);
          expect(added.ok).toBe(expectedDay !== undefined);
          if (added.ok) expect(added.value).toBe(expectedDay);

          const diff = diffDays(a, b);
          expect(diff).toEqual({ ok: true, value: dayCount(b) - dayCount(a) });

          const months = addMonths(a, k);
          const expectedMonth = refAddMonths(a, k);
          expect(months.ok).toBe(expectedMonth !== undefined);
          if (months.ok) expect(months.value).toBe(expectedMonth);

          expect(compareIso(a, b)).toBe(Math.sign(dayCount(a) - dayCount(b)));
        },
      ),
      { numRuns },
    );
  });
});
