export interface PoolStats {
  /** Highest number of calls that ran at the same time. */
  highWater: number;
}

/** Runs `fn` over `items` with at most `limit` calls in flight. Output order matches input order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
  stats?: PoolStats,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  const workers = Math.max(1, Math.min(Math.floor(limit) || 1, items.length));
  let next = 0;
  let active = 0;
  const run = async (): Promise<void> => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      active++;
      if (stats && active > stats.highWater) stats.highWater = active;
      try {
        results[i] = await fn(items[i] as T, i);
      } finally {
        active--;
      }
    }
  };
  await Promise.all(Array.from({ length: workers }, run));
  return results;
}
