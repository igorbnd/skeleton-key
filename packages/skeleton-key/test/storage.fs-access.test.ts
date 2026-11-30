import { describe, expect, it, vi } from 'vitest';
import { toRelPath } from '../src/core';
import type { RelPath } from '../src/core';
import { FsAccessAdapter } from '../src/storage/fs-access/adapter';
import type { DirHandleLike, FileHandleLike } from '../src/storage/fs-access/types';
import { subtleSha256 } from '../src/storage/hash';
import type { AdapterDeps } from '../src/storage/types';
import { FakeDirectoryHandle } from './support/fake-directory-handle';

const rel = (s: string): RelPath => {
  const r = toRelPath(s);
  if (!r.ok) throw new Error('bad path');
  return r.value;
};

const deps: AdapterDeps = { dataDir: '_testdata', sha256: subtleSha256, now: () => 1_700_000_000_000 };

const domError = (name: string): Error => Object.assign(new Error(name), { name });

function open(handle: DirHandleLike) {
  return FsAccessAdapter.fromHandle(handle, deps);
}

const text = (b: Uint8Array | undefined): string => new TextDecoder().decode(b);

describe('FsAccessAdapter.pick', () => {
  it('calls the picker with the app id and readwrite mode', async () => {
    const handle = new FakeDirectoryHandle({ name: 'Docs' });
    const picker = vi.fn(async () => handle);
    const r = await FsAccessAdapter.pick('testapp', { ...deps, showDirectoryPicker: picker });
    expect(picker).toHaveBeenCalledWith({ id: 'testapp', mode: 'readwrite' });
    expect(r.ok && r.value.kind).toBe('fs-access');
    expect(r.ok && r.value.displayName).toBe('Docs');
    expect(r.ok && r.value.capabilities).toEqual({
      write: 'direct',
      createFolders: true,
      addFiles: true,
      backups: true,
      reconnect: true,
    });
  });

  it('returns UNSUPPORTED when there is no picker', async () => {
    const r = await FsAccessAdapter.pick('testapp', deps);
    expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
  });

  it('returns ABORTED when the picker is cancelled', async () => {
    const r = await FsAccessAdapter.pick('testapp', {
      ...deps,
      showDirectoryPicker: async () => {
        throw domError('AbortError');
      },
    });
    expect(r).toEqual({ ok: false, error: 'ABORTED' });
  });

  it.each(['SecurityError', 'NotAllowedError'])('returns BLOCKED_FOLDER for %s', async (name) => {
    const r = await FsAccessAdapter.pick('testapp', {
      ...deps,
      showDirectoryPicker: async () => {
        throw domError(name);
      },
    });
    expect(r).toEqual({ ok: false, error: 'BLOCKED_FOLDER' });
  });
});

describe('FsAccessAdapter.fromHandle', () => {
  it('never prompts for permission', async () => {
    const handle = new FakeDirectoryHandle({ permission: 'prompt' });
    const a = open(handle);
    await a.listFiles();
    await a.readVault();
    expect(handle.requestPermissionCallCount).toBe(0);
  });

  it('maps a prompt state to PERMISSION_PROMPT_NEEDED and denied to PERMISSION_DENIED', async () => {
    const handle = new FakeDirectoryHandle({ permission: 'prompt' });
    const a = open(handle);
    expect(await a.listFiles()).toEqual({ ok: false, error: 'PERMISSION_PROMPT_NEEDED' });
    handle.setPermission('denied');
    expect(await a.listFiles()).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
  });

  it('reads and lists after permission is restored', async () => {
    const handle = new FakeDirectoryHandle({ permission: 'prompt' });
    handle.seedFile('a.txt', 'a');
    const a = open(handle);
    handle.setPermission('granted');
    const r = await a.listFiles();
    expect(r.ok && r.value.map((e) => e.path)).toEqual(['a.txt']);
  });
});

