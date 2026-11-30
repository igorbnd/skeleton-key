import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { FileVersion, VaultAdapter } from '../src/storage';
import { fixtureConfig } from './fixtures/config';

const named = (v: Vault, name: string): Vault => ({ ...v, vault: { ...v.vault, name } });
const conflictsPrefix = `${fixtureConfig.dataDir}/conflicts/`;

async function setup(wrap?: (a: MemoryAdapter) => VaultAdapter) {
  let t = Date.UTC(2026, 0, 1);
  let n = 0;
  const now = () => (t += 1000);
  const memory = MemoryAdapter.fromFiles({}, { dataDir: fixtureConfig.dataDir, sha256: subtleSha256, now });
  const adapter = wrap ? wrap(memory) : memory;
  const r = await openSession(adapter, fixtureConfig, {
    today: '2026-01-01' as IsoDate,
    now,
    nextId: () => `id${++n}`,
  });
  if (!r.ok) throw new Error('open failed');
  const copies = () => [...memory.snapshot().keys()].filter((k) => k.startsWith(conflictsPrefix));
  return { memory, session: r.value, copies };
}

describe('VaultSession queue details', () => {
  it('runs jobs in call order with a failing job in the middle and reads expected at job start', async () => {
    const calls: { name: string; expected: FileVersion | null }[] = [];
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    let first = true;
    const { session } = await setup((m) => {
      const w = Object.create(m) as VaultAdapter;
      w.writeVault = async (text, expected) => {
        calls.push({ name: (JSON.parse(text) as Vault).vault.name, expected });
        if (first) {
          first = false;
          await gate;
        }
        if (calls.length === 2) m.simulateFailure('write', 'WRITE_FAILED');
        return m.writeVault(text, expected);
      };
      return w;
    });
    const a = session.save(named(session.vault, 'A'));
    const b = session.save(named(session.vault, 'B'));
    const c = session.save(named(session.vault, 'C'));
    await Promise.resolve();
    // Only the first job has started while it is held.
    expect(calls.map((x) => x.name)).toEqual(['A']);
    release();
    const [ra, rb, rc] = await Promise.all([a, b, c]);
    expect(ra.ok).toBe(true);
    expect(rb).toEqual({ ok: false, error: 'WRITE_FAILED' });
    expect(rc.ok).toBe(true);
    expect(calls.map((x) => x.name)).toEqual(['A', 'B', 'C']);
    // B and C started after A finished, so they carry A's version, not the opening null.
    expect(calls[0]?.expected).toBeNull();
    expect(calls[1]?.expected).not.toBeNull();
    expect(calls[2]?.expected).toEqual(calls[1]?.expected);
    expect(session.vault.vault.name).toBe('C');
  });

  it('leaves expected unchanged on a downloaded outcome', async () => {
    const { session } = await setup((m) => {
      const w = Object.create(m) as VaultAdapter;
      w.writeVault = async () => ({ ok: true, value: { kind: 'downloaded' } });
      return w;
    });
    const before = session.expectedVersion;
    const next = named(session.vault, 'D');
    expect((await session.save(next)).ok).toBe(true);
    expect(session.expectedVersion).toEqual(before);
    expect(session.vault).toEqual(next);
    expect(session.hasUnsavedChanges).toBe(false);
    expect(session.pendingVault).toBeNull();
  });
});

describe('VaultSession conflict resolution', () => {
  it('reload choice discards the pending edit and loads the disk version', async () => {
    const { session, memory, copies } = await setup();
    await session.save(named(session.vault, 'A'));
    memory.simulateExternalEdit(serializeVault(named(session.vault, 'E')));
    expect(await session.save(named(session.vault, 'B'))).toEqual({ ok: false, error: 'CONFLICT' });
    expect(copies().length).toBe(1);
    expect((await session.resolveConflict('reload')).ok).toBe(true);
    expect(session.pendingVault).toBeNull();
    expect(session.hasUnsavedChanges).toBe(false);
    expect(session.vault.vault.name).toBe('E');
    // The conflict already preserved the last saved text, so no second copy.
    expect(copies().length).toBe(1);
    expect(await session.resolveConflict('reload')).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('a failed conflict copy during reload is retried once and not repeated', async () => {
    const { session, memory, copies } = await setup();
    await session.save(named(session.vault, 'A'));
    memory.simulateExternalEdit(serializeVault(named(session.vault, 'E')));
    memory.simulateFailure('addFile', 'WRITE_FAILED');
    const failed = await session.reload();
    expect(failed.ok).toBe(false);
    expect(copies().length).toBe(0);
    expect((await session.reload()).ok).toBe(true);
    expect(copies().length).toBe(1);
    await session.reload();
    expect(copies().length).toBe(1);
  });

  it('a successful save clears the saved-text state so no copy is written later', async () => {
    const { session, copies } = await setup();
    await session.save(named(session.vault, 'A'));
    await session.save(named(session.vault, 'B'));
    await session.reload();
    expect(copies()).toEqual([]);
  });

  it('returns SESSION_CLOSED from reload and queued saves after close', async () => {
    const { session } = await setup();
    const queued = session.save(named(session.vault, 'A'));
    session.close();
    expect(await queued).toEqual({ ok: false, error: 'SESSION_CLOSED' });
    expect(await session.reload()).toEqual({ ok: false, error: 'SESSION_CLOSED' });
    expect(session.pendingVault).toBeNull();
  });
});
