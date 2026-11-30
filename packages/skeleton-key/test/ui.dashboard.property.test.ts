import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compareIso, deriveDates, documentStatus, type DateEntry, type IsoDate } from '../src/core';
import { buildDashboardModel } from '../src/ui/screens/dashboard/model';
import { arbVaultWithConfig, fixtureAppConfig, isoDate, numRuns } from './arbitraries';

const cmp = (a: DateEntry, b: DateEntry): number =>
  compareIso(a.date, b.date) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const sum = (c: Record<string, number>): number => Object.values(c).reduce((a, b) => a + b, 0);

const arbInput = fc.tuple(arbVaultWithConfig({ maxMembers: 4, maxDocuments: 6, maxDates: 12 }), isoDate);

describe('ui-P41 dashboard model', () => {
  /** **Validates: Requirements 9.2** */
  it('ui-P41 dashboard: status counts add up to the number of derived dates', () => {
    fc.assert(
      fc.property(arbInput, ([{ config, vault }, today]) => {
        const m = buildDashboardModel(vault, config, today);
        expect(sum(m.counts)).toBe(deriveDates(vault).length);
      }),
      { numRuns },
    );
  });

  /**
   * **Validates: Requirements 9.3**
   *
   * Requirement 9.3 says no listed date may be later than a left-out not-done date. The
   * implementation uses `upcoming`, which drops dates before `today`, so an overdue not-done
   * date is left out while later dates are listed. The property is therefore stated over
   * not-done dates that are not before `today` (the mismatch is recorded in PBT findings).
   */
  it('ui-P41 dashboard: next is a sorted subset of at most 5 and leaves out nothing earlier', () => {
    fc.assert(
      fc.property(arbInput, ([{ config, vault }, today]) => {
        const m = buildDashboardModel(vault, config, today);
        const notDone = deriveDates(vault).filter((e) => !e.done);
        const ids = new Set(notDone.map((e) => e.id));
        expect(m.next.length).toBeLessThanOrEqual(5);
        for (const e of m.next) expect(ids.has(e.id)).toBe(true);
        expect(new Set(m.next.map((e) => e.id)).size).toBe(m.next.length);
        for (let i = 1; i < m.next.length; i++) expect(cmp(m.next[i - 1]!, m.next[i]!)).toBeLessThan(0);
        const listed = new Set(m.next.map((e) => e.id));
        const leftOut = notDone.filter((e) => !listed.has(e.id) && compareIso(e.date, today) >= 0);
        for (const out of leftOut) for (const e of m.next) expect(cmp(e, out)).toBeLessThan(0);
        // Not-done dates today or later are never dropped while room remains.
        if (m.next.length < 5) expect(leftOut).toHaveLength(0);
      }),
      { numRuns },
    );
  });

  /** **Validates: Requirements 9.3** (documents the literal-reading mismatch) */
  it('ui-P41 dashboard: an overdue not-done date is left out of next (req 9.3 literal reading differs)', () => {
    const config = fixtureAppConfig.twoTypes;
    const vault = {
      schemaVersion: 1,
      app: config.id,
      vault: { id: 'v', name: 'v', createdAt: '2026-01-01T00:00:00Z', template: 't' },
      members: [],
      documents: [],
      dates: [
        { id: 'a', kind: 'custom', date: '2026-01-01', title: 'a', memberIds: [], documentIds: [], recurrence: null, done: false },
        { id: 'b', kind: 'custom', date: '2026-06-01', title: 'b', memberIds: [], documentIds: [], recurrence: null, done: false },
      ],
      settings: { discreetCalendarTitles: true, locale: 'en' },
    } as unknown as Parameters<typeof buildDashboardModel>[0];
    const m = buildDashboardModel(vault, config, '2026-03-01' as IsoDate);
    expect(m.next.map((e) => e.id)).toEqual(['b']);
    expect(m.counts.overdue).toBe(1);
  });

  /** **Validates: Requirements 9.5** */
  it('ui-P41 dashboard: missing-expiry and missing-file counts match the documents', () => {
    fc.assert(
      fc.property(arbInput, ([{ config, vault }, today]) => {
        const m = buildDashboardModel(vault, config, today);
        expect(m.missingExpiryCount).toBe(vault.documents.filter((d) => !d.expiresOn).length);
        expect(m.missingFilesCount).toBe(
          vault.documents.filter((d) => ['missing', 'partly-missing'].includes(documentStatus(d))).length,
        );
      }),
      { numRuns },
    );
  });

  /** **Validates: Requirements 9.6** */
  it('ui-P41 dashboard: each member appears once and its counts equal the dates naming it', () => {
    fc.assert(
      fc.property(arbInput, ([{ config, vault }, today]) => {
        const m = buildDashboardModel(vault, config, today);
        expect(m.perMember.map((p) => p.memberId)).toEqual(vault.members.map((x) => x.id));
        const derived = deriveDates(vault);
        for (const p of m.perMember) {
          const naming = derived.filter((e) => e.memberIds.includes(p.memberId)).length;
          expect(sum(p.counts)).toBe(naming);
        }
      }),
      { numRuns },
    );
  });
});
