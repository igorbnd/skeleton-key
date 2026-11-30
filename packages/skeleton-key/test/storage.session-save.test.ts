import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { VaultSession } from '../src/storage/session/session';
import { fixtureConfig } from './fixtures/config';

const dec = new TextDecoder();

async function setup() {
  let t = Date.UTC(2026, 0, 1);
  let n = 0;
  const now = () => (t += 1000);
  const adapter = MemoryAdapter.fromFiles({}, { dataDir: fixtureConfig.dataDir, sha256: subtleSha256, now });
  const r = await openSession(adapter, fixtureConfig, {
    today: '2026-01-01' as IsoDate,
    now,
    nextId: () => `id${++n}`,
  });
  if (!r.ok) throw new Error('open failed');
  const session: VaultSession = r.value;
  const keys = (prefix: string) => [...adapter.snapshot().keys()].filter((k) => k.startsWith(prefix));
  const text = (k: string) => dec.decode(adapter.snapshot().get(k));
  return { adapter, session, keys, text };
}
const named = (v: Vault, name: string): Vault => ({ ...v, vault: { ...v.vault, name } });

describe('VaultSession save queue', () => {
  it('saves in call order and updates expected and vault', async () => {
    const { session, text } = await setup();
    const a = named(session.vault, 'A');
    const b = named(session.vault, 'B');
    const [ra, rb] = await Promise.all([session.save(a), session.save(b)]);
    expect(ra.ok && rb.ok).toBe(true);
    expect(session.vault.vault.name).toBe('B');
    expect(text(`${fixtureConfig.dataDir}/vault.json`)).toBe(serializeVault(b));
    expect(session.hasUnsavedChanges).toBe(false);
  });

  it('runs later saves after a failed one and leaves expected unchanged on failure', async () => {
    const { session, adapter } = await setup();
    await session.save(named(session.vault, 'A'));
    const before = session.expectedVersion;
    adapter.simulateFailure('write', 'WRITE_FAILED');
    const r1 = session.save(named(session.vault, 'B'));
    const r2 = session.save(named(session.vault, 'C'));
    expect(await r1).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect((await r2).ok).toBe(true);
    expect(session.expectedVersion).not.toEqual(before);
    expect(session.vault.vault.name).toBe('C');
  });

  it('keeps the edit as pendingVault on CONFLICT and keep-copy writes it', async () => {
    const { session, adapter, keys } = await setup();
    await session.save(named(session.vault, 'A'));
    adapter.simulateExternalEdit(serializeVault(named(session.vault, 'E')));
    const mine = named(session.vault, 'B');
    const r = await session.save(mine);
    expect(r).toEqual({ ok: false, error: 'CONFLICT' });
    expect(session.pendingVault).toEqual(mine);
    expect(session.hasUnsavedChanges).toBe(true);
    // The last saved text (A) was preserved because the disk differs.
    expect(keys(`${fixtureConfig.dataDir}/conflicts/`).length).toBe(1);

    expect((await session.resolveConflict('keep-copy')).ok).toBe(true);
    expect(keys(`${fixtureConfig.dataDir}/conflicts/`).length).toBe(2);
    expect(session.pendingVault).toBeNull();
    expect(session.vault.vault.name).toBe('E');
  });

  it('resolveConflict returns NOT_FOUND without a pending conflict', async () => {
    const { session } = await setup();
    expect(await session.resolveConflict('reload')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('keep-copy failure keeps pendingVault and expected', async () => {
    const { session, adapter } = await setup();
    await session.save(named(session.vault, 'A'));
    adapter.simulateExternalEdit(serializeVault(named(session.vault, 'E')));
    await session.save(named(session.vault, 'B'));
    const pending = session.pendingVault;
    const expected = session.expectedVersion;
    adapter.simulateFailure('addFile', 'WRITE_FAILED');
    const r = await session.resolveConflict('keep-copy');
    expect(r.ok).toBe(false);
    expect(session.pendingVault).toBe(pending);
    expect(session.expectedVersion).toEqual(expected);
  });

  it('reload preserves the last saved text once when the disk was replaced', async () => {
    const { session, adapter, keys, text } = await setup();
    const a = named(session.vault, 'A');
    await session.save(a);
    adapter.simulateExternalEdit(serializeVault(named(a, 'E')));
    expect((await session.reload()).ok).toBe(true);
    const copies = keys(`${fixtureConfig.dataDir}/conflicts/`);
    expect(copies.length).toBe(1);
    expect(text(copies[0] as string)).toBe(serializeVault(a));
    await session.reload();
    expect(keys(`${fixtureConfig.dataDir}/conflicts/`).length).toBe(1);
    expect(session.vault.vault.name).toBe('E');
  });

  it('touch-only change does not conflict or create a copy', async () => {
    const { session, adapter, keys } = await setup();
    await session.save(named(session.vault, 'A'));
    adapter.simulateTouch();
    expect((await session.save(named(session.vault, 'B'))).ok).toBe(true);
    await session.reload();
    expect(keys(`${fixtureConfig.dataDir}/conflicts/`)).toEqual([]);
  });

  it('returns SESSION_CLOSED after close', async () => {
    const { session } = await setup();
    session.close();
    expect(await session.save(session.vault)).toEqual({ ok: false, error: 'SESSION_CLOSED' });
    expect(await session.resolveConflict('reload')).toEqual({ ok: false, error: 'SESSION_CLOSED' });
  });
});
