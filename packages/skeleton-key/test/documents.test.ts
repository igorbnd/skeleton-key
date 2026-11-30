import { describe, expect, it } from 'vitest';
import { mergeDocuments, splitFile } from '../src/core/documents';
import type { Document, RelPath, Vault } from '../src/core/schema';

const doc = (id: string, ...paths: string[]): Document => ({
  id,
  files: paths.map((p) => ({
    path: p as RelPath,
    fingerprint: { name: p.split('/').pop()!, size: 1, lastModified: 1 },
    status: 'linked' as const,
  })),
  reviewed: true,
  title: id,
  category: 'c',
  memberIds: [],
  tags: [],
  notes: '',
  fields: {},
});
const vault = (...documents: Document[]): Vault => ({
  schemaVersion: 1,
  app: 'a',
  vault: { id: 'v', name: 'n', createdAt: '2026-01-01T00:00:00Z' },
  members: [],
  documents,
  dates: [],
  settings: {},
});
const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? 'ok' : r.error?.code);

describe('mergeDocuments', () => {
  const v = vault(doc('a', 'x/1'), doc('b', 'x/2'));
  it('DOCUMENT_NOT_FOUND for a missing target or source', () => {
    expect(code(mergeDocuments(v, 'zz', ['a']))).toBe('DOCUMENT_NOT_FOUND');
    expect(code(mergeDocuments(v, 'a', ['zz']))).toBe('DOCUMENT_NOT_FOUND');
  });
  it('INVALID_MERGE for an empty or self-referencing source list', () => {
    expect(code(mergeDocuments(v, 'a', []))).toBe('INVALID_MERGE');
    expect(code(mergeDocuments(v, 'a', ['a']))).toBe('INVALID_MERGE');
    expect(code(mergeDocuments(v, 'a', ['b', 'a']))).toBe('INVALID_MERGE');
  });
  it('merges two files into one document in order', () => {
    const r = mergeDocuments(v, 'a', ['b']);
    expect(r.ok && r.value.documents.map((d) => [d.id, d.files.map((f) => f.path)])).toEqual([['a', ['x/1', 'x/2']]]);
  });
});

describe('splitFile', () => {
  const v = vault(doc('a', 'x/1.pdf', 'x/2.pdf'), doc('s', 'x/solo.pdf'));
  it('DOCUMENT_NOT_FOUND', () => expect(code(splitFile(v, 'zz', 'x/1.pdf' as RelPath, 'n'))).toBe('DOCUMENT_NOT_FOUND'));
  it('FILE_NOT_FOUND', () => expect(code(splitFile(v, 'a', 'x/nope' as RelPath, 'n'))).toBe('FILE_NOT_FOUND'));
  it('CANNOT_SPLIT_SINGLE_FILE', () =>
    expect(code(splitFile(v, 's', 'x/solo.pdf' as RelPath, 'n'))).toBe('CANNOT_SPLIT_SINGLE_FILE'));
  it('titles the new document from the file name without extension', () => {
    const r = splitFile(v, 'a', 'x/2.pdf' as RelPath, 'n');
    expect(r.ok && r.value.documents.at(-1)).toMatchObject({ id: 'n', title: '2', reviewed: false });
  });
});
