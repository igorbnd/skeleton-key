import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/core';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { openSession } from '../src/storage/session/session';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';
import { counterIds, fixedClock, stubHasher } from './support/stubs';

const dec = new TextDecoder();

interface AddCall {
  files: { name: string; content: string }[];
  category: 'identity' | 'records';
  mode: 'one-document' | 'separate';
  persistent: boolean;
}

// Local arbitrary (test/arbitraries.ts is owned by another task wave).
const arbAddDocumentsCall = (): fc.Arbitrary<AddCall> =>
  fc.record({
    files: fc.array(
      fc.record({
        name: fc.constantFrom('a.txt', 'A.txt', 'b.txt', 'scan.pdf', 'note'),
        content: fc.string({ maxLength: 12 }),
      }),
      { minLength: 1, maxLength: 4 },
    ),
    category: fc.constantFrom('identity' as const, 'records' as const),
    mode: fc.constantFrom('one-document' as const, 'separate' as const),
    persistent: fc.boolean(),
  });

describe('storage-P40 addDocuments: add-then-fail safety', () => {
  it('every written file is linked in memory, and linked or unreviewed with the same bytes after reload', async () => {
    // Feature: vault-storage, Property 40: addDocuments add-then-fail safety
    // **Validates: Requirements 15.13, 15.14, 19.9**
    await fc.assert(
      fc.asyncProperty(arbAddDocumentsCall(), async (call) => {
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
        const session = opened.value;

        adapter.simulateFailure('write', 'WRITE_FAILED');
        if (call.persistent) {
          adapter.simulateFailure('write', 'WRITE_FAILED');
          adapter.simulateFailure('write', 'WRITE_FAILED');
        }
        const files = call.files.map((f) => new File([f.content], f.name, { type: 'text/plain' }));
        const r = await session.addDocuments(files, {
          memberIds: [],
          category: call.category,
          title: 'Doc',
          mode: call.mode,
        });
        expect(r).toEqual({ ok: false, error: 'WRITE_FAILED' });

        const written = new Map<string, string>();
        for (const [k, v] of adapter.snapshot()) {
          if (!k.startsWith(`${fixtureConfig.dataDir}/`)) written.set(k, dec.decode(v));
        }
        expect(written.size).toBe(call.files.length);
        // The source contents are all present (as a multiset), nothing overwritten.
        expect([...written.values()].sort()).toEqual(call.files.map((f) => f.content).sort());

        const linkedPaths = (): string[] => session.vault.documents.flatMap((d) => d.files.map((f) => f.path));

        // In memory: every written file is linked, once.
        const before = linkedPaths();
        expect(new Set(before).size).toBe(before.length);
        for (const p of written.keys()) expect(before).toContain(p);
        expect(session.hasUnsavedChanges).toBe(true);

        // After reload: still covered, and bytes unchanged.
        expect((await session.reload()).ok).toBe(true);
        const after = linkedPaths();
        expect(new Set(after).size).toBe(after.length);
        for (const [p, text] of written) {
          expect(after).toContain(p);
          expect(dec.decode(adapter.snapshot().get(p))).toBe(text);
        }
        for (const d of session.vault.documents) {
          for (const f of d.files) {
            if (written.has(f.path)) expect(f.status).toBe('linked');
          }
        }
      }),
      { numRuns },
    );
  });
});
