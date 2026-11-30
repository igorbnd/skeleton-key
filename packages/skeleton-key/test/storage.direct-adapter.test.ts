import { describe, expect, it } from 'vitest';
import { toRelPath } from '../src/core';
import type { RelPath } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import type { FileVersion } from '../src/storage/types';

const dec = new TextDecoder();
const rp = (p: string): RelPath => {
  const r = toRelPath(p);
  if (!r.ok) throw new Error('bad path');
  return r.value;
};

function setup(seed: Record<string, { bytes: string; lastModified?: number }> = {}) {
  let t = Date.UTC(2026, 0, 1);
  const now = () => (t += 1000);
  const adapter = MemoryAdapter.fromFiles(seed, { dataDir: '_testdata', sha256: subtleSha256, now });
  const text = (path: string): string | undefined => {
    const b = adapter.snapshot().get(path);
    return b ? dec.decode(b) : undefined;
  };
  const backups = () =>
    [...adapter.snapshot().keys()].filter((k) => k.startsWith('_testdata/backups/')).sort();
  return { adapter, text, backups };
}

async function firstVersion(adapter: MemoryAdapter, text = 'v1'): Promise<FileVersion> {
  const r = await adapter.writeVault(text, null);
  if (!r.ok || r.value.kind !== 'in-memory') throw new Error('first save failed');
  return r.value.version;
}

describe('DirectAdapter writeVault decision table', () => {
  it('missing file and expected null creates it without a backup', async () => {
    const { adapter, text, backups } = setup();
    const r = await adapter.writeVault('one', null);
    expect(r.ok && r.value.kind).toBe('in-memory');
    expect(text('_testdata/vault.json')).toBe('one');
    expect(backups()).toEqual([]);
  });

  it('missing file and expected set is a CONFLICT', async () => {
    const { adapter, text } = setup();
    const r = await adapter.writeVault('x', { lastModified: 1, size: 1, sha256: 'ab' });
    expect(r).toEqual({ ok: false, error: 'CONFLICT' });
    expect(text('_testdata/vault.json')).toBeUndefined();
  });

  it('existing file and expected null is a CONFLICT', async () => {
    const { adapter, text } = setup({ '_testdata/vault.json': { bytes: 'disk' } });
    const r = await adapter.writeVault('mine', null);
    expect(r).toEqual({ ok: false, error: 'CONFLICT' });
    expect(text('_testdata/vault.json')).toBe('disk');
  });

  it('matching version saves, backs up the previous bytes and returns the new version', async () => {
    const { adapter, text, backups } = setup();
    const v1 = await firstVersion(adapter, 'one');
    const r = await adapter.writeVault('two', v1);
    expect(r.ok).toBe(true);
    if (!r.ok || r.value.kind !== 'in-memory') throw new Error('unexpected');
    expect(r.value.version.size).toBe(3);
    expect(r.value.version.sha256).toBe(await subtleSha256(new TextEncoder().encode('two')));
    expect(text('_testdata/vault.json')).toBe('two');
    const b = backups();
    expect(b).toHaveLength(1);
    expect(text(b[0] as string)).toBe('one');
  });

  it('touch-only change still saves', async () => {
    const { adapter, text } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateTouch();
    const r = await adapter.writeVault('two', v1);
    expect(r.ok).toBe(true);
    expect(text('_testdata/vault.json')).toBe('two');
  });

  it('external edit with the same size and same lastModified is a CONFLICT', async () => {
    const { adapter, text } = setup({ '_testdata/vault.json': { bytes: 'aaa', lastModified: 5000 } });
    const read = await adapter.readVault();
    if (!read.ok || !read.value) throw new Error('read failed');
    // Rewrite bytes of equal length, then restore the original lastModified.
    adapter.simulateExternalEdit('bbb');
    const fresh = await adapter.readVault();
    if (!fresh.ok || !fresh.value) throw new Error('read failed');
    const forged: FileVersion = { ...read.value.version, lastModified: fresh.value.version.lastModified };
    const r = await adapter.writeVault('mine', forged);
    expect(r).toEqual({ ok: false, error: 'CONFLICT' });
    expect(text('_testdata/vault.json')).toBe('bbb');
  });

  it('external edit with different content is a CONFLICT', async () => {
    const { adapter, text } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateExternalEdit('other');
    expect(await adapter.writeVault('mine', v1)).toEqual({ ok: false, error: 'CONFLICT' });
    expect(text('_testdata/vault.json')).toBe('other');
  });
});

describe('DirectAdapter failure safety', () => {
  it('failed backup leaves vault.json untouched and returns BACKUP_FAILED', async () => {
    const { adapter, text } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateFailure('backup', 'WRITE_FAILED');
    expect(await adapter.writeVault('two', v1)).toEqual({ ok: false, error: 'BACKUP_FAILED' });
    expect(text('_testdata/vault.json')).toBe('one');
  });

  it('permission error during backup passes through', async () => {
    const { adapter } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateFailure('backup', 'PERMISSION_DENIED');
    expect(await adapter.writeVault('two', v1)).toEqual({ ok: false, error: 'PERMISSION_DENIED' });
  });

  it('failed write keeps the old content and a retry with the same version succeeds', async () => {
    const { adapter, text } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateFailure('write', 'WRITE_FAILED');
    expect(await adapter.writeVault('two', v1)).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect(text('_testdata/vault.json')).toBe('one');
    expect((await adapter.writeVault('two', v1)).ok).toBe(true);
    expect(text('_testdata/vault.json')).toBe('two');
  });

  it('QUOTA_EXCEEDED passes through and other write errors become WRITE_FAILED', async () => {
    const { adapter } = setup();
    const v1 = await firstVersion(adapter, 'one');
    adapter.simulateFailure('write', 'QUOTA_EXCEEDED');
    expect(await adapter.writeVault('two', v1)).toEqual({ ok: false, error: 'QUOTA_EXCEEDED' });
    adapter.simulateFailure('write', 'NOT_FOUND');
    expect(await adapter.writeVault('two', v1)).toEqual({ ok: false, error: 'WRITE_FAILED' });
  });
});

