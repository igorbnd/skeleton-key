import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  DB_NAME,
  createHandleStore,
  persistOnce,
  resetPersistOnceForTests,
} from '../src/platform/handle-store.js';
import type { IDBFactoryLike, IDBOpenRequestLike } from '../src/platform/handle-store.js';

type Factory = InstanceType<typeof IDBFactory>;
const newFactory = (): Factory => new IDBFactory();
const asLike = (f: Factory): IDBFactoryLike => f as unknown as IDBFactoryLike;

/** Reads every raw entry of one object store, bypassing the store under test. */
function rawEntries(f: Factory, store: string): Promise<Array<[unknown, unknown]>> {
  return new Promise((resolve, reject) => {
    const open = f.open(DB_NAME, 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const out: Array<[unknown, unknown]> = [];
      const cur = db.transaction(store, 'readonly').objectStore(store).openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) {
          out.push([c.key, c.value]);
          c.continue();
        } else {
          db.close();
          resolve(out);
        }
      };
      cur.onerror = () => reject(cur.error);
    };
  });
}

describe('handle store', () => {
  let factory: Factory;
  let clock: number;
  const make = () => createHandleStore({ indexedDB: asLike(factory), now: () => clock });
  beforeEach(() => {
    factory = newFactory();
    clock = 1_700_000_000_000;
  });

  it('loadHandle returns ok(null) when nothing is stored', async () => {
    expect(await make().loadHandle('app')).toEqual({ ok: true, value: null });
  });

  it('round-trips a handle with lastOpenedAt from the injected clock', async () => {
    const store = make();
    const handle = { kind: 'directory', name: 'Docs' };
    expect((await store.saveHandle('app', { handle, displayName: 'Docs' })).ok).toBe(true);
    expect(await store.loadHandle('app')).toEqual({
      ok: true,
      value: { handle, displayName: 'Docs', lastOpenedAt: 1_700_000_000_000 },
    });
    clock = 1_700_000_005_000;
    await store.saveHandle('app', { handle, displayName: 'Docs' });
    const again = await store.loadHandle('app');
    expect(again.ok && again.value?.lastOpenedAt).toBe(1_700_000_005_000);
  });

  it('stores exactly three fields under the app id in the handles store', async () => {
    await make().saveHandle('app', { handle: { h: 1 }, displayName: 'Folder' });
    const rows = await rawEntries(factory, 'handles');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.[0]).toBe('app');
    expect(Object.keys(rows[0]?.[1] as object).sort()).toEqual(['displayName', 'handle', 'lastOpenedAt']);
    expect(await rawEntries(factory, 'preferences')).toEqual([]);
  });

  it('keeps handles of different apps apart', async () => {
    const store = make();
    await store.saveHandle('a', { handle: 1, displayName: 'A' });
    await store.saveHandle('b', { handle: 2, displayName: 'B' });
    const a = await store.loadHandle('a');
    const b = await store.loadHandle('b');
    expect(a.ok && a.value?.displayName).toBe('A');
    expect(b.ok && b.value?.displayName).toBe('B');
  });

  it('round-trips string, number and boolean preferences; missing is ok(null)', async () => {
    const store = make();
    expect(await store.getPreference('app', 'country')).toEqual({ ok: true, value: null });
    await store.setPreference('app', 'country', 'GB');
    await store.setPreference('app', 'size', 3);
    await store.setPreference('app', 'flag', false);
    expect(await store.getPreference('app', 'country')).toEqual({ ok: true, value: 'GB' });
    expect(await store.getPreference('app', 'size')).toEqual({ ok: true, value: 3 });
    expect(await store.getPreference('app', 'flag')).toEqual({ ok: true, value: false });
  });

  it('rejects preference values of other types with UNSUPPORTED and stores nothing', async () => {
    const store = make();
    const bad: unknown[] = [{ a: 1 }, [1], null, undefined, 10n];
    for (const v of bad) {
      const r = await store.setPreference('app', 'k', v as never);
      expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
    }
    expect(await store.getPreference('app', 'k')).toEqual({ ok: true, value: null });
  });

  it('forget removes the handle and that app\'s preferences only', async () => {
    const store = make();
    await store.saveHandle('app', { handle: 1, displayName: 'A' });
    await store.saveHandle('other', { handle: 2, displayName: 'B' });
    await store.setPreference('app', 'x', 'one');
    await store.setPreference('app', 'y', 2);
    await store.setPreference('other', 'x', 'keep');
    expect((await store.forget('app')).ok).toBe(true);
    expect(await store.loadHandle('app')).toEqual({ ok: true, value: null });
    expect(await store.getPreference('app', 'x')).toEqual({ ok: true, value: null });
    expect(await store.getPreference('app', 'y')).toEqual({ ok: true, value: null });
    const kept = await store.loadHandle('other');
    expect(kept.ok && kept.value?.displayName).toBe('B');
    expect(await store.getPreference('other', 'x')).toEqual({ ok: true, value: 'keep' });
  });

  it('forget does not remove preferences of an app whose id extends another id', async () => {
    const store = make();
    await store.setPreference('app', 'x', 1);
    await store.setPreference('app2', 'x', 2);
    await store.forget('app');
    expect(await store.getPreference('app2', 'x')).toEqual({ ok: true, value: 2 });
  });

  it('forget on an empty database succeeds', async () => {
    expect((await make().forget('app')).ok).toBe(true);
  });
});

