import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { documentStatus, filterDocuments, type DocumentFilters } from '../src/core';
import { buildLibraryModel } from '../src/ui/screens/library/model';
import { arbVaultWithConfig, numRuns } from './arbitraries';

describe('ui-P49 library model', () => {
  /** **Validates: Requirements 10.2, 10.3** */
  it('ui-P49 library: tree partitions the filtered list and never shows an excluded document', () => {
    fc.assert(
      fc.property(
        arbVaultWithConfig({ maxMembers: 4, maxDocuments: 8 }),
        fc.nat(),
        fc.nat(),
        fc.nat(),
        fc.nat(),
        fc.boolean(),
        fc.string({ maxLength: 6 }),
        ({ config, vault }, mi, ci, si, ti, useTitle, junk) => {
          const docs = vault.documents;
          const filters: DocumentFilters = {};
          if (mi % 3 === 0 && vault.members.length > 0) {
            filters.memberId = vault.members[mi % vault.members.length]?.id ?? 'none';
          }
          if (ci % 3 === 0) {
            const catId = docs.length > 0 ? docs[ci % docs.length]?.category : config.categories[0]?.id;
            if (catId !== undefined) filters.category = catId;
          }
          if (si % 3 === 0 && docs.length > 0) {
            const d = docs[si % docs.length];
            if (d) filters.status = documentStatus(d);
          }
          const first = docs[ti % Math.max(docs.length, 1)]?.title.split(/\s+/)[0] ?? '';
          const query = useTitle ? first : junk;

          const m = buildLibraryModel(vault, config, query, filters);
          const expected = filterDocuments(docs, query, filters);
          expect(m.filtered).toEqual(expected);

          const placed = m.tree.flatMap((n) => n.documents);
          // exactly the filtered documents, each once
          expect(placed.map((d) => d.id).sort()).toEqual(expected.map((d) => d.id).sort());
          expect(new Set(placed.map((d) => d.id)).size).toBe(placed.length);
          // keyed by own category; nodes are distinct
          for (const n of m.tree) {
            expect(n.documents.length).toBeGreaterThan(0);
            for (const d of n.documents) expect(d.category).toBe(n.categoryId);
          }
          expect(new Set(m.tree.map((n) => n.categoryId)).size).toBe(m.tree.length);
          // nothing excluded appears
          const keep = new Set(expected.map((d) => d.id));
          for (const d of docs) if (!keep.has(d.id)) expect(placed.includes(d)).toBe(false);
        },
      ),
      { numRuns },
    );
  });
});
