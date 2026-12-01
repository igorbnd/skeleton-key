import type { KVNamespace } from '../../src/news/cf-types';

export type KvOp = 'get' | 'put' | 'list';

export interface KvFake extends KVNamespace {
  list(opts?: { prefix?: string }): Promise<{ keys: { name: string }[] }>;
  /** Make every later call of `op` reject with `error` until `clearFailure`. */
  failOn(op: KvOp, error?: unknown): void;
  clearFailure(op?: KvOp): void;
  /** Direct view of the stored entries, for assertions. */
  readonly store: ReadonlyMap<string, string>;
  readonly calls: readonly { op: KvOp; key?: string }[];
}

/** In-memory KV with an injectable throw per operation. */
export function createKvFake(initial: Record<string, string> = {}): KvFake {
  const data = new Map<string, string>(Object.entries(initial));
  const failures = new Map<KvOp, unknown>();
  const calls: { op: KvOp; key?: string }[] = [];
  const check = (op: KvOp): void => {
    if (failures.has(op)) throw failures.get(op);
  };
  return {
    async get(key) {
      calls.push({ op: 'get', key });
      check('get');
      return data.get(key) ?? null;
    },
    async put(key, value) {
      calls.push({ op: 'put', key });
      check('put');
      data.set(key, value);
    },
    async list(opts) {
      calls.push({ op: 'list' });
      check('list');
      const prefix = opts?.prefix ?? '';
      return { keys: [...data.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })) };
    },
    failOn(op, error = new Error('KV_FAILURE')) {
      failures.set(op, error);
    },
    clearFailure(op) {
      if (op === undefined) failures.clear();
      else failures.delete(op);
    },
    store: data,
    calls,
  };
}

/** A clock that never reads real time. */
export function fixedNow(ms = 1_700_000_000_000): () => number {
  return () => ms;
}

export interface FakeSleep {
  sleep: (ms: number) => Promise<void>;
  /** Delays requested so far, in order. */
  readonly delays: readonly number[];
}

/** A `sleep` that resolves at once and records the requested delays. */
export function fakeSleep(): FakeSleep {
  const delays: number[] = [];
  return {
    sleep: async (ms) => {
      delays.push(ms);
    },
    delays,
  };
}