describe('DirectAdapter backups', () => {
  it('rotates to the 10 newest backups, holding the previous contents', async () => {
    const { adapter, text, backups } = setup();
    let v = await firstVersion(adapter, 'c0');
    for (let i = 1; i <= 13; i++) {
      const r = await adapter.writeVault(`c${i}`, v);
      if (!r.ok || r.value.kind !== 'in-memory') throw new Error('save failed');
      v = r.value.version;
    }
    const b = backups();
    expect(b).toHaveLength(10);
    // 13 backups were made (c0..c12); the 10 newest are c3..c12 and names sort chronologically.
    expect(b.map((k) => text(k))).toEqual(Array.from({ length: 10 }, (_, i) => `c${i + 3}`));
  });

  it('readVault returns ok(null) when vault.json is missing', async () => {
    const { adapter } = setup();
    expect(await adapter.readVault()).toEqual({ ok: true, value: null });
  });

  it('readVault version hashes the bytes it returns', async () => {
    const { adapter } = setup({ '_testdata/vault.json': { bytes: 'héllo' } });
    const r = await adapter.readVault();
    if (!r.ok || !r.value) throw new Error('read failed');
    const bytes = new TextEncoder().encode('héllo');
    expect(r.value.text).toBe('héllo');
    expect(r.value.version.size).toBe(bytes.length);
    expect(r.value.version.sha256).toBe(await subtleSha256(bytes));
  });
});

describe('DirectAdapter writeConflictCopy', () => {
  it('never overwrites: repeated copies in the same instant get distinct names', async () => {
    const adapter = MemoryAdapter.fromFiles({}, { dataDir: '_testdata', sha256: subtleSha256, now: () => 42_000 });
    const a = await adapter.writeConflictCopy('first');
    const b = await adapter.writeConflictCopy('second');
    if (!a.ok || !b.ok) throw new Error('copy failed');
    expect(a.value).not.toBe(b.value);
    expect(a.value.startsWith('_testdata/conflicts/vault-')).toBe(true);
    const snap = adapter.snapshot();
    expect(dec.decode(snap.get(a.value))).toBe('first');
    expect(dec.decode(snap.get(b.value))).toBe('second');
  });
});

describe('DirectAdapter addFile and createFolders', () => {
  it('addFile on an existing path returns ALREADY_EXISTS and keeps the bytes', async () => {
    const { adapter, text } = setup({ 'docs/a.txt': { bytes: 'orig' } });
    const r = await adapter.addFile(rp('docs/a.txt'), new Blob(['new']));
    expect(r).toEqual({ ok: false, error: 'ALREADY_EXISTS' });
    expect(text('docs/a.txt')).toBe('orig');
  });

  it('addFile creates the parent folder and returns the entry', async () => {
    const { adapter, text } = setup();
    const r = await adapter.addFile(rp('new/b.txt'), new Blob(['hello'], { type: 'text/plain' }));
    if (!r.ok) throw new Error('add failed');
    expect(r.value).toMatchObject({ path: 'new/b.txt', name: 'b.txt', size: 5, type: 'text/plain' });
    expect(text('new/b.txt')).toBe('hello');
  });

  it('addFile inside the data folder is UNSUPPORTED, in any letter case', async () => {
    const { adapter, text } = setup();
    for (const p of ['_testdata/x.txt', '_TestData/y.txt', '_testdata']) {
      expect(await adapter.addFile(rp(p), new Blob(['x']))).toEqual({ ok: false, error: 'UNSUPPORTED' });
    }
    expect(text('_testdata/x.txt')).toBeUndefined();
  });

  it('a failed addFile write leaves no file behind', async () => {
    const { adapter, text } = setup();
    adapter.simulateFailure('addFile', 'QUOTA_EXCEEDED');
    expect(await adapter.addFile(rp('d/c.txt'), new Blob(['x']))).toEqual({ ok: false, error: 'QUOTA_EXCEEDED' });
    expect(text('d/c.txt')).toBeUndefined();
  });

  it('createFolders keeps existing content', async () => {
    const { adapter, text } = setup({ '01 A/keep.txt': { bytes: 'keep' } });
    expect((await adapter.createFolders([rp('01 A'), rp('02 B')])).ok).toBe(true);
    expect(text('01 A/keep.txt')).toBe('keep');
  });

  it('without the capability, createFolders and addFile return UNSUPPORTED', async () => {
    const { adapter } = setup();
    const bare = Object.create(adapter, {
      capabilities: {
        value: { write: 'memory', createFolders: false, addFiles: false, backups: true, reconnect: false },
      },
    }) as MemoryAdapter;
    expect(await bare.createFolders([rp('x')])).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(await bare.addFile(rp('x/y.txt'), new Blob(['x']))).toEqual({ ok: false, error: 'UNSUPPORTED' });
  });
});
