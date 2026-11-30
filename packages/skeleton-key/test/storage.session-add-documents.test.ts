import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { VaultAdapter } from '../src/storage/types';
import { fixtureConfig } from './fixtures/config';

const dec = new TextDecoder();

function file(name: string, content: string): File {
  return new File([content], name, { type: 'text/plain' });
}

async function setup(seed: Record<string, string> = {}, readOnly = false) {
  let t = Date.UTC(2026, 0, 1);
  let n = 0;
  const now = () => (t += 1000);
  const memory = MemoryAdapter.fromFiles(Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, { bytes: v }])), { dataDir: fixtureConfig.dataDir, sha256: subtleSha256, now });
  const adapter: VaultAdapter = readOnly
    ? Object.create(memory, {
        capabilities: { value: { ...memory.capabilities, addFiles: false } },
      })
    : memory;
  const r = await openSession(adapter, fixtureConfig, {
    today: '2026-01-01' as IsoDate,
    now,
    nextId: () => `id${++n}`,
  });
  if (!r.ok) throw new Error('open failed');
  const session = r.value;
  const keys = () => [...memory.snapshot().keys()].filter((k) => !k.startsWith(`${fixtureConfig.dataDir}/`));
  const text = (k: string) => dec.decode(memory.snapshot().get(k));
  return { memory, session, keys, text };
}

const opts = { memberIds: [] as string[], category: 'identity', title: 'Doc', mode: 'one-document' as const };

