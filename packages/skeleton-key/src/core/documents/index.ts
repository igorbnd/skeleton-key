import { err, ok } from '../result';
import type { CoreError, Result } from '../result';
import type { Document, DocumentStatus, RelPath, Vault } from '../schema';

export type DocumentErrorCode =
  | 'DOCUMENT_NOT_FOUND'
  | 'INVALID_MERGE'
  | 'FILE_NOT_FOUND'
  | 'CANNOT_SPLIT_SINGLE_FILE';
export type DocumentError = CoreError<DocumentErrorCode>;

const titleFromName = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

/**
 * Move the files of `sourceIds` into `targetId`. The target keeps its id and metadata;
 * tags are unioned, non-empty notes are appended, and date references are re-pointed.
 */
export function mergeDocuments(
  vault: Vault,
  targetId: string,
  sourceIds: readonly string[],
): Result<Vault, DocumentError> {
  if (sourceIds.length === 0 || sourceIds.includes(targetId)) return err({ code: 'INVALID_MERGE' });
  const target = vault.documents.find((d) => d.id === targetId);
  const sources: Document[] = [];
  for (const id of sourceIds) {
    const d = vault.documents.find((x) => x.id === id);
    if (d) sources.push(d);
  }
  if (!target || sources.length !== sourceIds.length) return err({ code: 'DOCUMENT_NOT_FOUND' });

  const next = structuredClone(vault);
  const merged = structuredClone(target);
  const tags = new Set(merged.tags);
  const notes: string[] = merged.notes.trim() === '' ? [] : [merged.notes];
  let appended = false;
  for (const source of sources) {
    merged.files.push(...structuredClone(source.files));
    for (const tag of source.tags) tags.add(tag);
    if (source.notes.trim() !== '') {
      notes.push(source.notes);
      appended = true;
    }
  }
  merged.tags = [...tags];
  if (appended) merged.notes = notes.join('\n\n');

  const removed = new Set(sourceIds);
  next.documents = next.documents
    .filter((d) => d.id === targetId || !removed.has(d.id))
    .map((d) => (d.id === targetId ? merged : d));
  for (const entry of next.dates) {
    entry.documentIds = [...new Set(entry.documentIds.map((id) => (removed.has(id) ? targetId : id)))];
  }
  return ok(next);
}

/** Move one file out of a multi-file document into a new unreviewed document. */
export function splitFile(
  vault: Vault,
  documentId: string,
  path: RelPath,
  newId: string,
): Result<Vault, DocumentError> {
  const doc = vault.documents.find((d) => d.id === documentId);
  if (!doc) return err({ code: 'DOCUMENT_NOT_FOUND' });
  const index = doc.files.findIndex((f) => f.path === path);
  if (index < 0) return err({ code: 'FILE_NOT_FOUND' });
  if (doc.files.length === 1) return err({ code: 'CANNOT_SPLIT_SINGLE_FILE' });

  const next = structuredClone(vault);
  const source = next.documents.find((d) => d.id === documentId);
  const file = source?.files.splice(index, 1)[0];
  if (!source || !file) return err({ code: 'FILE_NOT_FOUND' });
  next.documents.push({
    id: newId,
    files: [file],
    reviewed: false,
    title: titleFromName(file.fingerprint.name),
    category: source.category,
    memberIds: [...source.memberIds],
    tags: [],
    notes: '',
    fields: {},
  });
  return ok(next);
}

/** missing, then partly-missing, then unreviewed, otherwise ok. */
export function documentStatus(doc: Document): DocumentStatus {
  if (doc.files.every((f) => f.status === 'missing')) return 'missing';
  if (doc.files.some((f) => f.status === 'missing')) return 'partly-missing';
  return doc.reviewed ? 'ok' : 'unreviewed';
}
