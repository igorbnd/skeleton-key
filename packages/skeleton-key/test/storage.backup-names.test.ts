import { describe, expect, it } from 'vitest';
import {
  backupName,
  compareBackupNames,
  formatStamp,
  nextBackupName,
  parseBackupName,
} from '../src/storage/backup-names';

const T = Date.UTC(2026, 11, 3, 9, 5, 7, 999); // 2026-12-03T09:05:07.999Z
const STAMP = '20261203T090507Z';

describe('backup names', () => {
  it('formats a UTC stamp with no colons', () => {
    expect(formatStamp(T)).toBe(STAMP);
    expect(formatStamp(T)).not.toContain(':');
    expect(backupName(STAMP, 1)).not.toContain(':');
    expect(backupName(STAMP, 2)).not.toContain(':');
  });

  it('builds names with a three-digit suffix from 002', () => {
    expect(backupName(STAMP, 1)).toBe(`vault-${STAMP}.json`);
    expect(backupName(STAMP, 2)).toBe(`vault-${STAMP}-002.json`);
    expect(backupName(STAMP, 42)).toBe(`vault-${STAMP}-042.json`);
    expect(backupName(STAMP, 999)).toBe(`vault-${STAMP}-999.json`);
  });

  it('parses valid names and rejects the rest', () => {
    expect(parseBackupName(`vault-${STAMP}.json`)).toEqual({ stamp: STAMP, n: 1 });
    expect(parseBackupName(`vault-${STAMP}-007.json`)).toEqual({ stamp: STAMP, n: 7 });
    for (const bad of [
      `vault-${STAMP}-001.json`,
      `vault-${STAMP}-000.json`,
      `vault-${STAMP}-12.json`,
      `vault-${STAMP}-1000.json`,
      `vault-${STAMP}.txt`,
      `vault-2026-12-03T09:05:07Z.json`,
      `xvault-${STAMP}.json`,
      `vault-${STAMP}.json.bak`,
      'notes.json',
      '',
    ]) {
      expect(parseBackupName(bad), bad).toBeNull();
    }
  });

  it('orders the plain name before suffixed ones, and -002 before -010', () => {
    const names = [
      backupName(STAMP, 10),
      backupName('20261203T090508Z', 1),
      backupName(STAMP, 2),
      backupName(STAMP, 1),
    ];
    expect([...names].sort(compareBackupNames)).toEqual([
      backupName(STAMP, 1),
      backupName(STAMP, 2),
      backupName(STAMP, 10),
      backupName('20261203T090508Z', 1),
    ]);
    expect(compareBackupNames(backupName(STAMP, 1), backupName(STAMP, 1))).toBe(0);
  });

  describe('nextBackupName', () => {
    it('uses the current stamp when nothing exists', () => {
      expect(nextBackupName(T, [])).toBe(`vault-${STAMP}.json`);
    });

    it('adds a suffix within the same second', () => {
      expect(nextBackupName(T, [`vault-${STAMP}.json`])).toBe(`vault-${STAMP}-002.json`);
      expect(nextBackupName(T, [`vault-${STAMP}.json`, `vault-${STAMP}-002.json`])).toBe(
        `vault-${STAMP}-003.json`,
      );
    });

    // Implemented behaviour: the counter continues after the highest one in use for the
    // newest stamp, rather than filling the first free gap as the design describes.
    it('continues after the highest counter, not the first free one', () => {
      expect(nextBackupName(T, [`vault-${STAMP}.json`, `vault-${STAMP}-005.json`])).toBe(
        `vault-${STAMP}-006.json`,
      );
    });

    it('ignores older stamps and later times reset the counter', () => {
      expect(nextBackupName(T, ['vault-20261203T090506Z-004.json'])).toBe(`vault-${STAMP}.json`);
    });

    it('never goes backwards when the clock does', () => {
      const future = 'vault-20261203T120000Z.json';
      expect(nextBackupName(T, [future])).toBe('vault-20261203T120000Z-002.json');
      const name = nextBackupName(T, [future]) as string;
      expect(compareBackupNames(name, future)).toBeGreaterThan(0);
    });

    it('ignores names that do not match the grammar', () => {
      expect(
        nextBackupName(T, ['notes.json', 'vault-99999999T999999Z-001.json', 'vault-29990101T000000Z.txt', '.DS_Store']),
      ).toBe(`vault-${STAMP}.json`);
    });

    it('returns null once 999 is taken, and still works at 998', () => {
      expect(nextBackupName(T, [`vault-${STAMP}-998.json`])).toBe(`vault-${STAMP}-999.json`);
      expect(nextBackupName(T, [`vault-${STAMP}-999.json`])).toBeNull();
    });
  });
});
