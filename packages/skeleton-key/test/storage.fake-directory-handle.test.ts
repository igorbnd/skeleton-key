import { describe, expect, it } from 'vitest';
import { FakeDirectoryHandle } from './support/fake-directory-handle.js';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array | undefined): string | undefined => (b ? new TextDecoder().decode(b) : undefined);

async function readText(dir: FakeDirectoryHandle, name: string): Promise<string> {
  const fh = await dir.getFileHandle(name);
  return (await fh.getFile()).text();
}

async function rejectsWith(p: Promise<unknown>, name: string): Promise<void> {
  await expect(p).rejects.toMatchObject({ name });
}

describe('FakeDirectoryHandle: create semantics and nesting', () => {
  it('getFileHandle without create rejects NotFoundError, with create makes an empty file', async () => {
    const root = new FakeDirectoryHandle();
    await rejectsWith(root.getFileHandle('a.txt'), 'NotFoundError');
    const fh = await root.getFileHandle('a.txt', { create: true });
    expect((await fh.getFile()).size).toBe(0);
    expect(root.peekPaths()).toEqual(['a.txt']);
  });

  it('getDirectoryHandle without create rejects, with create makes nested folders', async () => {
    const root = new FakeDirectoryHandle();
    await rejectsWith(root.getDirectoryHandle('x'), 'NotFoundError');
    const x = await root.getDirectoryHandle('x', { create: true });
    const y = await x.getDirectoryHandle('y', { create: true });
    const fh = await y.getFileHandle('f.txt', { create: true });
    const w = await fh.createWritable();
    await w.write(enc('deep'));
    await w.close();
    expect(root.peekPaths()).toEqual(['x/y/f.txt']);
    expect(dec(root.peekFile('x/y/f.txt'))).toBe('deep');
  });

  it('rejects a kind mismatch', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('d/f.txt', 'x');
    await expect(root.getFileHandle('d')).rejects.toBeDefined();
    await expect(root.getDirectoryHandle('d/f.txt')).rejects.toBeDefined();
    const d = await root.getDirectoryHandle('d');
    await expect(d.getDirectoryHandle('f.txt')).rejects.toBeDefined();
  });

  it('entries lists children and removeEntry honours recursive', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('a.txt', '1');
    root.seedFile('sub/b.txt', '2');
    const names: string[] = [];
    for await (const [n] of root.entries()) names.push(n);
    expect(names.sort()).toEqual(['a.txt', 'sub']);
    await expect(root.removeEntry('sub')).rejects.toBeDefined();
    await root.removeEntry('sub', { recursive: true });
    await root.removeEntry('a.txt');
    await rejectsWith(root.removeEntry('a.txt'), 'NotFoundError');
    expect(root.peekPaths()).toEqual([]);
  });

  it('seedFile and peek helpers do not touch counters or permission', () => {
    const root = new FakeDirectoryHandle({ permission: 'prompt' });
    root.seedFile('a/b.txt', 'hi');
    expect(dec(root.peekFile('a/b.txt'))).toBe('hi');
    expect(root.peekFile('missing')).toBeUndefined();
    expect(root.callCount('getFileHandle')).toBe(0);
    expect(root.permissionState).toBe('prompt');
  });
});

describe('FakeDirectoryHandle: swap-then-commit writes', () => {
  it('keeps the original content until close', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('v.json', 'old');
    const fh = await root.getFileHandle('v.json');
    const w = await fh.createWritable();
    await w.write(enc('new'));
    expect(dec(root.peekFile('v.json'))).toBe('old');
    await w.close();
    expect(dec(root.peekFile('v.json'))).toBe('new');
  });

  it('concatenates multiple writes and accepts Blobs', async () => {
    const root = new FakeDirectoryHandle();
    const fh = await root.getFileHandle('f', { create: true });
    const w = await fh.createWritable();
    await w.write(enc('ab'));
    await w.write(new Blob(['cd']));
    await w.close();
    expect(await readText(root, 'f')).toBe('abcd');
  });

  it('abort discards pending data', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'keep');
    const w = await (await root.getFileHandle('f')).createWritable();
    await w.write(enc('lost'));
    await w.abort?.();
    expect(dec(root.peekFile('f'))).toBe('keep');
  });

  it('close advances lastModified', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'a', 100);
    const w = await (await root.getFileHandle('f')).createWritable();
    await w.write(enc('b'));
    await w.close();
    const file = await (await root.getFileHandle('f')).getFile();
    expect(file.lastModified).toBeGreaterThan(100);
  });

  it('a writable is unusable after close', async () => {
    const root = new FakeDirectoryHandle();
    const w = await (await root.getFileHandle('f', { create: true })).createWritable();
    await w.close();
    await expect(w.write(enc('x'))).rejects.toBeDefined();
  });
});

