import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { arbScanFolder, arbSeededFolder, numRuns } from './arbitraries';
import { makeAll } from './support/conformance';

const project = (r: Awaited<ReturnType<ReturnType<typeof makeAll>[number]['adapter']['listFiles']>>) =>
  r.ok
    ? { ok: true as const, files: r.value.map((e) => ({ path: e.path, name: e.name, size: e.size, lastModified: e.lastModified })) }
    : r;

describe('storage-P28 conformance: adapters agree', () => {
  it('storage-P28 all adapters return the same sorted listFiles result for any seeded folder', async () => {
    // **Validates: Requirements 3.9, 19.1**
    await fc.assert(
      fc.asyncProperty(arbSeededFolder, async (files) => {
        const all = makeAll(files);
        const results = await Promise.all(all.map((h) => h.adapter.listFiles().then(project)));
        const [first, ...rest] = results;
        for (const r of rest) expect(r).toEqual(first);
        if (first?.ok) {
          const paths = first.files.map((f) => f.path);
          expect(paths).toEqual([...paths].sort());
        }
      }),
      { numRuns },
    );
  });

  it('storage-P28 all adapters agree under a maxFiles limit', async () => {
    // **Validates: Requirements 3.9, 19.1**
    await fc.assert(
      fc.asyncProperty(arbScanFolder, async ({ files, maxFiles }) => {
        const all = makeAll(files);
        const results = await Promise.all(all.map((h) => h.adapter.listFiles({ maxFiles }).then(project)));
        const [first, ...rest] = results;
        for (const r of rest) expect(r).toEqual(first);
      }),
      { numRuns },
    );
  });
});
