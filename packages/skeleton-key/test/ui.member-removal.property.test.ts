import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseVault, serializeVault } from '../src/core';
import type { Vault } from '../src/core';
import { removeMember } from '../src/ui/forms/member-removal';
import { numRuns, vault } from './arbitraries';

/** A vault plus a target id: an existing member (optionally stripped of references) or an unknown id. */
const scenario = fc
  .tuple(vault(), fc.nat(), fc.boolean(), fc.boolean())
  .map(([v, idx, strip, unknown]): { v: Vault; id: string } => {
    if (unknown || v.members.length === 0) return { v, id: 'unknown-member' };
    const id = v.members[idx % v.members.length]!.id;
    if (!strip) return { v, id };
    return {
      id,
      v: {
        ...v,
        documents: v.documents.map((d) => ({ ...d, memberIds: d.memberIds.filter((m) => m !== id) })),
        dates: v.dates.map((d) => ({ ...d, memberIds: d.memberIds.filter((m) => m !== id) })),
      },
    };
  });

describe('ui member-removal properties', () => {
  // Feature: skeleton-key-ui, Property 52: Member removal is all-or-nothing and leaves no dangling reference
  // **Validates: Requirements 18.6**
  it('ui-P52 member-removal: all-or-nothing, no dangling reference, result re-parses', () => {
    fc.assert(
      fc.property(scenario, ({ v, id }) => {
        const before = serializeVault(v);
        const docCount = v.documents.filter((d) => d.memberIds.includes(id)).length;
        const dateCount = v.dates.filter((d) => d.memberIds.includes(id)).length;
        const r = removeMember(v, id);
        expect(serializeVault(v)).toBe(before);
        if (docCount > 0 || dateCount > 0) {
          expect(r).toEqual({ ok: false, error: { code: 'MEMBER_IN_USE', documentCount: docCount, dateCount } });
          return;
        }
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.value.members.some((m) => m.id === id)).toBe(false);
        expect(r.value.members.length).toBe(v.members.filter((m) => m.id !== id).length);
        expect(r.value.documents.some((d) => d.memberIds.includes(id))).toBe(false);
        expect(r.value.dates.some((d) => d.memberIds.includes(id))).toBe(false);
        expect(r.value.documents).toEqual(v.documents);
        expect(r.value.dates).toEqual(v.dates);
        const reparsed = parseVault(serializeVault(r.value));
        expect(reparsed.ok).toBe(true);
      }),
      { numRuns },
    );
  });
});
