import { describe, expect, it } from 'vitest';
import {
  ALL_STORAGE_ERRORS,
  errorCode,
  mapDomError,
  storageErrorKey,
  type SessionError,
} from '../src/storage/errors';
import { mapLimit, type PoolStats } from '../src/storage/pool';
import { subtleSha256, toHex } from '../src/storage/hash';

const e = (name: string) => ({ name, message: 'secret-file-name.pdf' });

describe('mapDomError', () => {
  it.each([
    ['NotAllowedError', 'read', 'prompt', 'PERMISSION_PROMPT_NEEDED'],
    ['NotAllowedError', 'write', 'denied', 'PERMISSION_DENIED'],
    ['NotAllowedError', 'read', undefined, 'PERMISSION_DENIED'],
    ['NotAllowedError', 'pick', undefined, 'BLOCKED_FOLDER'],
    ['SecurityError', 'write', undefined, 'PERMISSION_DENIED'],
    ['SecurityError', 'pick', undefined, 'BLOCKED_FOLDER'],
    ['NotFoundError', 'read', undefined, 'NOT_FOUND'],
    ['NotFoundError', 'pick', undefined, 'NOT_FOUND'],
    ['QuotaExceededError', 'write', undefined, 'QUOTA_EXCEEDED'],
    ['TypeMismatchError', 'write', undefined, 'ALREADY_EXISTS'],
    ['TypeMismatchError', 'pick', undefined, 'UNSUPPORTED'],
    ['AbortError', 'write', undefined, 'WRITE_FAILED'],
    ['AbortError', 'pick', undefined, 'ABORTED'],
    ['TypeError', 'write', undefined, 'WRITE_FAILED'],
    ['TypeError', 'pick', undefined, 'UNSUPPORTED'],
    ['Weird', 'read', undefined, 'NOT_FOUND'],
    ['Weird', 'write', undefined, 'WRITE_FAILED'],
    ['Weird', 'pick', undefined, 'UNSUPPORTED'],
  ] as const)('%s in %s (%s) -> %s', (name, ctx, perm, expected) => {
    expect(mapDomError(e(name), ctx, perm)).toBe(expected);
  });

  it('handles non-object throws', () => {
    expect(mapDomError(undefined, 'write')).toBe('WRITE_FAILED');
    expect(mapDomError('x', 'read')).toBe('NOT_FOUND');
  });
});

describe('storageErrorKey', () => {
  const sessionCodes: SessionError[] = [
    ...ALL_STORAGE_ERRORS,
    'WRONG_APP',
    'NO_CATEGORY',
    'NO_FILES',
    'SESSION_CLOSED',
    { code: 'INVALID_VAULT', cause: 'INVALID_JSON' },
  ];
  it('is total and stable over all codes', () => {
    expect(ALL_STORAGE_ERRORS).toHaveLength(12);
    const keys = sessionCodes.map(storageErrorKey);
    expect(new Set(keys).size).toBe(sessionCodes.length);
    for (const c of sessionCodes) {
      expect(storageErrorKey(c)).toBe(`storage.error.${errorCode(c)}`);
      expect(errorCode(c)).toMatch(/^[A-Z_]+$/);
    }
    expect(storageErrorKey({ code: 'INVALID_VAULT', cause: 'INVALID_SCHEMA', pointer: '/a' })).toBe(
      'storage.error.INVALID_VAULT',
    );
  });
});

describe('mapLimit', () => {
  it('preserves order and respects the limit', async () => {
    const stats: PoolStats = { highWater: 0 };
    const items = Array.from({ length: 30 }, (_, i) => i);
    const out = await mapLimit(
      items,
      8,
      async (n) => {
        await new Promise((r) => setTimeout(r, (30 - n) % 5));
        return n * 2;
      },
      stats,
    );
    expect(out).toEqual(items.map((n) => n * 2));
    expect(stats.highWater).toBeLessThanOrEqual(8);
    expect(stats.highWater).toBeGreaterThan(1);
  });
  it('handles empty input', async () => {
    expect(await mapLimit([], 8, async (x) => x)).toEqual([]);
  });
});

describe('hash', () => {
  it('toHex pads bytes', () => {
    expect(toHex(new Uint8Array([0, 15, 255]))).toBe('000fff');
  });
  it('subtleSha256 matches the known digest of "abc"', async () => {
    expect(await subtleSha256(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
