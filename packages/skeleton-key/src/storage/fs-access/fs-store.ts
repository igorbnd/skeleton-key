// FileStore over a (structural) File System Access directory handle.
import { err, ok, toRelPath } from '../../core';
import type { RelPath, Result } from '../../core';
import { mapDomError } from '../errors';
import type { DomErrorContext, StorageError } from '../errors';
import type { FileStore, StatInfo, StoredFile } from '../file-store';
import { mapLimit } from '../pool';
import { isJunkName } from '../scan';
import type { RawEntry } from '../scan';
import type { DirHandleLike, FileHandleLike } from './types';

const STAT_CONCURRENCY = 8;

const nameOf = (e: unknown): string =>
  typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string'
    ? (e as { name: string }).name
    : '';

const isNotFound = (e: unknown): boolean => nameOf(e) === 'NotFoundError';

export class FsStore implements FileStore {
  constructor(
    private readonly root: DirHandleLike,
    private readonly dataDir: string,
  ) {}

  /** Maps a thrown value using the handle's current permission state. Never reads `message`. */
  private async fail(e: unknown, ctx: DomErrorContext): Promise<StorageError> {
    const permission = await this.root.queryPermission({ mode: 'readwrite' }).catch(() => undefined);
    return mapDomError(e, ctx, permission);
  }

  private async dirAt(
    segments: readonly string[],
    create: boolean,
  ): Promise<DirHandleLike> {
    let dir = this.root;
    for (const s of segments) dir = await dir.getDirectoryHandle(s, { create });
    return dir;
  }

  private async fileAt(path: string): Promise<FileHandleLike> {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    const dir = await this.dirAt(segments, false);
    return dir.getFileHandle(name);
  }

  async walk(cap: number): Promise<Result<RawEntry<unknown>[], StorageError>> {
    const out: RawEntry<unknown>[] = [];
    const distinct = new Set<string>();
    const dataKey = this.dataDir.normalize('NFC').toLowerCase();
    let tooLarge = false;
    const visit = async (dir: DirHandleLike, prefix: readonly string[]): Promise<void> => {
      for await (const [name, h] of dir.entries()) {
        if (tooLarge) return;
        if (h.kind === 'directory') {
          if (name.startsWith('.')) continue;
          if (prefix.length === 0 && name.normalize('NFC').toLowerCase() === dataKey) continue;
          await visit(h, [...prefix, name]);
        } else {
          const segments = [...prefix, name];
          out.push({ segments, ref: h });
          // Early stop only on distinct valid paths, so planScan's own count decides borderline cases.
          const rel = toRelPath(segments.join('/'));
          if (rel.ok && !isJunkName(name)) {
            distinct.add(rel.value);
            if (distinct.size > cap + 1) tooLarge = true;
          }
        }
      }
    };
    try {
      await visit(this.root, []);
    } catch (e) {
      return err(await this.fail(e, 'read'));
    }
    // Returning the walked entries (not an error) lets planScan apply its filters and decide.
    return ok(out);
  }

  async stat(refs: readonly unknown[]): Promise<Result<Map<unknown, StatInfo>, StorageError>> {
    try {
      const files = await mapLimit(refs, STAT_CONCURRENCY, async (ref) => {
        const handle = ref as FileHandleLike;
        const f = await handle.getFile();
        const info: StatInfo = {
          size: f.size,
          lastModified: f.lastModified,
          type: f.type,
          rawName: handle.name,
        };
        return [ref, info] as const;
      });
      return ok(new Map(files));
    } catch (e) {
      return err(await this.fail(e, 'read'));
    }
  }

  async read(path: RelPath): Promise<Result<StoredFile, StorageError>> {
    try {
      const file = await (await this.fileAt(path)).getFile();
      const bytes = new Uint8Array(await file.arrayBuffer());
      return ok({ bytes, lastModified: file.lastModified, type: file.type });
    } catch (e) {
      return err(await this.fail(e, 'read'));
    }
  }

  async blob(refOrPath: unknown): Promise<Result<Blob, StorageError>> {
    try {
      const handle =
        typeof refOrPath === 'string' ? await this.fileAt(refOrPath) : (refOrPath as FileHandleLike);
      return ok(await handle.getFile());
    } catch (e) {
      return err(await this.fail(e, 'read'));
    }
  }

  async writeAtomic(
    path: RelPath,
    data: Blob | Uint8Array,
    mode: 'replace' | 'create-only',
  ): Promise<Result<{ lastModified: number }, StorageError>> {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    let parent: DirHandleLike;
    try {
      parent = await this.dirAt(segments, true);
    } catch (e) {
      return err(await this.fail(e, 'write'));
    }

    // Does anything exist at the target? A folder there blocks both modes.
    let existed = false;
    try {
      await parent.getFileHandle(name);
      existed = true;
    } catch (e) {
      if (!isNotFound(e)) {
        const isDir = await parent.getDirectoryHandle(name).then(
          () => true,
          () => false,
        );
        if (isDir) return err(mode === 'create-only' ? 'ALREADY_EXISTS' : 'WRITE_FAILED');
        return err(await this.fail(e, 'write'));
      }
    }
    if (existed && mode === 'create-only') return err('ALREADY_EXISTS');

    let createdHere = false;
    try {
      const handle = await parent.getFileHandle(name, { create: true });
      createdHere = !existed;
      const writable = await handle.createWritable();
      try {
        await writable.write(data);
        await writable.close();
      } catch (e) {
        await writable.abort?.().catch(() => undefined);
        throw e;
      }
      const f = await handle.getFile();
      return ok({ lastModified: f.lastModified });
    } catch (e) {
      // Only an entry this call created is removed; an existing file keeps its old content.
      if (createdHere) await parent.removeEntry(name).catch(() => undefined);
      return err(await this.fail(e, 'write'));
    }
  }

  async mkdirs(paths: readonly RelPath[]): Promise<Result<void, StorageError>> {
    for (const p of paths) {
      const segments = p.split('/');
      let dir = this.root;
      for (const s of segments) {
        try {
          dir = await dir.getDirectoryHandle(s, { create: true });
        } catch (e) {
          const isFile = await dir.getFileHandle(s).then(
            () => true,
            () => false,
          );
          return err(isFile ? 'ALREADY_EXISTS' : await this.fail(e, 'write'));
        }
      }
    }
    return ok(undefined);
  }

  async list(dir: RelPath): Promise<Result<string[], StorageError>> {
    try {
      const handle = await this.dirAt(dir === '' ? [] : dir.split('/'), false);
      const names: string[] = [];
      for await (const [name, h] of handle.entries()) {
        if (h.kind === 'file') names.push(name);
      }
      return ok(names);
    } catch (e) {
      if (isNotFound(e)) return ok([]);
      return err(await this.fail(e, 'read'));
    }
  }

  async remove(path: RelPath): Promise<Result<void, StorageError>> {
    const segments = path.split('/');
    const name = segments.pop() ?? '';
    try {
      const dir = await this.dirAt(segments, false);
      await dir.removeEntry(name);
      return ok(undefined);
    } catch (e) {
      return err(await this.fail(e, 'write'));
    }
  }
}
