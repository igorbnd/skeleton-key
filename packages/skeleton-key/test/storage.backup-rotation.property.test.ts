import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IsoDate, Vault } from '../src/core';
import { backupName, compareBackupNames, formatStamp, parseBackupName } from '../src/storage/backup-names';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { VaultSession } from '../src/storage/session/session';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';
import { counterIds, fixedClock, stubHasher } from './support/stubs';
import type { FixedClock } from './support/stubs';

// Stamps cover years 1970 to 2100 through formatStamp, so they are always well formed.
const stampArb = fc.integer({ min: 0, max: Date.UTC(2100, 0, 1) }).map((ms) => formatStamp(ms));
const pairArb = fc.record({ stamp: stampArb, n: fc.integer({ min: 1, max: 999 }) });

const sign = (x: number): number => (x < 0 ? -1 : x > 0 ? 1 : 0);
const strip = (name: string): string => name.slice(0, -'.json'.length);

describe('storage-P30 backups: name order', () => {
  it('comparator agrees with lexicographic (stamp, n) order and with string order of the names without .json', () => {
    // **Validates: Requirements 7.11**
    fc.assert(
      fc.property(pairArb, pairArb, (a, b) => {
        const cmp = sign(compareBackupNames(backupName(a.stamp, a.n), backupName(b.stamp, b.n)));
        const pairOrder = a.stamp !== b.stamp ? (a.stamp < b.stamp ? -1 : 1) : sign(a.n - b.n);
        const ka = strip(backupName(a.stamp, a.n));
        const kb = strip(backupName(b.stamp, b.n));
        const stringOrder = ka < kb ? -1 : ka > kb ? 1 : 0;
        expect(cmp).toBe(pairOrder);
        expect(cmp).toBe(stringOrder);
      }),
      { numRuns },
    );
  });
});

// ---- Stateful part: saves with a repeating, advancing or backwards clock ----

const dec = new TextDecoder();
const vaultPath = `${fixtureConfig.dataDir}/vault.json`;
const backupsPrefix = `${fixtureConfig.dataDir}/backups/`;

interface RotModel {
  /** Backups in creation order, capped at 10 (oldest dropped). */
  backups: string[];
}
interface RotReal {
  adapter: MemoryAdapter;
  session: VaultSession;
  clock: FixedClock;
}

const readDisk = (adapter: MemoryAdapter): string | null => {
  const raw = adapter.snapshot().get(vaultPath);
  return raw ? dec.decode(raw) : null;
};

class RotSaveCommand implements fc.AsyncCommand<RotModel, RotReal> {
  constructor(
    readonly label: string,
    readonly deltaMs: number,
  ) {}
  check(): boolean {
    return true;
  }
  async run(model: RotModel, real: RotReal): Promise<void> {
    const { adapter, session, clock } = real;
    clock.advance(this.deltaMs);
    const before = readDisk(adapter);
    const next: Vault = { ...session.vault, vault: { ...session.vault.vault, name: this.label } };
    const r = await session.save(next);
    expect(r.ok).toBe(true);
    // The first save has nothing to back up (design Deviation 5).
    if (before !== null) {
      model.backups.push(before);
      if (model.backups.length > 10) model.backups.shift();
    }
    const snap = adapter.snapshot();
    const names = [...snap.keys()].filter((k) => k.startsWith(backupsPrefix)).map((k) => k.slice(backupsPrefix.length));
    expect(names.length).toBeLessThanOrEqual(10);
    expect(names.length).toBe(model.backups.length);
    for (const n of names) expect(parseBackupName(n)).not.toBeNull();
    const ordered = [...names].sort(compareBackupNames);
    const texts = ordered.map((n) => dec.decode(snap.get(backupsPrefix + n) as Uint8Array));
    // Name order equals creation order, and the newest backup is the pre-save content.
    expect(texts).toEqual(model.backups);
    if (before !== null) expect(texts[texts.length - 1]).toBe(before);
  }
  toString(): string {
    return `save(${this.label}, clock${this.deltaMs >= 0 ? '+' : ''}${this.deltaMs}ms)`;
  }
}

// Mostly zero (same second), small steps, whole seconds, and backwards jumps.
const deltaArb = fc.oneof(
  { weight: 3, arbitrary: fc.constant(0) },
  { weight: 2, arbitrary: fc.integer({ min: 0, max: 999 }) },
  { weight: 2, arbitrary: fc.integer({ min: 1000, max: 3_600_000 }) },
  { weight: 3, arbitrary: fc.integer({ min: -3_600_000, max: -1 }) },
);
const rotCommandArb = fc
  .tuple(fc.string({ minLength: 1, maxLength: 8 }), deltaArb)
  .map(([label, d]) => new RotSaveCommand(label, d));

describe('storage-P30 backups: rotation', () => {
  it('after any saves: at most 10 backups, valid names in creation order, newest equals the content before the last save', async () => {
    // Feature: vault-storage, Property 30: Backup rotation
    // **Validates: Requirements 7.8, 7.9, 7.10, 7.11, 7.15, 19.3**
    await fc.assert(
      fc.asyncProperty(fc.commands([rotCommandArb], { maxCommands: 40 }), async (cmds) => {
        const clock = fixedClock();
        const adapter = MemoryAdapter.fromFiles(
          {},
          { dataDir: fixtureConfig.dataDir, sha256: stubHasher, now: clock.now },
        );
        const opened = await openSession(adapter, fixtureConfig, {
          today: '2026-01-01' as IsoDate,
          now: clock.now,
          nextId: counterIds('id'),
        });
        if (!opened.ok) throw new Error('open failed');
        await fc.asyncModelRun(() => ({ model: { backups: [] }, real: { adapter, session: opened.value, clock } }), cmds);
      }),
      { numRuns },
    );
  });

  it('example: 12 saves in one second keep 10 backups with -nnn suffixes in order', async () => {
    const clock = fixedClock();
    const adapter = MemoryAdapter.fromFiles({}, { dataDir: fixtureConfig.dataDir, sha256: stubHasher, now: clock.now });
    const o = await openSession(adapter, fixtureConfig, { today: '2026-01-01' as IsoDate, now: clock.now, nextId: counterIds('id') });
    if (!o.ok) throw new Error('open failed');
    for (let i = 0; i < 12; i++) {
      await o.value.save({ ...o.value.vault, vault: { ...o.value.vault.vault, name: `v${i}` } });
    }
    const names = [...adapter.snapshot().keys()].filter((k) => k.startsWith(backupsPrefix));
    expect(names.length).toBe(10);
    const sorted = names.map((k) => k.slice(backupsPrefix.length)).sort(compareBackupNames);
    expect(sorted.map((n) => parseBackupName(n)?.n)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
});
