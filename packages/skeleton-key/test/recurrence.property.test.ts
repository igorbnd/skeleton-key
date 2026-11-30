import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addMonths, diffDays } from '../src/core/dates';
import type { IsoDate } from '../src/core/dates';
import { nextOccurrence } from '../src/core/recurrence';
import { isoDate, numRuns, validRecurrenceRule } from './arbitraries';

const iso = isoDate as fc.Arbitrary<IsoDate>;
const stepOf = (r: { every: number; unit: 'month' | 'year' }): number => r.every * (r.unit === 'year' ? 12 : 1);

describe('recurrence properties', () => {
  // Feature: skeleton-key-core, Property 31: nextOccurrence returns a valid future-or-present occurrence
  // **Validates: Requirements 8.5**
  it('core-P31 recurrence: nextOccurrence returns a valid future-or-present occurrence', () => {
    fc.assert(
      fc.property(iso, validRecurrenceRule, iso, (anchor, rule, today) => {
        const r = nextOccurrence(anchor, rule, today);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value >= today).toBe(true);
        // It is the anchor or the anchor advanced by a whole number of steps.
        const k = [...Array(3000).keys()].find((i) => {
          const c = addMonths(anchor, i * stepOf(rule));
          return c.ok && c.value === r.value;
        });
        expect(k).toBeDefined();
        // It is minimal: the previous occurrence (if any) is before today.
        if (k !== undefined && k > 0) {
          const prev = addMonths(anchor, (k - 1) * stepOf(rule));
          expect(prev.ok && prev.value < today).toBe(true);
        }
        if (anchor >= today) expect(r.value).toBe(anchor);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 32: Recurrence occurrences strictly increase with month-end clamping
  // **Validates: Requirements 8.6**
  it('core-P32 recurrence: occurrences strictly increase with month-end clamping', () => {
    fc.assert(
      fc.property(iso, validRecurrenceRule, (anchor, rule) => {
        const a = Number(anchor.slice(0, 4)) * 12 + Number(anchor.slice(5, 7)) - 1;
        let prev: IsoDate | null = null;
        for (let k = 0; k < 8; k++) {
          const c = addMonths(anchor, k * stepOf(rule));
          expect(c.ok).toBe(true);
          if (!c.ok) return;
          const month = Number(c.value.slice(0, 4)) * 12 + Number(c.value.slice(5, 7)) - 1;
          expect(month).toBe(a + k * stepOf(rule));
          expect(Number(c.value.slice(8, 10))).toBeLessThanOrEqual(Number(anchor.slice(8, 10)));
          if (prev) {
            const gap = diffDays(prev, c.value);
            expect(gap.ok && gap.value > 0).toBe(true);
          }
          prev = c.value;
        }
      }),
      { numRuns },
    );
  });
});
