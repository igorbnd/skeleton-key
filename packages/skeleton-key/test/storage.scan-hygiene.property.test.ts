import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { toRelPath } from '../src/core';
import { isJunkName, planScan, resolveEntries } from '../src/storage/scan';
import type { RawEntry, ScanMeta } from '../src/storage/scan';
import { STORAGE_DATA_DIR, arbScanFolder, numRuns } from './arbitraries';
import { makeAll } from './support/conformance';

const dataKey = STORAGE_DATA_DIR.toLowerCase();

function checkHygiene(paths: readonly string[], maxFiles: number): void {
  expect(new Set(paths).size).toBe(paths.length);
  expect(paths.length).toBeLessThanOrEqual(maxFiles);
  for (const p of paths) {
    const segs = p.split('/');
    expect(segs[0]?.normalize('NFC').toLowerCase()).not.toBe(dataKey);
    expect(segs.some((s) => s.startsWith('.'))).toBe(false);
    expect(isJunkName(segs[segs.length - 1] ?? '')).toBe(false);
    const again = toRelPath(p);
    expect(again.ok && again.value).toBe(p);
  }
}

describe('storage-P32 scan: hygiene and maxFiles', () => {
  it('planScan, resolveEntries and every adapter listFiles stay clean and never return a partial list', async () => {
    // **Validates: Requirements 3.2, 3.3, 3.4, 3.7, 19.5**
    await fc.assert(
      fc.asyncProperty(arbScanFolder, async ({ files, maxFiles }) => {
        // Pure layer: plan from raw segments, then resolve with metadata.
        const raw: RawEntry<number>[] = files.map((f, i) => ({ segments: f.path.split('/'), ref: i }));
        const plan = planScan(raw, STORAGE_DATA_DIR, maxFiles);
        const unlimited = planScan(raw, STORAGE_DATA_DIR, Number.MAX_SAFE_INTEGER);
        expect(unlimited.ok).toBe(true);
        if (!unlimited.ok) return;
        const listableCount = unlimited.value.length;
        checkHygiene(unlimited.value.map((p) => p.path), Number.MAX_SAFE_INTEGER);
        if (listableCount > maxFiles) expect(plan).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
        else expect(plan.ok).toBe(true);

        const meta = new Map<number, ScanMeta>(
          files.map((f, i) => [i, { size: f.content.length, lastModified: f.lastModified, type: '', rawName: f.path }]),
        );
        const resolved = resolveEntries(unlimited.value, meta);
        checkHygiene(resolved.map((e) => e.path), Number.MAX_SAFE_INTEGER);

        // Adapter layer: all three agree with the pure plan.
        for (const { name, adapter } of makeAll(files)) {
          const listed = await adapter.listFiles({ maxFiles });
          if (listableCount > maxFiles) {
            expect(listed, name).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
          } else {
            expect(listed.ok, name).toBe(true);
            if (!listed.ok) continue;
            const paths = listed.value.map((e) => e.path);
            checkHygiene(paths, maxFiles);
            expect(paths, name).toEqual(unlimited.value.map((p) => p.path));
          }
        }
      }),
      { numRuns },
    );
  });
});
