import { inferCategory } from '../paths';
import type { CategoryConfig, RelPath } from '../paths';
import type { DiskFile, DocFile, Document, Vault } from '../schema';

export interface ReconcileOptions {
  categories: readonly CategoryConfig[];
  /** Identifier generator, supplied by the caller so core stays deterministic. */
  nextId: () => string;
}

export interface ReconcileReport {
  added: string[];
  relinked: { path: RelPath; from: RelPath }[];
  newlyMissing: RelPath[];
  restored: RelPath[];
}

const fingerprintOf = (f: DiskFile): DocFile['fingerprint'] => ({
  name: f.name,
  size: f.size,
  lastModified: f.lastModified,
});

const titleFromName = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

/**
 * Match the vault's files against what is on disk. Pure: inputs are never mutated.
 * Files that vanish are marked missing and stay in their document.
 */
export function reconcile(
  vault: Vault,
  files: readonly DiskFile[],
  options: ReconcileOptions,
): { vault: Vault; report: ReconcileReport } {
  const next = structuredClone(vault);
  const report: ReconcileReport = { added: [], relinked: [], newlyMissing: [], restored: [] };

  const diskByPath = new Map<RelPath, DiskFile>();
  for (const f of files) if (!diskByPath.has(f.path)) diskByPath.set(f.path, f);

  const matchedDisk = new Set<RelPath>();
  const unmatchedDoc: DocFile[] = [];

  // Exact path match.
  for (const doc of next.documents) {
    for (const file of doc.files) {
      const disk = diskByPath.get(file.path);
      if (disk && !matchedDisk.has(disk.path)) {
        if (file.status === 'missing') report.restored.push(file.path);
        file.status = 'linked';
        file.fingerprint = fingerprintOf(disk);
        matchedDisk.add(disk.path);
      } else {
        unmatchedDoc.push(file);
      }
    }
  }
  const unmatchedDisk = [...diskByPath.values()].filter((d) => !matchedDisk.has(d.path));

  // Rename detection: only when exactly one candidate sits on each side.
  const key = (size: number, modified: number): string => `${size}:${modified}`;
  const docGroups = new Map<string, DocFile[]>();
  for (const f of unmatchedDoc) {
    const k = key(f.fingerprint.size, f.fingerprint.lastModified);
    docGroups.set(k, [...(docGroups.get(k) ?? []), f]);
  }
  const diskGroups = new Map<string, DiskFile[]>();
  for (const d of unmatchedDisk) {
    const k = key(d.size, d.lastModified);
    diskGroups.set(k, [...(diskGroups.get(k) ?? []), d]);
  }
  const relinkedDocFiles = new Set<DocFile>();
  const relinkedDisk = new Set<RelPath>();
  for (const [k, docs] of docGroups) {
    const disks = diskGroups.get(k);
    const doc = docs[0];
    const disk = disks?.[0];
    if (docs.length === 1 && disks?.length === 1 && doc && disk) {
      report.relinked.push({ path: disk.path, from: doc.path });
      doc.path = disk.path;
      doc.fingerprint = fingerprintOf(disk);
      doc.status = 'linked';
      relinkedDocFiles.add(doc);
      relinkedDisk.add(disk.path);
    }
  }

  // Still-unmatched document files become missing, never removed.
  for (const f of unmatchedDoc) {
    if (relinkedDocFiles.has(f)) continue;
    if (f.status === 'linked') report.newlyMissing.push(f.path);
    f.status = 'missing';
  }

  // Still-unmatched disk files become new, unreviewed documents.
  for (const d of unmatchedDisk) {
    if (relinkedDisk.has(d.path)) continue;
    const doc: Document = {
      id: options.nextId(),
      files: [{ path: d.path, fingerprint: fingerprintOf(d), status: 'linked' }],
      reviewed: false,
      title: titleFromName(d.name),
      category: inferCategory(options.categories, d.path),
      memberIds: [],
      tags: [],
      notes: '',
      fields: {},
    };
    next.documents.push(doc);
    report.added.push(doc.id);
  }

  return { vault: next, report };
}
