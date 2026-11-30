import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { documentStatus, mergeDocuments, splitFile } from '../src/core/documents';
import type { Document, Vault } from '../src/core/schema';
import { numRuns, vault } from './arbitraries';

const paths = (v: Vault): string[] => v.documents.flatMap((d) => d.files.map((f) => f.path)).sort();

/** A vault with a chosen target and 1..n sources (target is '' when the vault is too small). */
const mergeCase = vault({ maxDocuments: 5 }).chain((v) => {
  const ids = v.documents.map((d) => d.id);
  if (ids.length < 2) return fc.constant({ v, target: '', sources: [] as string[] });
  return fc.shuffledSubarray(ids, { minLength: 2 }).map((s) => ({ v, target: s[0]!, sources: s.slice(1) }));
});

describe('documents properties', () => {
  // Feature: skeleton-key-core, Property 19: Merge and split preserve the file-path multiset and target metadata
  // **Validates: Requirements 6.2, 6.12**
  it('core-P19 documents: merge and split preserve the path multiset and target metadata', () => {
    fc.assert(
      fc.property(mergeCase, ({ v, target, sources }) => {
        if (!target) return;
        const before = structuredClone(v);
        const r = mergeDocuments(v, target, sources);
        expect(v).toEqual(before);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(paths(r.value)).toEqual(paths(v));
        const old = v.documents.find((d) => d.id === target)!;
        const now = r.value.documents.find((d) => d.id === target)!;
        const keep = (d: Document) => ({ ...d, files: undefined, tags: undefined, notes: undefined });
        expect(keep(now)).toEqual(keep(old));
        expect(r.value.documents.map((d) => d.id)).toEqual(
          v.documents.map((d) => d.id).filter((id) => !sources.includes(id)),
        );
        const expected = [old, ...sources.map((id) => v.documents.find((d) => d.id === id)!)].flatMap((d) => d.files);
        expect(now.files).toEqual(expected);
      }),
      { numRuns },
    );
    fc.assert(
      fc.property(vault({ maxDocuments: 4 }), fc.nat(), fc.nat(), (v, di, fi) => {
        const multi = v.documents.filter((d) => d.files.length > 1);
        if (multi.length === 0) return;
        const doc = multi[di % multi.length]!;
        const file = doc.files[fi % doc.files.length]!;
        const r = splitFile(v, doc.id, file.path, 'split-new-id');
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(paths(r.value)).toEqual(paths(v));
        const orig = r.value.documents.find((d) => d.id === doc.id)!;
        const created = r.value.documents.find((d) => d.id === 'split-new-id')!;
        expect(orig.files).toHaveLength(doc.files.length - 1);
        expect(created.files).toEqual([file]);
        expect(created).toMatchObject({ reviewed: false, category: doc.category, memberIds: doc.memberIds });
        expect({ ...orig, files: undefined }).toEqual({ ...doc, files: undefined });
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 20: Merge unions tags in order, preserving first occurrence
  // **Validates: Requirements 6.3**
  it('core-P20 documents: merge unions tags in order', () => {
    fc.assert(
      fc.property(mergeCase, ({ v, target, sources }) => {
        if (!target) return;
        const r = mergeDocuments(v, target, sources);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const all = [target, ...sources].flatMap((id) => v.documents.find((d) => d.id === id)!.tags);
        expect(r.value.documents.find((d) => d.id === target)!.tags).toEqual([...new Set(all)]);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 21: Merge concatenates non-empty notes
  // **Validates: Requirements 6.4**
  it('core-P21 documents: merge concatenates non-empty notes', () => {
    fc.assert(
      fc.property(mergeCase, ({ v, target, sources }) => {
        if (!target) return;
        const r = mergeDocuments(v, target, sources);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const notes = (id: string) => v.documents.find((d) => d.id === id)!.notes;
        const nonEmpty = sources.map(notes).filter((n) => n.trim() !== '');
        const got = r.value.documents.find((d) => d.id === target)!.notes;
        if (nonEmpty.length === 0) expect(got).toBe(notes(target));
        else expect(got).toBe([...(notes(target).trim() === '' ? [] : [notes(target)]), ...nonEmpty].join('\n\n'));
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 22: Merge re-points date references without duplication
  // **Validates: Requirements 6.5**
  it('core-P22 documents: merge re-points date references without duplication', () => {
    fc.assert(
      fc.property(mergeCase, fc.array(fc.nat(), { minLength: 12, maxLength: 12 }), ({ v, target, sources }, picks) => {
        if (!target) return;
        const ids = v.documents.map((d) => d.id);
        const withRefs = structuredClone(v);
        withRefs.dates.forEach((e, i) => {
          e.documentIds = [0, 1, 2].map((j) => ids[(picks[(i * 3 + j) % picks.length] ?? 0) % ids.length]!);
        });
        const r = mergeDocuments(withRefs, target, sources);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        r.value.dates.forEach((e, i) => {
          const orig = withRefs.dates[i]!.documentIds;
          expect(e.documentIds.some((id) => sources.includes(id))).toBe(false);
          expect(new Set(e.documentIds).size).toBe(e.documentIds.length);
          expect(e.documentIds).toEqual([...new Set(orig.map((id) => (sources.includes(id) ? target : id)))]);
        });
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 23: documentStatus follows the precedence rule
  // **Validates: Requirements 6.13**
  it('core-P23 documents: documentStatus follows the precedence rule', () => {
    const statuses = fc.array(fc.constantFrom('linked' as const, 'missing' as const), { minLength: 1, maxLength: 4 });
    fc.assert(
      fc.property(statuses, fc.boolean(), (list, reviewed) => {
        const files = list.map((status, i) => ({
          path: `p/${i}` as never,
          fingerprint: { name: 'n', size: 0, lastModified: 0 },
          status,
        }));
        const doc: Document = {
          id: 'd', files, reviewed, title: '', category: '', memberIds: [], tags: [], notes: '', fields: {},
        };
        const expected = list.every((s) => s === 'missing')
          ? 'missing'
          : list.some((s) => s === 'missing')
            ? 'partly-missing'
            : reviewed
              ? 'ok'
              : 'unreviewed';
        expect(documentStatus(doc)).toBe(expected);
      }),
      { numRuns },
    );
  });
});
