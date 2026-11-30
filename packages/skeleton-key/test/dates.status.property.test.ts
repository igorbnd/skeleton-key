import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays, deriveDates, resolveLeadDays, sortDates, statusOf, upcoming } from '../src/core/dates';
import type { DateEntry, IsoDate, Status, Vault } from '../src/core/schema';
import { dateEntry, isoDate, numRuns } from './arbitraries';

const iso = isoDate as fc.Arbitrary<IsoDate>;
const plus = (d: IsoDate, n: number): IsoDate => {
  const r = addDays(d, n);
  if (!r.ok) throw new Error('out of range');
  return r.value;
};
const uniqueEntries = fc.uniqueArray(dateEntry, { selector: (e) => e.id, maxLength: 12 });

describe('dates properties', () => {
  // Feature: skeleton-key-core, Property 25: deriveDates is the stored dates plus one expiry per expiring document
  // **Validates: Requirements 7.5**
  it('core-P25 dates: deriveDates is stored dates plus one expiry per expiring document', () => {
    const doc = fc.record(
      {
        id: fc.stringMatching(/^d[0-9]{1,3}$/),
        title: fc.string({ maxLength: 8 }),
        memberIds: fc.array(fc.stringMatching(/^m[0-9]$/), { maxLength: 2 }),
        expiresOn: iso,
      },
      { requiredKeys: ['id', 'title', 'memberIds'] },
    );
    fc.assert(
      fc.property(fc.uniqueArray(doc, { selector: (d) => d.id, maxLength: 8 }), fc.array(dateEntry, { maxLength: 5 }), (docs, dates) => {
        const vault = { documents: docs, dates } as unknown as Vault;
        const out = deriveDates(vault);
        const expiring = docs.filter((d) => d.expiresOn !== undefined);
        expect(out).toHaveLength(dates.length + expiring.length);
        expect(out.slice(0, dates.length)).toEqual(dates);
        out.slice(dates.length).forEach((e, i) => {
          const d = expiring[i]!;
          expect(e).toMatchObject({
            id: `exp:${d.id}`,
            kind: 'expiry',
            date: d.expiresOn,
            title: d.title,
            documentIds: [d.id],
            recurrence: null,
            done: false,
          });
          expect(e.memberIds).toEqual(d.memberIds);
        });
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 26: statusOf follows the precedence rule, including its boundaries
  // **Validates: Requirements 7.6, 7.7**
  it('core-P26 dates: statusOf follows precedence and boundaries', () => {
    fc.assert(
      fc.property(dateEntry, iso, fc.integer({ min: 0, max: 400 }), (e, today, lead) => {
        const s = statusOf(e, today, lead);
        const expected: Status = e.done
          ? 'done'
          : e.date < today
            ? 'overdue'
            : e.date <= plus(today, lead)
              ? 'due-soon'
              : 'upcoming';
        expect(s).toBe(expected);
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(dateEntry, iso, fc.integer({ min: 0, max: 400 }), (base, today, lead) => {
        const at = (date: IsoDate): Status => statusOf({ ...base, done: false, date }, today, lead);
        expect(at(today)).toBe('due-soon');
        expect(at(plus(today, lead))).toBe('due-soon');
        expect(at(plus(today, lead + 1))).toBe('upcoming');
        expect(at(plus(today, -1))).toBe('overdue');
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 27: resolveLeadDays follows its precedence chain
  // **Validates: Requirements 7.8**
  it('core-P27 dates: resolveLeadDays follows its precedence chain', () => {
    const lead = fc.option(fc.integer({ min: 0, max: 90 }), { nil: undefined });
    fc.assert(
      fc.property(dateEntry, lead, lead, lead, (base, own, perKind, def) => {
        const e: DateEntry = { ...base };
        delete e.leadDays;
        if (own !== undefined) e.leadDays = own;
        const settings = perKind === undefined ? {} : { leadDaysByKind: { [e.kind]: perKind } };
        const kinds = def === undefined ? [] : [{ id: e.kind, defaultLeadDays: def }];
        expect(resolveLeadDays(e, settings, kinds)).toBe(own ?? perKind ?? def ?? 0);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 28: Status only advances monotonically as time passes
  // **Validates: Requirements 7.9**
  it('core-P28 dates: status only advances as time passes', () => {
    const rank: Record<Status, number> = { upcoming: 0, 'due-soon': 1, overdue: 2, done: 3 };
    fc.assert(
      fc.property(dateEntry, iso, fc.integer({ min: 0, max: 3000 }), fc.integer({ min: 0, max: 400 }), (e, t1, gap, lead) => {
        const a = statusOf(e, t1, lead);
        const b = statusOf(e, plus(t1, gap), lead);
        if (e.done) {
          expect(a).toBe('done');
          expect(b).toBe('done');
        } else {
          expect(rank[b]).toBeGreaterThanOrEqual(rank[a]);
        }
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 29: sortDates is a stable, tie-free total order
  // **Validates: Requirements 7.10, 7.11**
  it('core-P29 dates: sortDates is a stable, tie-free total order', () => {
    fc.assert(
      fc.property(uniqueEntries, fc.integer(), (entries, seed) => {
        const input = [...entries];
        const out = sortDates(entries);
        expect(entries).toEqual(input);
        expect(out).toHaveLength(entries.length);
        for (let i = 1; i < out.length; i++) {
          const a = out[i - 1]!;
          const b = out[i]!;
          expect(a.date < b.date || (a.date === b.date && a.id < b.id)).toBe(true);
        }
        // Any input order gives the same output (total order, no ties).
        const rotated = entries.length ? [...entries.slice(seed % entries.length >= 0 ? seed % entries.length : 0), ...entries.slice(0, seed % entries.length >= 0 ? seed % entries.length : 0)] : [];
        expect(sortDates(rotated)).toEqual(out);
      }),
      { numRuns },
    );
    // Duplicate (date, id) pairs keep their input order.
    fc.assert(
      fc.property(dateEntry, fc.array(fc.string({ maxLength: 4 }), { minLength: 2, maxLength: 5 }), (base, titles) => {
        const same = titles.map((title) => ({ ...base, title }));
        expect(sortDates(same).map((e) => e.title)).toEqual(titles);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 30: upcoming filters, sorts and limits correctly
  // **Validates: Requirements 7.12**
  it('core-P30 dates: upcoming filters, sorts and limits correctly', () => {
    fc.assert(
      fc.property(uniqueEntries, iso, fc.integer({ min: 0, max: 15 }), (entries, today, limit) => {
        const out = upcoming(entries, today, limit);
        const expected = sortDates(entries.filter((e) => !e.done && e.date >= today)).slice(0, limit);
        expect(out).toEqual(expected);
        expect(out.length).toBeLessThanOrEqual(limit);
      }),
      { numRuns },
    );
  });
});
