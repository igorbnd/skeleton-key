// Pure member-form logic (Req 18.2 to 18.4).
import { describe, expect, it } from 'vitest';
import type { AppConfig, Member, Vault } from '../src/core';
import {
  addQuickMember,
  draftFromMember,
  emptyMemberDraft,
  hasMemberErrors,
  memberFromDraft,
  resolveMemberColor,
  suggestColor,
  upsertMember,
  validateMemberDraft,
  withType,
} from '../src/ui/forms/member-form';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { counterIds } from './support/stubs';

const base = fixtureAppConfig.twoTypes;
const config: AppConfig = {
  ...base,
  memberTypes: [
    {
      id: 'alpha', label: 'm.alpha', plural: 'm.alphas', icon: 'u',
      fields: [
        { id: 'tag', label: 'f.tag', kind: 'text' },
        { id: 'size', label: 'f.size', kind: 'number' },
        { id: 'kind', label: 'f.kind', kind: 'select', options: ['one', 'two'] },
      ],
    },
    { id: 'beta', label: 'm.beta', plural: 'm.betas', icon: 'u', fields: [] },
  ],
};
const vault = (members: Member[] = []): Vault => ({
  ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }),
  members,
});

describe('member form logic', () => {
  it('refuses an empty or blank name with MEMBER_NAME_REQUIRED', () => {
    const d = emptyMemberDraft(config, vault());
    expect(validateMemberDraft(d)).toEqual({ displayName: 'MEMBER_NAME_REQUIRED' });
    expect(hasMemberErrors(validateMemberDraft({ ...d, displayName: ' \t ' }))).toBe(true);
    expect(hasMemberErrors(validateMemberDraft({ ...d, displayName: 'A' }))).toBe(false);
  });

  it('builds a member with trimmed name, typed field values and no empty or unknown fields', () => {
    const d = {
      type: 'alpha', displayName: '  Ann ', color: 'teal',
      fields: { tag: ' x ', size: '4.5', kind: 'two', extra: 'ignored' },
    };
    expect(memberFromDraft(d, config, 'm9')).toEqual({
      id: 'm9', type: 'alpha', displayName: 'Ann', color: 'teal', fields: { tag: 'x', size: 4.5, kind: 'two' },
    });
    const sparse = { ...d, fields: { tag: '', size: 'abc', kind: 'three' } };
    expect(memberFromDraft(sparse, config, 'm9').fields).toEqual({});
  });

  it('round-trips an existing member through a draft, and drops fields when the type changes', () => {
    const m: Member = { id: 'm1', type: 'alpha', displayName: 'Ann', color: 'rose', fields: { tag: 'x', size: 3 } };
    const d = draftFromMember(m);
    expect(d.fields).toEqual({ tag: 'x', size: '3' });
    expect(memberFromDraft(d, config, 'm1')).toEqual(m);
    expect(withType(d, 'beta').fields).toEqual({});
    expect(withType(d, 'alpha')).toBe(d);
  });

  it('suggests an unused colour and maps unknown colours to slate', () => {
    const used = vault([{ id: 'm1', type: 'alpha', displayName: 'A', color: 'amber', fields: {} }]);
    expect(suggestColor(vault())).toBe('amber');
    expect(suggestColor(used)).toBe('teal');
    expect(resolveMemberColor('nonsense')).toBe('slate');
  });

  it('upserts by id without changing the input vault', () => {
    const a: Member = { id: 'm1', type: 'alpha', displayName: 'A', color: 'amber', fields: {} };
    const v = vault([a]);
    const added = upsertMember(v, { ...a, id: 'm2' });
    expect(added.members.map((m) => m.id)).toEqual(['m1', 'm2']);
    const renamed = upsertMember(v, { ...a, displayName: 'B' });
    expect(renamed.members).toEqual([{ ...a, displayName: 'B' }]);
    expect(v.members[0]?.displayName).toBe('A');
  });
});

describe('addQuickMember (Add documents dialog)', () => {
  it('adds a member with the chosen type, a trimmed name, an unused colour and no fields', () => {
    const v = vault([{ id: 'm1', type: 'alpha', displayName: 'A', color: 'amber', fields: {} }]);
    const res = addQuickMember(v, config, { type: 'beta', displayName: '  New one ' }, 'm2');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.member).toEqual({ id: 'm2', type: 'beta', displayName: 'New one', color: 'teal', fields: {} });
    expect(res.value.vault.members.map((m) => m.id)).toEqual(['m1', 'm2']);
    // The input vault is not changed.
    expect(v.members).toHaveLength(1);
  });

  it('adds the first member to an empty vault', () => {
    const res = addQuickMember(vault(), config, { type: 'alpha', displayName: 'First' }, 'x1');
    expect(res.ok && res.value.vault.members).toEqual([{ id: 'x1', type: 'alpha', displayName: 'First', color: 'amber', fields: {} }]);
  });

  it('refuses a blank name with MEMBER_NAME_REQUIRED and leaves the vault alone', () => {
    const v = vault();
    for (const displayName of ['', '   ', '\t\n']) {
      expect(addQuickMember(v, config, { type: 'alpha', displayName }, 'x')).toEqual({ ok: false, error: 'MEMBER_NAME_REQUIRED' });
    }
    expect(v.members).toEqual([]);
  });

  it('falls back to the first configured type for an unknown type', () => {
    const res = addQuickMember(vault(), config, { type: 'not-a-type', displayName: 'Z' }, 'z');
    expect(res.ok && res.value.member.type).toBe('alpha');
  });
});
