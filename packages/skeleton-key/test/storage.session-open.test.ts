import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import type { MemoryFileSeed } from '../src/storage/memory/adapter';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { openSession } from '../src/storage/session/session';
import { fixtureConfig } from './fixtures/config';

const dir = fixtureConfig.dataDir;
const vaultPath = `${dir}/vault.json`;
const dec = new TextDecoder();

function make(files: Record<string, MemoryFileSeed> = {}, dataDir: `_${string}` = dir) {
  let t = Date.UTC(2026, 0, 1);
  let n = 0;
  const now = () => (t += 1000);
  const adapter = MemoryAdapter.fromFiles(files, { dataDir, sha256: subtleSha256, now });
  const ctx = { today: '2026-01-01' as IsoDate, now, nextId: () => `id${++n}` };
  const open = () => openSession(adapter, fixtureConfig, ctx);
  return { adapter, open, ctx };
}
const baseVault = (): Vault => createEmptyVault(fixtureConfig, { now: () => Date.UTC(2026, 0, 1), nextId: () => 'v0' });
const seedVault = (v: Vault): MemoryFileSeed => ({ bytes: serializeVault(v), lastModified: 1000 });
const pdf = (): MemoryFileSeed => ({ bytes: '%PDF-1.4', lastModified: 5000 });

describe('openSession', () => {
  it('creates an empty vault in memory for an empty folder and writes nothing', async () => {
    const { adapter, open } = make();
    const r = await open();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.vault.app).toBe('fixture');
    expect(r.value.vault.vault.template).toBe('basic');
    expect(r.value.vault.documents).toEqual([]);
    expect(r.value.expectedVersion).toBeNull();
    expect(r.value.capabilities).toEqual(adapter.capabilities);
    expect(adapter.snapshot().size).toBe(0);
  });

  it('returns INVALID_VAULT with the core code and modifies nothing', async () => {
    const { adapter, open } = make({ [vaultPath]: { bytes: '{not json', lastModified: 1 } });
    const before = dec.decode(adapter.snapshot().get(vaultPath));
    const r = await open();
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatchObject({ code: 'INVALID_VAULT' });
    expect(typeof (r.error as { cause: unknown }).cause).toBe('string');
    expect(dec.decode(adapter.snapshot().get(vaultPath))).toBe(before);
    expect(adapter.snapshot().size).toBe(1);
  });

  it('returns WRONG_APP and modifies nothing', async () => {
    const other = { ...baseVault(), app: 'other' };
    const { adapter, open } = make({ [vaultPath]: seedVault(other) });
    const before = dec.decode(adapter.snapshot().get(vaultPath));
    expect(await open()).toEqual({ ok: false, error: 'WRONG_APP' });
    expect(dec.decode(adapter.snapshot().get(vaultPath))).toBe(before);
    expect(adapter.snapshot().size).toBe(1);
  });

  it('passes FOLDER_TOO_LARGE through', async () => {
    const { adapter, open } = make();
    adapter.simulateFailure('listFiles', 'FOLDER_TOO_LARGE');
    expect(await open()).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
  });

  it('rejects an adapter whose dataDir differs from the config', async () => {
    const { open } = make({}, '_elsewhere');
    expect(await open()).toEqual({ ok: false, error: 'UNSUPPORTED' });
  });

  it('rejects an invalid config', async () => {
    const { adapter, ctx } = make();
    const bad = { ...fixtureConfig, categories: [] as never[], memberTypes: [] as never[] };
    const r = await openSession(adapter, { ...bad, dataDir: '_nope' as `_${string}` }, ctx);
    expect(r.ok).toBe(false);
  });

  it('holds the read version as expected and does not save reconcile changes', async () => {
    const { adapter, open } = make({
      [vaultPath]: seedVault(baseVault()),
      '01 Identity/a.pdf': pdf(),
    });
    const read = await adapter.readVault();
    expect(read.ok && read.value !== null).toBe(true);
    const before = dec.decode(adapter.snapshot().get(vaultPath));
    const r = await open();
    expect(r.ok).toBe(true);
    if (!r.ok || !read.ok || read.value === null) return;
    expect(r.value.expectedVersion).toEqual(read.value.version);
    expect(r.value.vault.documents.length).toBe(1);
    expect(r.value.vault.documents[0]?.reviewed).toBe(false);
    expect(r.value.hasUnsavedChanges).toBe(false);
    expect(dec.decode(adapter.snapshot().get(vaultPath))).toBe(before);
    expect([...adapter.snapshot().keys()].some((k) => k.startsWith(`${dir}/backups/`))).toBe(false);
  });

  it('passes readFile through unchanged', async () => {
    const { adapter, open } = make({ '01 Identity/a.pdf': pdf() });
    const r = await open();
    if (!r.ok) throw new Error('open failed');
    const path = '01 Identity/a.pdf' as never;
    const viaSession = await r.value.readFile(path);
    const direct = await adapter.readFile(path);
    expect(viaSession.ok && direct.ok).toBe(true);
    if (viaSession.ok && direct.ok) expect(await viaSession.value.text()).toBe(await direct.value.text());
    const missing = await r.value.readFile('nope.pdf' as never);
    expect(missing).toEqual(await adapter.readFile('nope.pdf' as never));
    expect(missing.ok).toBe(false);
  });
});

describe('VaultSession.reload', () => {
  it('replaces vault, report and expected from disk', async () => {
    const { adapter, open } = make();
    const r = await open();
    if (!r.ok) throw new Error('open failed');
    const s = r.value;
    expect(s.expectedVersion).toBeNull();
    const edited = { ...baseVault(), vault: { ...baseVault().vault, name: 'External' } };
    adapter.simulateExternalEdit(serializeVault(edited));
    expect((await s.reload()).ok).toBe(true);
    expect(s.vault.vault.name).toBe('External');
    const read = await adapter.readVault();
    expect(read.ok && read.value?.version).toEqual(s.expectedVersion);
  });

  it('sees files added outside the app', async () => {
    const { adapter, open } = make();
    const r = await open();
    if (!r.ok) throw new Error('open failed');
    await adapter.addFile('01 Identity/new.pdf' as never, new Blob(['%PDF']));
    expect((await r.value.reload()).ok).toBe(true);
    expect(r.value.vault.documents.length).toBe(1);
  });

  it('applies the same checks as open and keeps the old state on failure', async () => {
    const { adapter, open } = make();
    const r = await open();
    if (!r.ok) throw new Error('open failed');
    const s = r.value;
    const before = s.vault;
    adapter.simulateExternalEdit(serializeVault({ ...baseVault(), app: 'other' }));
    expect(await s.reload()).toEqual({ ok: false, error: 'WRONG_APP' });
    expect(s.vault).toBe(before);
    adapter.simulateExternalEdit('garbage');
    const bad = await s.reload();
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatchObject({ code: 'INVALID_VAULT' });
    expect(s.vault).toBe(before);
  });

  it('returns SESSION_CLOSED after close', async () => {
    const { open } = make();
    const r = await open();
    if (!r.ok) throw new Error('open failed');
    r.value.close();
    expect(await r.value.reload()).toEqual({ ok: false, error: 'SESSION_CLOSED' });
  });
});
