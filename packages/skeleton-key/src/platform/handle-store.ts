// Remembered folder handle and small preferences (Req 11). Only a handle, its display name,
// a timestamp and primitive preference values are ever stored. Never documents, metadata or paths.
import { err, ok } from '../core';
import type { Result } from '../core';
import type { StorageError } from '../storage/errors';

export interface HandleRecord {
  handle: unknown;
  displayName: string;
  lastOpenedAt: number;
}

/** Structural subset of the IndexedDB surface used here, so no DOM lib is needed and tests can inject `fake-indexeddb`. */
export interface IDBRequestLike<T = unknown> {
  result: T;
  error: unknown;
  onsuccess: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}
export interface IDBOpenRequestLike extends IDBRequestLike<IDBDatabaseLike> {
  onupgradeneeded: ((ev: unknown) => void) | null;
  onblocked: ((ev: unknown) => void) | null;
}
export interface IDBCursorLike {
  key: unknown;
  delete(): unknown;
  continue(): void;
}
export interface IDBObjectStoreLike {
  put(value: unknown, key?: string): IDBRequestLike;
  get(key: string): IDBRequestLike;
  delete(key: string): IDBRequestLike;
  openCursor(): IDBRequestLike<IDBCursorLike | null>;
}
export interface IDBTransactionLike {
  oncomplete: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onabort: ((ev: unknown) => void) | null;
  objectStore(name: string): IDBObjectStoreLike;
}
export interface IDBDatabaseLike {
  createObjectStore(name: string): unknown;
  transaction(stores: string | string[], mode: 'readonly' | 'readwrite'): IDBTransactionLike;
  close(): void;
}
export interface IDBFactoryLike {
  open(name: string, version?: number): IDBOpenRequestLike;
}

export interface HandleStoreDeps {
  indexedDB: IDBFactoryLike;
  now: () => number;
}

export interface HandleStore {
  saveHandle(
    appId: string,
    r: { handle: unknown; displayName: string },
  ): Promise<Result<void, StorageError>>;
  loadHandle(appId: string): Promise<Result<HandleRecord | null, StorageError>>;
  getPreference(appId: string, key: string): Promise<Result<unknown | null, StorageError>>;
  setPreference(
    appId: string,
    key: string,
    value: string | number | boolean,
  ): Promise<Result<void, StorageError>>;
  forget(appId: string): Promise<Result<void, StorageError>>;
}

export const DB_NAME = 'skeleton-key';
const DB_VERSION = 1;
const HANDLES = 'handles';
const PREFERENCES = 'preferences';

const prefKey = (appId: string, key: string): string => `${appId}:${key}`;

function openDb(factory: IDBFactoryLike): Promise<IDBDatabaseLike | null> {
  return new Promise((resolve) => {
    try {
      const req = factory.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        try {
          db.createObjectStore(HANDLES);
          db.createObjectStore(PREFERENCES);
        } catch {
          // Stores already exist. The open result below decides success.
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Runs `body` inside one transaction. Resolves with `body`'s value once the transaction completes,
 * or with `null` on any failure. Never throws.
 */
async function withTx<T>(
  factory: IDBFactoryLike,
  stores: string[],
  mode: 'readonly' | 'readwrite',
  body: (tx: IDBTransactionLike) => () => T,
): Promise<{ value: T } | 'OPEN_FAILED' | 'TX_FAILED'> {
  const db = await openDb(factory);
  if (!db) return 'OPEN_FAILED';
  try {
    return await new Promise<{ value: T } | 'TX_FAILED'>((resolve) => {
      try {
        const tx = db.transaction(stores, mode);
        const read = body(tx);
        tx.oncomplete = () => {
          try {
            resolve({ value: read() });
          } catch {
            resolve('TX_FAILED');
          }
        };
        tx.onerror = () => resolve('TX_FAILED');
        tx.onabort = () => resolve('TX_FAILED');
      } catch {
        resolve('TX_FAILED');
      }
    });
  } finally {
    try {
      db.close();
    } catch {
      // Closing a dead connection is not an error worth reporting.
    }
  }
}

const isRecord = (v: unknown): v is HandleRecord =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as HandleRecord).displayName === 'string' &&
  typeof (v as HandleRecord).lastOpenedAt === 'number';

export function createHandleStore(deps: HandleStoreDeps): HandleStore {
  const { indexedDB, now } = deps;

  const writeFail = (_r: 'OPEN_FAILED' | 'TX_FAILED'): Result<never, StorageError> =>
    err('WRITE_FAILED');
  const readFail = (): Result<never, StorageError> => err('NOT_FOUND');

  return {
    async saveHandle(appId, r) {
      // Exactly three fields, nothing else (Req 11.2, 11.3).
      const record: HandleRecord = {
        handle: r.handle,
        displayName: r.displayName,
        lastOpenedAt: now(),
      };
      const res = await withTx(indexedDB, [HANDLES], 'readwrite', (tx) => {
        tx.objectStore(HANDLES).put(record, appId);
        return () => undefined;
      });
      return typeof res === 'string' ? writeFail(res) : ok(undefined);
    },

    async loadHandle(appId) {
      const res = await withTx(indexedDB, [HANDLES], 'readonly', (tx) => {
        const req = tx.objectStore(HANDLES).get(appId);
        return () => req.result;
      });
      if (typeof res === 'string') return readFail();
      return ok(isRecord(res.value) ? res.value : null);
    },

    async getPreference(appId, key) {
      const res = await withTx(indexedDB, [PREFERENCES], 'readonly', (tx) => {
        const req = tx.objectStore(PREFERENCES).get(prefKey(appId, key));
        return () => req.result;
      });
      if (typeof res === 'string') return readFail();
      return ok(res.value === undefined ? null : res.value);
    },

    async setPreference(appId, key, value) {
      const t = typeof value;
      if (t !== 'string' && t !== 'number' && t !== 'boolean') return err('UNSUPPORTED');
      const res = await withTx(indexedDB, [PREFERENCES], 'readwrite', (tx) => {
        tx.objectStore(PREFERENCES).put(value, prefKey(appId, key));
        return () => undefined;
      });
      return typeof res === 'string' ? writeFail(res) : ok(undefined);
    },

    async forget(appId) {
      const prefix = `${appId}:`;
      const res = await withTx(indexedDB, [HANDLES, PREFERENCES], 'readwrite', (tx) => {
        tx.objectStore(HANDLES).delete(appId);
        const cursorReq = tx.objectStore(PREFERENCES).openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) cursor.delete();
          cursor.continue();
        };
        return () => undefined;
      });
      return typeof res === 'string' ? writeFail(res) : ok(undefined);
    },
  };
}

/** Structural subset of the environment needed to request persistent storage. */
export interface PersistEnv {
  storage?: { persist?: () => Promise<boolean> };
}

let persistRequested = false;

/** Calls `env.storage.persist()` at most once per page load and ignores the answer (Req 11.7). */
export async function persistOnce(env: PersistEnv): Promise<void> {
  if (persistRequested) return;
  persistRequested = true;
  try {
    await env.storage?.persist?.();
  } catch {
    // The answer is advisory. A failure changes nothing.
  }
}

/** Test hook: lets unit tests exercise the once-only guard repeatedly. */
export function resetPersistOnceForTests(): void {
  persistRequested = false;
}
