import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { backupName, compareBackupNames, formatStamp } from '../src/storage/backup-names';
import { numRuns } from './arbitraries';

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
