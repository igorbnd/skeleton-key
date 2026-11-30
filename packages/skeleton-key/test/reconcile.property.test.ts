import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { reconcile } from '../src/core/reconcile';
import type { ReconcileOptions } from '../src/core/reconcile';
import type { DiskFile, RelPath, Vault } from '../src/core/schema';
import { diskFile, numRuns, vault } from './arbitraries';

const categories = [{ id: 'x', folderAliases: ['x'] }];
const counter = (): ReconcileOptions => {
  let n = 0;
  return { categories, nextId: () => `new${n++}` };
};
const dedupe = (files: DiskFile[]): DiskFile[] => {
  const seen = new Set<string>();
  return files.filter((f) => !seen.has(f.path) && seen.add(f.path));
};
/** Disk files: some taken from the vault (same path), the rest arbitrary. */
const scenario = vault().chain((v) => {
  const known = v.documents.flatMap((d) => d.files).map((f) => ({
    path: f.path,
    name: f.path.split('/').pop() ?? f.path,
    size: f.fingerprint.size,
    lastModified: f.fingerprint.lastModified,
  }));
  return fc
    .tuple(known.length ? fc.subarray(known) : fc.constant<DiskFile[]>([]), fc.array(diskFile(), { maxLength: 4 }))
    .map(([a, b]) => ({ v, files: dedupe([...a, ...b]) }));
});

describe('reconcile properties', () => {
  // Feature: skeleton-key-core, Property 13: Reconciliation preserves every existing document
  // **Validates: Requirements 5.7**
  it('core-P13 reconcile: preserves every existing document', () => {
    fc.assert(
      fc.property(scenario, ({ v, files }) => {
        const before = structuredClone(v);
        const out = reconcile(v, files, counter()).vault;
        expect(v).toEqual(before);
        v.documents.forEach((doc, i) => {
          const got = out.documents.find((d) => d.id === doc.id);
          expect(got).toBeDefined();
          const strip = <T extends { files: unknown }>(d: T) => ({ ...d, files: undefined });
          expect(strip(got!)).toEqual(strip(doc));
          expect(out.documents[i]?.id).toBe(doc.id);
        });
        expect(out.members).toEqual(v.members);
        expect(out.dates).toEqual(v.dates);
        expect(out.settings).toEqual(v.settings);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 14: Reconciliation covers disk files exactly once
  // **Validates: Requirements 5.9**
  it('core-P14 reconcile: covers disk files exactly once', () => {
    fc.assert(
      fc.property(scenario, ({ v, files }) => {
        const out = reconcile(v, files, counter()).vault;
        const all = out.documents.flatMap((d) => d.files);
        expect(new Set(all.map((f) => f.path)).size).toBe(all.length);
        for (const f of files) {
          const hits = all.filter((x) => x.path === f.path);
          expect(hits).toHaveLength(1);
          expect(hits[0]!.status).toBe('linked');
        }
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 15: Reconciliation is idempotent
  // **Validates: Requirements 5.10**
  it('core-P15 reconcile: is idempotent', () => {
    fc.assert(
      fc.property(scenario, ({ v, files }) => {
        const once = reconcile(v, files, counter());
        const twice = reconcile(once.vault, files, counter());
        expect(twice.vault).toEqual(once.vault);
        expect(twice.report).toEqual({ added: [], relinked: [], newlyMissing: [], restored: [] });
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 16: Unique fingerprint matches are tracked as renames
  // **Validates: Requirements 5.3, 5.11**
  it('core-P16 reconcile: unique fingerprint matches are tracked as renames', () => {
    fc.assert(
      fc.property(vault({ maxDocuments: 3 }), fc.nat(), (v, pick) => {
        const all = v.documents.flatMap((d, di) => d.files.map((f, fi) => ({ di, fi, f })));
        if (all.length === 0) return;
        const target = all[pick % all.length]!;
        // The fingerprint must be unique among the vault's files.
        const sameFp = all.filter((x) => x.f.fingerprint.size === target.f.fingerprint.size && x.f.fingerprint.lastModified === target.f.fingerprint.lastModified);
        if (sameFp.length !== 1) return;
        const newPath = 'moved/elsewhere.bin' as RelPath;
        const files: DiskFile[] = all.map(({ f }) =>
          f === target.f
            ? { path: newPath, name: 'elsewhere.bin', size: f.fingerprint.size, lastModified: f.fingerprint.lastModified }
            : { path: f.path, name: f.fingerprint.name, size: f.fingerprint.size, lastModified: f.fingerprint.lastModified },
        );
        const { vault: out, report } = reconcile(v, files, counter());
        const moved = out.documents[target.di]!.files[target.fi]!;
        expect(moved.path).toBe(newPath);
        expect(moved.label).toBe(target.f.label);
        expect(moved.status).toBe('linked');
        expect(report.relinked).toEqual([{ path: newPath, from: target.f.path }]);
        expect(report.added).toEqual([]);
        expect(out.documents[target.di]!.id).toBe(v.documents[target.di]!.id);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 17: Ambiguous fingerprint matches relink nothing
  // **Validates: Requirements 5.4**
  it('core-P17 reconcile: ambiguous fingerprint matches relink nothing', () => {
    fc.assert(
      fc.property(fc.nat({ max: 1e6 }), fc.nat({ max: 1e12 }), fc.boolean(), (size, mod, ambiguousOnDisk) => {
        const fp = (name: string) => ({ name, size, lastModified: mod });
        const v: Vault = {
          schemaVersion: 1,
          app: 'a',
          vault: { id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' },
          members: [],
          documents: [
            { id: 'd1', files: [{ path: 'a/1' as RelPath, fingerprint: fp('1'), status: 'linked' }], reviewed: true, title: 't', category: 'x', memberIds: [], tags: [], notes: '', fields: {} },
            ...(ambiguousOnDisk
              ? []
              : [{ id: 'd2', files: [{ path: 'a/2' as RelPath, fingerprint: fp('2'), status: 'linked' as const }], reviewed: true, title: 't', category: 'x', memberIds: [], tags: [], notes: '', fields: {} }]),
          ],
          dates: [],
          settings: {},
        };
        const disk: DiskFile[] = ambiguousOnDisk
          ? [
              { path: 'b/1' as RelPath, name: '1', size, lastModified: mod },
              { path: 'b/2' as RelPath, name: '2', size, lastModified: mod },
            ]
          : [{ path: 'b/1' as RelPath, name: '1', size, lastModified: mod }];
        const { vault: out, report } = reconcile(v, disk, counter());
        expect(report.relinked).toEqual([]);
        for (const d of v.documents) expect(out.documents.find((x) => x.id === d.id)!.files[0]!.status).toBe('missing');
        expect(report.added).toHaveLength(disk.length);
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 18: Missing files are never dropped
  // **Validates: Requirements 5.5, 5.12**
  it('core-P18 reconcile: missing files are never dropped', () => {
    fc.assert(
      fc.property(scenario, ({ v, files }) => {
        const out = reconcile(v, files, counter()).vault;
        const onDisk = new Set(files.map((f) => f.path));
        for (const doc of v.documents) {
          const got = out.documents.find((d) => d.id === doc.id)!;
          expect(got.files.length).toBeGreaterThanOrEqual(doc.files.length);
          doc.files.forEach((f, i) => {
            const after = got.files[i]!;
            // A file absent from disk either stays missing at its path or was relinked to a disk path.
            if (!onDisk.has(f.path) && after.path === f.path) expect(after.status).toBe('missing');
            if (after.path !== f.path) expect(onDisk.has(after.path)).toBe(true);
          });
        }
      }),
      { numRuns },
    );
  });
});
