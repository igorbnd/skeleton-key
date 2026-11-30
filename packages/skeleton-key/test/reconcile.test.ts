import { expect, it } from 'vitest';
import { reconcile } from '../src/core/reconcile';
import type { DiskFile, RelPath, Vault } from '../src/core/schema';

const p = (s: string): RelPath => s as RelPath;
const file = (path: string, size: number, lastModified: number, status: 'linked' | 'missing' = 'linked') => ({
  path: p(path),
  fingerprint: { name: path.split('/').pop()!, size, lastModified },
  status,
});
const doc = (id: string, files: ReturnType<typeof file>[]) => ({
  id,
  files,
  reviewed: true,
  title: id,
  category: 'x',
  memberIds: [],
  tags: [],
  notes: '',
  fields: {},
});

it('reports added, relinked, newlyMissing and restored together', () => {
  const vault: Vault = {
    schemaVersion: 1,
    app: 'a',
    vault: { id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' },
    members: [{ id: 'm', type: 't', displayName: 'N', color: 'c', fields: {} }],
    documents: [
      doc('keep', [file('x/kept.pdf', 1, 1)]),
      doc('moved', [file('x/old.pdf', 2, 2)]),
      doc('gone', [file('x/gone.pdf', 3, 3)]),
      doc('back', [file('x/back.pdf', 4, 4, 'missing')]),
    ],
    dates: [],
    settings: { locale: 'en' },
  };
  const disk: DiskFile[] = [
    { path: p('x/kept.pdf'), name: 'kept.pdf', size: 1, lastModified: 1 },
    { path: p('x/new-name.pdf'), name: 'new-name.pdf', size: 2, lastModified: 2 },
    { path: p('x/back.pdf'), name: 'back.pdf', size: 4, lastModified: 4 },
    { path: p('x/fresh.pdf'), name: 'fresh.pdf', size: 9, lastModified: 9 },
  ];
  const { vault: out, report } = reconcile(vault, disk, { categories: [{ id: 'x', folderAliases: ['x'] }], nextId: () => 'n1' });
  expect(report).toEqual({
    added: ['n1'],
    relinked: [{ path: 'x/new-name.pdf', from: 'x/old.pdf' }],
    newlyMissing: ['x/gone.pdf'],
    restored: ['x/back.pdf'],
  });
  expect(out.documents.at(-1)).toMatchObject({ id: 'n1', reviewed: false, title: 'fresh', category: 'x', memberIds: [] });
  expect(out.members).toEqual(vault.members);
  expect(out.settings).toEqual(vault.settings);
  expect(vault.documents).toHaveLength(4);
});
