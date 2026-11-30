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

// Model: what is on disk, and the text the session last loaded or saved.
type Model = { diskText: string | null; knownText: string | null };
type Real = { adapter: MemoryAdapter; session: VaultSession };

const named = (v: Vault, name: string): Vault => ({ ...v, vault: { ...v.vault, name } });

class SaveCommand implements fc.AsyncCommand<Model, Real> {
  constructor(readonly name: string) {}
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    const next = named(r.session.vault, this.name);
    const res = await r.session.save(next);
    const expectConflict = m.diskText !== m.knownText;
    if (expectConflict) {
      expect(res).toEqual({ ok: false, error: 'CONFLICT' });
      // A conflict changes neither the disk nor what the session knows.
    } else {
      expect(res.ok).toBe(true);
      const text = serializeVault(next);
      m.diskText = text;
      m.knownText = text;
    }
    const disk = r.adapter.snapshot().get(`${fixtureConfig.dataDir}/vault.json`);
    expect(disk === undefined ? null : new TextDecoder().decode(disk)).toBe(m.diskText);
  }
  toString(): string {
    return `save(${JSON.stringify(this.name)})`;
  }
}

class ExternalEditCommand implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly text: string,
    readonly same: boolean,
  ) {}
  check(): boolean {
    return true;
  }
  async run(m: Model, r: Real): Promise<void> {
    // The "same" branch rewrites the exact text the session knows, so no conflict is due.
    const text = this.same && m.knownText !== null ? m.knownText : this.text;
    r.adapter.simulateExternalEdit(text);
    m.diskText = text;
  }
  toString(): string {
    return `externalEdit(${this.same ? 'same' : JSON.stringify(this.text)})`;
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

const nameArb = fc.string({ unit: fc.constantFrom(...'abcdefghij'), minLength: 1, maxLength: 6 });
const commandsArb = fc.commands<Model, Real, false>(
  [
    nameArb.map((n) => new SaveCommand(n)),
    fc.tuple(fc.string({ maxLength: 40 }), fc.boolean()).map(([t, s]) => new ExternalEditCommand(t, s)),
    fc.constant(new TouchCommand()),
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

describe('storage-P31 conflict: iff content differs', () => {
  it('save returns CONFLICT exactly when the disk text differs from the text last loaded or saved', async () => {
    // **Validates: Requirements 7.5, 7.6, 7.7, 14.14**
    await fc.assert(
      fc.asyncProperty(commandsArb, async (cmds) => {
        const real = await setup();
        const model: Model = { diskText: null, knownText: null };
        await fc.asyncModelRun(() => ({ model, real }), cmds);
      }),
      { numRuns },
    );
  });
});
