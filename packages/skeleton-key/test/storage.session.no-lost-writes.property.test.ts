import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import type { IsoDate, Vault } from '../src/core';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import type { VaultSession } from '../src/storage/session/session';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';

// Model: the text of the last successful save (null before the first one).
type Model = { lastSaved: string | null };
type Real = { adapter: MemoryAdapter; session: VaultSession };

const dec = new TextDecoder();
const named = (v: Vault, name: string): Vault => ({ ...v, vault: { ...v.vault, name } });

// P29 (as stated in design Deviation 16): after an operation that reads the disk,
// the last saved text is in vault.json, backups/ or conflicts/.
function expectRecoverable(m: Model, r: Real): void {
  if (m.lastSaved === null) return;
  const dir = fixtureConfig.dataDir;
  const found = [...r.adapter.snapshot().entries()].some(
    ([path, bytes]) =>
      (path === `${dir}/vault.json` ||
        path.startsWith(`${dir}/backups/`) ||
        path.startsWith(`${dir}/conflicts/`)) &&
      dec.decode(bytes) === m.lastSaved,
  );
  expect(found).toBe(true);
}

class SaveCommand implements fc.AsyncCommand<Model, Real> {
  constructor(readonly name: string) {}
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    const next = named(r.session.vault, this.name);
    const res = await r.session.save(next);
    if (res.ok) m.lastSaved = serializeVault(next);
    else expect(res.error).toBe('CONFLICT');
    // Both a successful save and a CONFLICT observed the disk.
    expectRecoverable(m, r);
  }
  toString(): string {
    return `save(${JSON.stringify(this.name)})`;
  }
}

class ExternalEditCommand implements fc.AsyncCommand<Model, Real> {
  constructor(readonly text: string) {}
  check(): boolean {
    return true;
  }
  async run(_m: Model, r: Real): Promise<void> {
    r.adapter.simulateExternalEdit(this.text);
  }
  toString(): string {
    return `externalEdit(${JSON.stringify(this.text)})`;
  }
}

class TouchCommand implements fc.AsyncCommand<Model, Real> {
  check(): boolean {
    return true;
  }
  async run(_m: Model, r: Real): Promise<void> {
    r.adapter.simulateTouch();
  }
  toString(): string {
    return 'touch()';
  }
}

class ReloadCommand implements fc.AsyncCommand<Model, Real> {
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    // Reload may fail to parse an externally written text; the last save must be kept anyway.
    await r.session.reload();
    expectRecoverable(m, r);
  }
  toString(): string {
    return 'reload()';
  }
}

const nameArb = fc.string({ unit: fc.constantFrom(...'abcdefghij'), minLength: 1, maxLength: 6 });
const commandsArb = fc.commands<Model, Real, false>(
  [
    nameArb.map((n) => new SaveCommand(n)),
    fc.string({ maxLength: 40 }).map((t) => new ExternalEditCommand(t)),
    fc.constant(new TouchCommand()),
    fc.constant(new ReloadCommand()),
  ],
  { maxCommands: 30 },
);

async function setup(): Promise<Real> {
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
  return { adapter, session: r.value };
}

describe('storage-P29 session: no lost writes', () => {
  it('the last saved text is always in vault.json, backups/ or conflicts/ once the disk has been observed', async () => {
    // **Validates: Requirements 7.19, 14.9, 19.2**
    await fc.assert(
      fc.asyncProperty(commandsArb, async (cmds) => {
        const real = await setup();
        const model: Model = { lastSaved: null };
        await fc.asyncModelRun(() => ({ model, real }), cmds);
        // Always finish with a reload, the observation point for a silent overwrite.
        await real.session.reload();
        expectRecoverable(model, real);
      }),
      { numRuns },
    );
  });
});