describe('VaultSession.addDocuments', () => {
  it('checks UNSUPPORTED, then NO_FILES, then NO_CATEGORY, writing nothing', async () => {
    const ro = await setup({}, true);
    expect(await ro.session.addDocuments([], { ...opts, category: 'nope' })).toEqual({
      ok: false,
      error: 'UNSUPPORTED',
    });
    expect(ro.keys()).toEqual([]);

    const { session, keys } = await setup();
    expect(await session.addDocuments([], { ...opts, category: 'nope' })).toEqual({ ok: false, error: 'NO_FILES' });
    expect(await session.addDocuments([file('a.txt', 'x')], { ...opts, category: 'nope' })).toEqual({
      ok: false,
      error: 'NO_CATEGORY',
    });
    expect(keys()).toEqual([]);
  });

  it('creates the missing folder and uses uploadFolder over the first alias', async () => {
    const { session, keys, text } = await setup();
    const r = await session.addDocuments([file('a.txt', 'one')], { ...opts, category: 'records' });
    expect(r.ok).toBe(true);
    expect(keys()).toEqual(['02 Records/a.txt']);
    expect(text('02 Records/a.txt')).toBe('one');
  });

  it('gives a suffix to a repeated name in one drop and to an existing file', async () => {
    const { session, keys, text } = await setup({ '01 Identity/a.txt': 'old' });
    const r = await session.addDocuments([file('a.txt', 'n1'), file('A.txt', 'n2')], opts);
    expect(r.ok).toBe(true);
    expect(keys().sort()).toEqual(['01 Identity/A (3).txt', '01 Identity/a (2).txt', '01 Identity/a.txt']);
    expect(text('01 Identity/a.txt')).toBe('old');
  });

  it('retries on ALREADY_EXISTS up to 3 times, then gives up with that code', async () => {
    const ok3 = await setup();
    for (let i = 0; i < 3; i++) ok3.memory.simulateFailure('addFile', 'ALREADY_EXISTS');
    const r = await ok3.session.addDocuments([file('a.txt', 'x')], opts);
    expect(r.ok).toBe(true);
    expect(ok3.keys().length).toBe(1);

    const bad = await setup();
    for (let i = 0; i < 4; i++) bad.memory.simulateFailure('addFile', 'ALREADY_EXISTS');
    const r2 = await bad.session.addDocuments([file('a.txt', 'x')], opts);
    expect(r2).toEqual({ ok: false, error: 'ALREADY_EXISTS' });
    expect(bad.keys()).toEqual([]);
    expect(bad.session.vault.documents).toEqual([]);
  });

  it('keeps the first file linked when the second addFile fails', async () => {
    const { session, memory, keys } = await setup();
    // Fail only the second write.
    const real = memory.addFile.bind(memory);
    let calls = 0;
    memory.addFile = async (p, d) => {
      calls++;
      if (calls === 2) return { ok: false, error: 'WRITE_FAILED' };
      return real(p, d);
    };
    const r = await session.addDocuments([file('a.txt', '1'), file('b.txt', '2')], { ...opts, mode: 'separate' });
    expect(r).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect(keys()).toEqual(['01 Identity/a.txt']);
    expect(session.vault.documents.length).toBe(1);
    expect(session.vault.documents[0]?.files[0]?.path).toBe('01 Identity/a.txt');
  });

  it('one-document mode makes one linked, reviewed document with ordered files', async () => {
    const { session } = await setup();
    const r = await session.addDocuments([file('p1.txt', 'aa'), file('p2.txt', 'bbb')], {
      ...opts,
      memberIds: [],
      title: 'Pages',
    });
    expect(r.ok && r.value.documentIds).toEqual(['id2']);
    const doc = session.vault.documents[0];
    expect(doc?.title).toBe('Pages');
    expect(doc?.reviewed).toBe(true);
    expect(doc?.files.map((f) => f.path)).toEqual(['01 Identity/p1.txt', '01 Identity/p2.txt']);
    expect(doc?.files.every((f) => f.status === 'linked')).toBe(true);
    expect(doc?.files.map((f) => f.fingerprint.size)).toEqual([2, 3]);
  });

  it('separate mode makes one document per file with ctx.nextId ids (id1 went to the empty vault)', async () => {
    const { session } = await setup();
    const r = await session.addDocuments([file('a.txt', '1'), file('b.txt', '2')], { ...opts, mode: 'separate' });
    expect(r.ok && r.value.documentIds).toEqual(['id2', 'id3']);
    expect(session.vault.documents.map((d) => d.files.length)).toEqual([1, 1]);
    expect(session.vault.documents.map((d) => d.title)).toEqual(['a', 'b']);
  });

  it('saves the vault after adding, and keeps documents in memory when the save fails', async () => {
    const good = await setup();
    await good.session.addDocuments([file('a.txt', '1')], opts);
    expect(good.session.hasUnsavedChanges).toBe(false);
    expect(good.memory.snapshot().has(`${fixtureConfig.dataDir}/vault.json`)).toBe(true);

    const bad = await setup();
    bad.memory.simulateFailure('write', 'WRITE_FAILED');
    const r = await bad.session.addDocuments([file('a.txt', '1')], opts);
    expect(r).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect(bad.session.vault.documents.length).toBe(1);
    expect(bad.session.hasUnsavedChanges).toBe(true);
    expect(bad.keys()).toEqual(['01 Identity/a.txt']);
    expect(bad.text('01 Identity/a.txt')).toBe('1');

    // After a reload the written file still appears, as an unreviewed document.
    expect((await bad.session.reload()).ok).toBe(true);
    const paths = bad.session.vault.documents.flatMap((d) => d.files.map((f) => f.path));
    expect(paths).toEqual(['01 Identity/a.txt']);
  });

  it('leaves the source File objects untouched', async () => {
    const { session } = await setup();
    const src = file('a.txt', 'content');
    const before = { name: src.name, size: src.size, lastModified: src.lastModified, type: src.type };
    await session.addDocuments([src], opts);
    expect({ name: src.name, size: src.size, lastModified: src.lastModified, type: src.type }).toEqual(before);
    expect(await src.text()).toBe('content');
  });

  it('runs the whole job in the queue, so a concurrent reload cannot put a path in two documents', async () => {
    const { session, memory } = await setup();
    const real = memory.addFile.bind(memory);
    let reloading: Promise<unknown> = Promise.resolve();
    memory.addFile = async (p, d) => {
      const r = await real(p, d);
      // A reload requested right after the file is written, before the save.
      reloading = session.reload();
      return r;
    };
    const added = await session.addDocuments([file('p1.txt', 'aa'), file('p2.txt', 'bbb')], opts);
    await reloading;
    expect(added.ok).toBe(true);
    const paths = session.vault.documents.flatMap((d) => d.files.map((f) => f.path));
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.sort()).toEqual(['01 Identity/p1.txt', '01 Identity/p2.txt']);
    expect(session.vault.documents.flatMap((d) => d.files).every((f) => f.status === 'linked')).toBe(true);
  });

  it('returns SESSION_CLOSED after close', async () => {
    const { session, keys } = await setup();
    session.close();
    expect(await session.addDocuments([file('a.txt', 'x')], opts)).toEqual({ ok: false, error: 'SESSION_CLOSED' });
    expect(keys()).toEqual([]);
  });
});
