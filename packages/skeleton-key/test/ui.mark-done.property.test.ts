import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { nextOccurrence } from '../src/core';
import type { DateEntry, IsoDate } from '../src/core';
import { markDone } from '../src/ui/forms/mark-done';
import { dateEntry, isoDate, numRuns, recurrenceRule } from './arbitraries';

const iso = isoDate as fc.Arbitrary<IsoDate>;
const recurring = fc
  .tuple(dateEntry, recurrenceRule)
  .map(([e, recurrence]): DateEntry => ({ ...e, recurrence }));
const nonRecurring = dateEntry.map((e): DateEntry => ({ ...e, recurrence: null }));

describe('ui mark-done properties', () => {
  // Feature: skeleton-key-ui, Property 51: Marking a date done only ever advances a recurring date or flips done
  // **Validates: Requirements 17.9, 17.10, 17.11**
  it('ui-P51 mark-done: recurring dates advance or return the core error unchanged', () => {
    fc.assert(
      fc.property(recurring, iso, (entry, today) => {
        const before = structuredClone(entry);
        const r = markDone(entry, today);
        const core = nextOccurrence(entry.date, entry.recurrence!, today);
        expect(entry).toEqual(before);
        if (!core.ok) {
          expect(r).toEqual(core);
          return;
        }
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.date > entry.date).toBe(true);
        expect(r.value.date >= today).toBe(true);
        expect(r.value.done).toBe(false);
        expect({ ...r.value, date: entry.date, done: entry.done }).toEqual(entry);
      }),
      { numRuns },
    );
  });

  it('ui-P51 mark-done: non-recurring entries change only done', () => {
    fc.assert(
      fc.property(nonRecurring, iso, (entry, today) => {
        const r = markDone(entry, today);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value).toEqual({ ...entry, done: true });
      }),
      { numRuns },
    );
  });
});
