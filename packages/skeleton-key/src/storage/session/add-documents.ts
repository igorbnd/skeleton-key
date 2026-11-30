import { err, ok, sanitizeFileName, toRelPath, uniqueName } from '../../core';
import type { AppConfig, DocFile, Document, RelPath, Result } from '../../core';
import type { SessionError, StorageError } from '../errors';
import type { FileEntry, VaultAdapter } from '../types';

/** A dropped file. Only `name` and the bytes are read. */
export interface FileLike extends Blob {
  readonly name: string;
}

export interface AddOptions {
  memberIds: string[];
  category: string;
  title: string;
  mode: 'one-document' | 'separate';
}

/** Outcome of the file-writing phase. `error` is set when it stopped early. */
export interface WriteOutcomeOfAdd {
  documents: Document[];
  error: SessionError | null;
}

const MAX_RETRIES = 3;

const stemOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
};

const toDocFile = (e: FileEntry): DocFile => ({
  path: e.path,
  fingerprint: { name: e.name, size: e.size, lastModified: e.lastModified },
  status: 'linked',
});

function resolveFolder(config: AppConfig, category: string): RelPath | null {
  const entry = config.categories.find((c) => c.id === category);
  if (entry === undefined) return null;
  const raw = entry.uploadFolder ?? entry.folderAliases[0];
  if (raw === undefined || raw === '') return null;
  const rel = toRelPath(raw);
  return rel.ok && rel.value !== '' ? rel.value : null;
}

/**
 * Copies the files into the category folder (create-only) and builds the document records.
 * Never modifies the source files. A mid-way error keeps the documents for files already written.
 */
export async function writeAddedFiles(
  adapter: VaultAdapter,
  config: AppConfig,
  nextId: () => string,
  files: readonly FileLike[],
  opts: AddOptions,
): Promise<Result<WriteOutcomeOfAdd, SessionError>> {
  if (!adapter.capabilities.addFiles) return err('UNSUPPORTED');
  if (files.length === 0) return err('NO_FILES');
  const folder = resolveFolder(config, opts.category);
  if (folder === null) return err('NO_CATEGORY');

  const listed = await adapter.listFiles();
  if (!listed.ok) return err(listed.error);
  const prefix = `${folder}/`;
  const used: string[] = [];
  for (const f of listed.value) {
    if (f.path.startsWith(prefix) && !f.path.slice(prefix.length).includes('/')) used.push(f.name);
  }

  if (adapter.capabilities.createFolders) {
    const made = await adapter.createFolders([folder]);
    if (!made.ok) return err(made.error);
  }

  const written: FileEntry[] = [];
  let error: StorageError | null = null;
  for (const file of files) {
    const base = sanitizeFileName(file.name);
    let added: Result<FileEntry, StorageError> | null = null;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const name = uniqueName(base, used);
      const path = toRelPath(`${folder}/${name}`);
      if (!path.ok) {
        added = err('WRITE_FAILED');
        break;
      }
      added = await adapter.addFile(path.value, file);
      if (added.ok) {
        used.push(added.value.name);
        break;
      }
      if (added.error !== 'ALREADY_EXISTS') break;
      used.push(name);
    }
    if (added === null || !added.ok) {
      error = added === null ? 'WRITE_FAILED' : added.error;
      break;
    }
    written.push(added.value);
  }

  const mk = (list: FileEntry[], title: string): Document => ({
    id: nextId(),
    files: list.map(toDocFile),
    reviewed: true,
    title,
    category: opts.category,
    memberIds: [...opts.memberIds],
    tags: [],
    notes: '',
    fields: {},
  });
  let documents: Document[] = [];
  if (written.length > 0) {
    if (opts.mode === 'one-document') documents = [mk(written, opts.title)];
    else {
      documents = written.map((e) => mk([e], files.length === 1 ? opts.title : stemOf(e.name)));
    }
  }
  return ok({ documents, error });
}
