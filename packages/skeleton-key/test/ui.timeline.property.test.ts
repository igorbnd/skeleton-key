import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compareIso, deriveDates, type DateEntry } from '../src/core';
import { buildTimelineModel } from '../src/ui/screens/timeline/model';
import { arbVaultWithConfig, isoDate, numRuns } from './arbitraries';

const cmp = (a: DateEntry, b: DateEntry): number =>
  compareIso(a.date, b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const arbInput = fc
  .tuple(arbVaultWithConfig({ maxMembers: 4, maxDocuments: 6, maxDates: 12 }), isoDate, fc.boolean(), fc.nat(), fc.boolean())
  .map(([{ config, vault }, today, showDone, pick, useFilter]) => {
    const ids = vault.members.map((m) => m.id);
    // pick === ids.length selects an id that names no member
    const memberId = useFilter ? (ids[pick % (ids.length + 1)] ?? 'no-such-member') : undefined;
    return { config, vault, today, showDone, memberId };
  });

describe('ui-P42 timeline model', () => {
  /** **Validates: Requirements 16.2, 16.3, 16.4, 16.6** */
  it('ui-P42 timeline: partitions every filtered date exactly once, in order', () => {
    fc.assert(
      fc.property(arbInput, ({ config, vault, today, showDone, memberId }) => {
        const groups = buildTimelineModel(vault, config, today, { showDone, ...(memberId === undefined ? {} : { memberId }) });

        // Fixed group order (16.3)
        expect(groups.map((g) => g.period)).toEqual(['past', 'today-and-later']);

        // Exactly the filtered dates, each once (16.2, 16.6)
        const expected = deriveDates(vault)
          .filter((e) => memberId === undefined || e.memberIds.includes(memberId))
          .filter((e) => showDone || !e.done)
          .map((e) => e.id)
          .sort();
        const actual = groups.flatMap((g) => g.items.map((i) => i.entry.id)).sort();
        expect(actual).toEqual(expected);
        if (memberId !== undefined) {
          for (const g of groups) for (const i of g.items) expect(i.entry.memberIds).toContain(memberId);
        }

        // Ascending (date, id) within groups (16.3)
        for (const g of groups) {
          for (let i = 1; i < g.items.length; i++) {
            expect(cmp(g.items[i - 1]!.entry, g.items[i]!.entry)).toBeLessThanOrEqual(0);
          }
        }

        // Past/today split (16.4)
        const [past, later] = groups;
        for (const i of past!.items) expect(compareIso(i.entry.date, today)).toBeLessThan(0);
        for (const i of later!.items) expect(compareIso(i.entry.date, today)).toBeGreaterThanOrEqual(0);
      }),
      { numRuns },
    );
  });
});
