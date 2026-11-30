import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import type { StorageError } from '../src/storage';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { VaultSession } from '../src/storage/session/session';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';
import { counterIds, fixedClock, stubHasher } from './support/stubs';

const dec = new TextDecoder();
const vaultPath = `${fixtureConfig.dataDir}/vault.json`;

type Injection = { op: 'backup' | 'write'; code: 'BACKUP_FAILED' | 'WRITE_FAILED' | 'QUOTA_EXCEEDED' };
const FAILURE_CODES: readonly StorageError[] = ['BACKUP_FAILED', 'WRITE_FAILED', 'QUOTA_EXCEEDED'];

interface Model {
  diskText: string | null;
}
interface Real {
  adapter: MemoryAdapter;
  session: VaultSession;
}

const injectionArb: fc.Arbitrary<Injection | undefined> = fc.option(
  fc.oneof(
    fc.record({ op: fc.constant('backup' as const), code: fc.constant('BACKUP_FAILED' as const) }),
    fc.record({ op: fc.constant('write' as const), code: fc.constantFrom('WRITE_FAILED' as const, 'QUOTA_EXCEEDED' as const) }),
  ),
  { nil: undefined },
);

class SaveCommand implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly name: string,
    readonly injection: Injection | undefined,
  ) {}
  check(): boolean {
    return true;
  }
  async run(model: Model, real: Real): Promise<void> {
    const { adapter, session } = real;
    const diskBefore = model.diskText;
    const expectedBefore = session.expectedVersion;
    if (this.injection) adapter.simulateFailure(this.injection.op, this.injection.code);
    const next: Vault = { ...session.vault, vault: { ...session.vault.vault, name: this.name } };
    const r = await session.save(next);
    const raw = adapter.snapshot().get(vaultPath);
    const diskAfter = raw ? dec.decode(raw) : null;
    if (!r.ok) {
      expect(FAILURE_CODES).toContain(r.error);
      expect(diskAfter).toBe(diskBefore);
      expect(session.expectedVersion).toEqual(expectedBefore);
    } else {
      model.diskText = serializeVault(next);
      expect(diskAfter).toBe(model.diskText);
    }
  }
  toString(): string {
    return `save(${this.name}, ${this.injection ? `${this.injection.op}:${this.injection.code}` : 'ok'})`;
  }
}

const commandArb = fc
  .tuple(fc.string({ minLength: 1, maxLength: 8 }), injectionArb)
  .map(([name, inj]) => new SaveCommand(name, inj));

describe('storage-P34 failure: vault.json and expected unchanged', () => {
  it('a save that fails with BACKUP_FAILED, WRITE_FAILED or QUOTA_EXCEEDED leaves disk and expected unchanged', async () => {
    // Feature: vault-storage, Property 34: Failure safety
    // **Validates: Requirements 7.12, 7.13, 7.20, 14.5, 19.7**
    await fc.assert(
      fc.asyncProperty(fc.commands([commandArb], { maxCommands: 15 }), async (cmds) => {
        const clock = fixedClock();
        const adapter = MemoryAdapter.fromFiles(
          {},
          { dataDir: fixtureConfig.dataDir, sha256: stubHasher, now: () => (clock.advance(1000), clock.now()) },
        );
        const opened = await openSession(adapter, fixtureConfig, {
          today: '2026-01-01' as IsoDate,
          now: clock.now,
          nextId: counterIds('id'),
        });
        if (!opened.ok) throw new Error('open failed');
        const raw = adapter.snapshot().get(vaultPath);
        const model: Model = { diskText: raw ? dec.decode(raw) : null };
        await fc.asyncModelRun(() => ({ model, real: { adapter, session: opened.value } }), cmds);
      }),
      { numRuns },
    );
  });

  it('example: failed backup leaves the vault untouched', async () => {
    const clock = fixedClock();
    const adapter = MemoryAdapter.fromFiles({}, { dataDir: fixtureConfig.dataDir, sha256: stubHasher, now: clock.now });
    const o = await openSession(adapter, fixtureConfig, { today: '2026-01-01' as IsoDate, now: clock.now, nextId: counterIds('id') });
    if (!o.ok) throw new Error('open failed');
    const s = o.value;
    await s.save({ ...s.vault, vault: { ...s.vault.vault, name: 'A' } });
    const before = s.expectedVersion;
    adapter.simulateFailure('backup', 'BACKUP_FAILED');
    const r = await s.save({ ...s.vault, vault: { ...s.vault.vault, name: 'B' } });
    expect(r).toEqual({ ok: false, error: 'BACKUP_FAILED' });
    expect(s.expectedVersion).toEqual(before);
  });
});