describe('handle store failures', () => {
  const throwing: IDBFactoryLike = {
    open() {
      throw new Error('boom');
    },
  };
  const failing: IDBFactoryLike = {
    open() {
      const req = { result: undefined, error: 'x', onsuccess: null, onerror: null } as unknown as IDBOpenRequestLike;
      setTimeout(() => req.onerror?.({}), 0);
      return req;
    },
  };
  const blocked: IDBFactoryLike = {
    open() {
      const req = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null } as unknown as IDBOpenRequestLike;
      setTimeout(() => req.onblocked?.({}), 0);
      return req;
    },
  };

  for (const [name, f] of [
    ['open throws', throwing],
    ['open errors', failing],
    ['open is blocked', blocked],
  ] as const) {
    it(`${name}: writes return WRITE_FAILED, reads NOT_FOUND, nothing throws`, async () => {
      const s = createHandleStore({ indexedDB: f, now: () => 1 });
      expect(await s.saveHandle('a', { handle: 1, displayName: 'A' })).toEqual({ ok: false, error: 'WRITE_FAILED' });
      expect(await s.setPreference('a', 'k', 'v')).toEqual({ ok: false, error: 'WRITE_FAILED' });
      expect(await s.forget('a')).toEqual({ ok: false, error: 'WRITE_FAILED' });
      expect(await s.loadHandle('a')).toEqual({ ok: false, error: 'NOT_FOUND' });
      expect(await s.getPreference('a', 'k')).toEqual({ ok: false, error: 'NOT_FOUND' });
    });
  }

  it('a handle that cannot be structured-cloned returns WRITE_FAILED', async () => {
    const s = createHandleStore({ indexedDB: asLike(newFactory()), now: () => 1 });
    const r = await s.saveHandle('a', { handle: () => 1, displayName: 'A' });
    expect(r).toEqual({ ok: false, error: 'WRITE_FAILED' });
  });
});

describe('persistOnce', () => {
  beforeEach(() => resetPersistOnceForTests());

  it('calls persist once across repeated calls and ignores a false answer', async () => {
    let calls = 0;
    const env = {
      storage: {
        persist: async () => {
          calls += 1;
          return false;
        },
      },
    };
    await persistOnce(env);
    await persistOnce(env);
    expect(calls).toBe(1);
  });

  it('ignores a rejecting persist and a missing storage API', async () => {
    await expect(
      persistOnce({ storage: { persist: () => Promise.reject(new Error('no')) } }),
    ).resolves.toBeUndefined();
    resetPersistOnceForTests();
    await expect(persistOnce({})).resolves.toBeUndefined();
  });
});