describe('FakeDirectoryHandle: injected failures', () => {
  it('failure at write discards the swap and leaves the original intact', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'orig');
    root.failNext('write', 'QuotaExceededError');
    const w = await (await root.getFileHandle('f')).createWritable();
    await rejectsWith(w.write(enc('x')), 'QuotaExceededError');
    await expect(w.close()).rejects.toBeDefined();
    expect(dec(root.peekFile('f'))).toBe('orig');
  });

  it('failure at close leaves the original intact', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'orig');
    root.failNext('close', 'UnknownError');
    const w = await (await root.getFileHandle('f')).createWritable();
    await w.write(enc('x'));
    await rejectsWith(w.close(), 'UnknownError');
    expect(dec(root.peekFile('f'))).toBe('orig');
  });

  it('failure at rename leaves the original intact', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'orig');
    root.failNext('rename', 'NotAllowedError');
    const w = await (await root.getFileHandle('f')).createWritable();
    await w.write(enc('x'));
    await rejectsWith(w.close(), 'NotAllowedError');
    expect(dec(root.peekFile('f'))).toBe('orig');
  });

  it('failAt targets the n-th call of an operation only', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('f', 'z');
    root.failAt('getFile', 2, 'NotFoundError');
    const fh = await root.getFileHandle('f');
    await fh.getFile();
    await fh.getFile();
    await rejectsWith(fh.getFile(), 'NotFoundError');
    await expect(fh.getFile()).resolves.toBeDefined();
    expect(root.callCount('getFile')).toBe(4);
  });

  it('failures on getFileHandle and entries, shared across child handles', async () => {
    const root = new FakeDirectoryHandle();
    root.seedFile('d/f', 'z');
    const d = await root.getDirectoryHandle('d');
    root.failNext('getFileHandle', 'UnknownError');
    await rejectsWith(d.getFileHandle('f'), 'UnknownError');
    root.failNext('entries', 'NotAllowedError');
    await rejectsWith(
      (async () => {
        for await (const e of d.entries()) void e;
      })(),
      'NotAllowedError',
    );
  });

  it('clearFailures removes planned failures', async () => {
    const root = new FakeDirectoryHandle();
    root.failNext('getFileHandle', 'UnknownError');
    root.clearFailures();
    await expect(root.getFileHandle('f', { create: true })).resolves.toBeDefined();
  });
});

describe('FakeDirectoryHandle: permissions', () => {
  it('prompt leaves only through requestPermission, which counts calls', async () => {
    const root = new FakeDirectoryHandle({ permission: 'prompt' });
    expect(await root.queryPermission()).toBe('prompt');
    expect(await root.queryPermission()).toBe('prompt');
    expect(root.requestPermissionCallCount).toBe(0);
    expect(await root.requestPermission()).toBe('granted');
    expect(root.requestPermissionCallCount).toBe(1);
    expect(await root.queryPermission()).toBe('granted');
  });

  it('requestResult denied turns prompt into denied', async () => {
    const root = new FakeDirectoryHandle({ permission: 'prompt', requestResult: 'denied' });
    expect(await root.requestPermission()).toBe('denied');
    expect(root.permissionState).toBe('denied');
  });

  it('requestPermission does not change a denied state but is still counted', async () => {
    const root = new FakeDirectoryHandle({ permission: 'denied' });
    expect(await root.requestPermission()).toBe('denied');
    expect(root.requestPermissionCallCount).toBe(1);
  });

  it('operations reject NotAllowedError unless granted', async () => {
    const root = new FakeDirectoryHandle({ permission: 'prompt' });
    await rejectsWith(root.getFileHandle('f', { create: true }), 'NotAllowedError');
    await rejectsWith(root.getDirectoryHandle('d', { create: true }), 'NotAllowedError');
    await root.requestPermission();
    await expect(root.getFileHandle('f', { create: true })).resolves.toBeDefined();
  });

  it('setPermission revokes access and the state is shared with child handles', async () => {
    const root = new FakeDirectoryHandle();
    const child = await root.getDirectoryHandle('d', { create: true });
    root.setPermission('prompt');
    expect(await child.queryPermission()).toBe('prompt');
    await rejectsWith(child.getFileHandle('f', { create: true }), 'NotAllowedError');
    await child.requestPermission();
    expect(root.requestPermissionCallCount).toBe(1);
    expect(root.permissionState).toBe('granted');
  });

  it('createWritable rejects when permission was revoked after the handle was obtained', async () => {
    const root = new FakeDirectoryHandle();
    const fh = await root.getFileHandle('f', { create: true });
    root.setPermission('denied');
    await rejectsWith(fh.createWritable(), 'NotAllowedError');
  });
});
