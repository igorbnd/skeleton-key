import { describe, expect, it, vi } from 'vitest';
import { toRelPath } from '../src/core';
import type { RelPath } from '../src/core';
import { FileInputAdapter } from '../src/storage/file-input/adapter';
import type { DirectoryInputFile, FileInputDeps } from '../src/storage/file-input/adapter';
import { subtleSha256 } from '../src/storage/hash';
import type { VaultAdapter } from '../src/storage/types';

const rel = (s: string): RelPath => {
  const r = toRelPath(s);
  if (!r.ok) throw new Error('bad path');
  return r.value;
};

function mkFile(relativePath: string, content: string, lastModified = 1000): DirectoryInputFile {
  const name = relativePath.split('/').pop() ?? relativePath;
  const f = new File([content], name, { lastModified });
  Object.defineProperty(f, 'webkitRelativePath', { value: relativePath });
  return f as DirectoryInputFile;
}

function mkDeps(download: FileInputDeps['download'] = () => {}): FileInputDeps {
  return { dataDir: '_testdata', sha256: subtleSha256, now: () => 0, download };
}

function open(files: DirectoryInputFile[], deps = mkDeps()): VaultAdapter {
  const r = FileInputAdapter.fromFileList(files, deps);
  if (!r.ok) throw new Error(String(r.error));
  return r.value;
}

describe('FileInputAdapter', () => {
  it('uses the first segment as displayName and strips it from paths', async () => {
    const a = open([mkFile('Root/a.txt', 'a'), mkFile('Root/sub/b.txt', 'b')]);
    expect(a.displayName).toBe('Root');
    const listed = await a.listFiles();
    expect(listed.ok && listed.value.map((e) => e.path)).toEqual(['a.txt', 'sub/b.txt']);
  });

  it('returns NOT_FOUND for an empty list', () => {
    const r = FileInputAdapter.fromFileList([], mkDeps());
    expect(r).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('reports download capabilities', () => {
    expect(open([mkFile('Root/a.txt', 'a')]).capabilities).toEqual({
      write: 'download',
      createFolders: false,
      addFiles: false,
      backups: false,
      reconnect: false,
    });
  });

  it('readFile returns the file and NOT_FOUND for unknown paths', async () => {
    const a = open([mkFile('Root/a.txt', 'hello')]);
    const ok = await a.readFile(rel('a.txt'));
    expect(ok.ok && (await ok.value.text())).toBe('hello');
    expect(await a.readFile(rel('zzz.txt'))).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('skips the data folder in listings and reads vault.json from it', async () => {
    const a = open([mkFile('Root/a.txt', 'a'), mkFile('Root/_testdata/vault.json', '{"x":1}')]);
    const listed = await a.listFiles();
    expect(listed.ok && listed.value.map((e) => e.path)).toEqual(['a.txt']);
    const v = await a.readVault();
    expect(v.ok && v.value?.text).toBe('{"x":1}');
    expect(v.ok && v.value?.version.size).toBe(7);
  });

  it('readVault returns null when there is no vault file', async () => {
    const a = open([mkFile('Root/a.txt', 'a')]);
    expect(await a.readVault()).toEqual({ ok: true, value: null });
  });

  it('keeps a snapshot that does not follow later changes to the list', async () => {
    const files = [mkFile('Root/a.txt', 'a')];
    const a = open(files);
    files.push(mkFile('Root/b.txt', 'b'));
    const listed = await a.listFiles();
    expect(listed.ok && listed.value.map((e) => e.path)).toEqual(['a.txt']);
  });

  it('writeVault downloads once and leaves readVault unchanged', async () => {
    const download = vi.fn();
    const a = open([mkFile('Root/_testdata/vault.json', 'old')], mkDeps(download));
    const before = await a.readVault();
    const out = await a.writeVault('new', null);
    expect(out).toEqual({ ok: true, value: { kind: 'downloaded' } });
    expect(download).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledWith('vault.json', 'new');
    expect(await a.readVault()).toEqual(before);
  });

  it('maps a throwing download to WRITE_FAILED', async () => {
    const a = open(
      [mkFile('Root/a.txt', 'a')],
      mkDeps(() => {
        throw new Error('boom');
      }),
    );
    expect(await a.writeVault('x', null)).toEqual({ ok: false, error: 'WRITE_FAILED' });
  });

  it('returns UNSUPPORTED for conflict copies, folders and added files', async () => {
    const a = open([mkFile('Root/a.txt', 'a')]);
    expect(await a.writeConflictCopy('x')).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(await a.createFolders([rel('new')])).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(await a.addFile(rel('n.txt'), new Blob(['x']))).toEqual({ ok: false, error: 'UNSUPPORTED' });
  });

  it('returns FOLDER_TOO_LARGE above maxFiles', async () => {
    const a = open([mkFile('Root/a.txt', 'a'), mkFile('Root/b.txt', 'b')]);
    expect(await a.listFiles({ maxFiles: 1 })).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
  });
});
