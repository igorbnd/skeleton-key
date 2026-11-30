// Pure date-form logic (Req 17.1 to 17.7, 17.13, 17.14).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { AppConfig, DateEntry, IsoDate, Vault } from '../src/core';
import {
  allowedKinds, emptyDraft, entryFromDraft, followUpEntry, followUpFor, isDerivedId, upsertDate,
  validateDateDraft, withKind, withMembers,
} from '../src/ui/forms/date-form';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { counterIds } from './support/stubs';

const iso = (s: string): IsoDate => s as IsoDate;
const base = fixtureAppConfig.twoTypes;
const config: AppConfig = {
  ...base,
  dateKinds: [
    { id: 'expiry', label: 'k.expiry', defaultLeadDays: 30 },
    { id: 'renewal', label: 'k.renewal', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['alpha'] },
    { id: 'check', label: 'k.check', defaultLeadDays: 5, followUp: { label: 'k.follow', afterMonths: 3 } },
  ],
};
const vault: Vault = {
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members: [
    { id: 'a', type: 'alpha', displayName: 'A', color: 'amber', fields: {} },
    { id: 'b', type: 'beta', displayName: 'B', color: 'teal', fields: {} },
  ],
};
const today = iso('2026-12-01');

describe('date form logic', () => {
  it('offers only kinds allowed for every selected member type (17.1)', () => {
    expect(allowedKinds(config, vault, ['a']).map((k) => k.id)).toEqual(['expiry', 'renewal', 'check']);
    expect(allowedKinds(config, vault, ['a', 'b']).map((k) => k.id)).toEqual(['expiry', 'check']);
    expect(allowedKinds(config, vault, ['b']).map((k) => k.id)).toEqual(['expiry', 'check']);
  });

  it('pre-fills recurrence for recurringByDefault and the user can clear it (17.3)', () => {
    const d = withKind(emptyDraft(config, vault, ['a'], today), config, 'renewal');
    expect(d).toMatchObject({ recurring: true, every: '1', unit: 'year', leadDays: '' });
    const cleared = entryFromDraft({ ...d, title: 'x', recurring: false }, 'n1');
    expect(cleared.recurrence).toBeNull();
    expect(withKind(d, config, 'expiry').recurring).toBe(false);
  });

  it('moves to an allowed kind when the members change', () => {
    const d = withKind(emptyDraft(config, vault, ['a'], today), config, 'renewal');
    expect(withMembers(d, config, vault, ['a', 'b']).kind).toBe('expiry');
  });

  it('reports each validation code (17.4 to 17.7)', () => {
    const ok = { ...emptyDraft(config, vault, ['a'], today), title: 'T' };
    expect(validateDateDraft(ok)).toEqual({});
    expect(validateDateDraft({ ...ok, title: '  ' }).title).toBe('TITLE_REQUIRED');
    expect(validateDateDraft({ ...ok, date: '2026-02-30' }).date).toBe('INVALID_DATE');
    expect(validateDateDraft({ ...ok, recurring: true, every: '0' }).every).toBe('INVALID_RECURRENCE');
    expect(validateDateDraft({ ...ok, recurring: true, every: '1.5' }).every).toBe('INVALID_RECURRENCE');
    expect(validateDateDraft({ ...ok, memberIds: [] }).memberIds).toBe('NO_MEMBER_SELECTED');
  });

  it('builds entries with the given id and omits an empty lead time', () => {
    const e = entryFromDraft({ ...emptyDraft(config, vault, ['a'], today), title: ' T ' }, 'new-1');
    expect(e).toMatchObject({ id: 'new-1', title: 'T', date: today, recurrence: null, done: false });
    expect('leadDays' in e).toBe(false);
    expect(entryFromDraft({ ...emptyDraft(config, vault, ['a'], today), title: 'T', leadDays: '10' }, 'x').leadDays).toBe(10);
  });

  it('adds new entries, replaces edited ones and never stores derived ones (17.14)', () => {
    const e = entryFromDraft({ ...emptyDraft(config, vault, ['a'], today), title: 'T' }, 'e1');
    const v1 = upsertDate(vault, e);
    expect(v1.dates).toHaveLength(1);
    expect(upsertDate(v1, { ...e, title: 'U' }).dates).toEqual([{ ...e, title: 'U' }]);
    const derived: DateEntry = { ...e, id: 'exp:d1' };
    expect(isDerivedId(derived.id)).toBe(true);
    expect(upsertDate(v1, derived)).toBe(v1);
  });

  it('suggests a follow-up only from the kind, as an unconfirmed unrecurring entry (17.13)', () => {
    const kind = config.dateKinds[2];
    const s = followUpFor(kind, '2026-11-30');
    expect(s).toEqual({ label: 'k.follow', afterMonths: 3, date: '2027-02-28' });
    expect(followUpFor(config.dateKinds[0], '2026-11-30')).toBeNull();
    expect(followUpFor(kind, 'nope')).toBeNull();
    const src = entryFromDraft({ ...emptyDraft(config, vault, ['a'], today), title: 'T', kind: 'check' }, 'e1');
    expect(followUpEntry(src, s!, 'R', 'e2')).toMatchObject({ id: 'e2', date: '2027-02-28', done: false, recurrence: null });
  });

  it('every positive integer interval validates and builds a matching rule', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 999 }), fc.constantFrom('month', 'year' as const), (n, unit) => {
        const d = { ...emptyDraft(config, vault, ['a'], today), title: 'T', recurring: true, every: String(n), unit };
        expect(validateDateDraft(d)).toEqual({});
        expect(entryFromDraft(d, 'i').recurrence).toEqual({ every: n, unit });
      }),
    );
  });
});