describe('FsAccessAdapter errors', () => {
  it('maps NotFoundError to NOT_FOUND on read', async () => {
    const a = open(new FakeDirectoryHandle());
    expect(await a.readFile(rel('missing/none.txt'))).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('maps QuotaExceededError on addFile and leaves no file', async () => {
    const handle = new FakeDirectoryHandle();
    const a = open(handle);
    handle.failNext('write', 'QuotaExceededError');
    const r = await a.addFile(rel('01 Alpha/x.txt'), new Blob(['hello']));
    expect(r).toEqual({ ok: false, error: 'QUOTA_EXCEEDED' });
    expect(handle.peekPaths()).not.toContain('01 Alpha/x.txt');
  });

  it('maps an unknown write error to WRITE_FAILED and leaves no file', async () => {
    const handle = new FakeDirectoryHandle();
    const a = open(handle);
    handle.failNext('write', 'UnknownError');
    const r = await a.addFile(rel('01 Alpha/x.txt'), new Blob(['hello']));
    expect(r).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect(handle.peekPaths()).not.toContain('01 Alpha/x.txt');
  });

  it('failed close on addFile leaves no file', async () => {
    const handle = new FakeDirectoryHandle();
    const a = open(handle);
    handle.failNext('close', 'UnknownError');
    const r = await a.addFile(rel('x.txt'), new Blob(['hello']));
    expect(r.ok).toBe(false);
    expect(handle.peekPaths()).toEqual([]);
  });

  it('addFile is create-only and keeps the existing bytes', async () => {
    const handle = new FakeDirectoryHandle();
    handle.seedFile('x.txt', 'old');
    const a = open(handle);
    const r = await a.addFile(rel('x.txt'), new Blob(['new']));
    expect(r).toEqual({ ok: false, error: 'ALREADY_EXISTS' });
    expect(text(handle.peekFile('x.txt'))).toBe('old');
  });

  it('a failed close() leaves the old vault.json', async () => {
    const handle = new FakeDirectoryHandle();
    const a = open(handle);
    const first = await a.writeVault('{"v":1}', null);
    expect(first.ok).toBe(true);
    const read = await a.readVault();
    if (!read.ok || read.value === null) throw new Error('no vault');
    // The backup copy closes once, then the vault write closes.
    handle.failAt('close', handle.callCount('close') + 1, 'UnknownError');
    const second = await a.writeVault('{"v":2}', read.value.version);
    expect(second.ok).toBe(false);
    expect(text(handle.peekFile('_testdata/vault.json'))).toBe('{"v":1}');
  });
});

describe('FsAccessAdapter scanning', () => {
  it('never reads more than 8 file metadata entries at once', async () => {
    const root = new FakeDirectoryHandle();
    for (let i = 0; i < 30; i++) root.seedFile(`f${i}.txt`, 'x');
    let active = 0;
    let peak = 0;
    const slowFile = (h: FileHandleLike): FileHandleLike => ({
      kind: 'file',
      name: h.name,
      createWritable: () => h.createWritable(),
      getFile: async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 2));
        try {
          return await h.getFile();
        } finally {
          active--;
        }
      },
    });
    const wrapDir = (d: DirHandleLike): DirHandleLike => ({
      kind: 'directory',
      name: d.name,
      getDirectoryHandle: async (n, o) => wrapDir(await d.getDirectoryHandle(n, o)),
      getFileHandle: async (n, o) => slowFile(await d.getFileHandle(n, o)),
      removeEntry: (n, o) => d.removeEntry(n, o),
      queryPermission: (o) => d.queryPermission(o),
      requestPermission: (o) => d.requestPermission(o),
      entries: async function* () {
        for await (const [n, h] of d.entries()) yield [n, h.kind === 'file' ? slowFile(h) : wrapDir(h)];
      },
    });
    const a = open(wrapDir(root));
    const r = await a.listFiles();
    expect(r.ok && r.value.length).toBe(30);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(8);
  });
});
