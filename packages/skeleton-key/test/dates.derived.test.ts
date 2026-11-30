import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { deriveDates, resolveLeadDays, sortDates, statusOf, upcoming } from '../src/core/dates';
import type { DateEntry, IsoDate, Vault } from '../src/core/schema/types';

const d = (s: string): IsoDate => s as IsoDate;
const entry = (over: Partial<DateEntry> = {}): DateEntry => ({
  id: 'a',
  kind: 'k',
  date: d('2025-06-10'),
  title: 't',
  memberIds: [],
  documentIds: [],
  recurrence: null,
  done: false,
  ...over,
});

describe('statusOf edge days', () => {
  const today = d('2025-06-10');
  it('done wins over overdue', () => {
    expect(statusOf(entry({ done: true, date: d('2020-01-01') }), today, 5)).toBe('done');
  });
  it('past is overdue', () => {
    expect(statusOf(entry({ date: d('2025-06-09') }), today, 5)).toBe('overdue');
  });
  it('today is due-soon even with leadDays 0', () => {
    expect(statusOf(entry({ date: today }), today, 0)).toBe('due-soon');
  });
  it('today + leadDays is due-soon, the day after is upcoming', () => {
    expect(statusOf(entry({ date: d('2025-06-15') }), today, 5)).toBe('due-soon');
    expect(statusOf(entry({ date: d('2025-06-16') }), today, 5)).toBe('upcoming');
  });
  it('tomorrow is upcoming with leadDays 0', () => {
    expect(statusOf(entry({ date: d('2025-06-11') }), today, 0)).toBe('upcoming');
  });
});

describe('resolveLeadDays', () => {
  const kinds = [{ id: 'k', defaultLeadDays: 30 }];
  it('prefers entry, then settings, then kind default, then 0', () => {
    expect(resolveLeadDays(entry({ leadDays: 0 }), { leadDaysByKind: { k: 9 } }, kinds)).toBe(0);
    expect(resolveLeadDays(entry(), { leadDaysByKind: { k: 9 } }, kinds)).toBe(9);
    expect(resolveLeadDays(entry(), {}, kinds)).toBe(30);
    expect(resolveLeadDays(entry({ kind: 'x' }), {}, kinds)).toBe(0);
  });
});

describe('deriveDates', () => {
  it('appends one expiry per expiring document', () => {
    const vault = {
      documents: [
        { id: 'p', title: 'Passport', memberIds: ['m'], expiresOn: d('2030-01-01') },
        { id: 'q', title: 'Note', memberIds: [] },
      ],
      dates: [entry()],
    } as unknown as Vault;
    const out = deriveDates(vault);
    expect(out).toHaveLength(2);
    expect(out[1]).toEqual({
      id: 'exp:p',
      kind: 'expiry',
      date: '2030-01-01',
      title: 'Passport',
      memberIds: ['m'],
      documentIds: ['p'],
      recurrence: null,
      done: false,
    });
  });
});

describe('sortDates / upcoming', () => {
  const dateArb = fc
    .tuple(fc.integer({ min: 2024, max: 2026 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 28 }))
    .map(([y, m, day]) => d(`${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`));
  const entriesArb = fc.array(
    fc.record({ id: fc.string({ maxLength: 4 }), date: dateArb, done: fc.boolean() }).map((r) => entry(r)),
    { maxLength: 15 },
  );

  it('sorts by (date, id), does not mutate, keeps length', () => {
    fc.assert(
      fc.property(entriesArb, (es) => {
        const copy = [...es];
        const out = sortDates(es);
        expect(es).toEqual(copy);
        expect(out).toHaveLength(es.length);
        for (let i = 1; i < out.length; i++) {
          const a = out[i - 1]!;
          const b = out[i]!;
          expect(a.date < b.date || (a.date === b.date && a.id <= b.id)).toBe(true);
        }
      }),
    );
  });

  it('upcoming excludes done and past entries and respects limit', () => {
    fc.assert(
      fc.property(entriesArb, dateArb, fc.integer({ min: 0, max: 5 }), (es, today, limit) => {
        const out = upcoming(es, today, limit);
        expect(out.length).toBeLessThanOrEqual(limit);
        for (const e of out) {
          expect(e.done).toBe(false);
          expect(e.date >= today).toBe(true);
        }
      }),
    );
  });
});
