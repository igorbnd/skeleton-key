import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { createPreviewCache } from '../src/ui/preview/cache';
import { numRuns } from './arbitraries';

type Cmd =
  | { op: 'get'; key: string }
  | { op: 'put'; key: string; reuse: boolean }
  | { op: 'clear' };

const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const arbKey = fc.constantFrom(...keys);
const arbCmd: fc.Arbitrary<Cmd> = fc.oneof(
  { weight: 4, arbitrary: arbKey.map((key): Cmd => ({ op: 'get', key })) },
  {
    weight: 6,
    arbitrary: fc.record({ key: arbKey, reuse: fc.boolean() }).map(({ key, reuse }): Cmd => ({ op: 'put', key, reuse })),
  },
  { weight: 1, arbitrary: fc.constant<Cmd>({ op: 'clear' }) },
);
// Capacity 20 needs more distinct keys than `keys` offers, so it is covered with a wide key set below.
const arbSmall = fc.record({ capacity: fc.constantFrom(1, 2, 3, 5), cmds: fc.array(arbCmd, { maxLength: 80 }) });

function run(capacity: number, cmds: Cmd[], keyOf: (k: string) => string): void {
  const revoked: string[] = [];
  const cache = createPreviewCache(capacity, (u) => revoked.push(u));
  const model: { key: string; url: string }[] = []; // least recently used first
  const expectedRevoked: string[] = [];
  const everLive = new Set<string>();
  let n = 0;
  for (const c of cmds) {
    const key = c.op === 'clear' ? '' : keyOf(c.key);
    if (c.op === 'get') {
      const hit = cache.get(key);
      const i = model.findIndex((m) => m.key === key);
      if (i < 0) expect(hit).toBeUndefined();
      else {
        const [m] = model.splice(i, 1);
        model.push(m!);
        expect(hit?.blobUrl).toBe(m!.url);
      }
    } else if (c.op === 'put') {
      const i = model.findIndex((m) => m.key === key);
      let url = `blob:u${n++}`;
      if (i >= 0) {
        const [old] = model.splice(i, 1);
        if (c.reuse) url = old!.url;
        else expectedRevoked.push(old!.url);
      }
      model.push({ key, url });
      everLive.add(url);
      cache.put(key, { blobUrl: url });
      while (model.length > capacity) expectedRevoked.push(model.shift()!.url);
    } else {
      cache.clear();
      for (const m of model) expectedRevoked.push(m.url);
      model.length = 0;
    }
    // bounded, live entries never revoked, revoke log matches model, at most once
    expect(model.length).toBeLessThanOrEqual(capacity);
    expect(revoked).toEqual(expectedRevoked);
    expect(new Set(revoked).size).toBe(revoked.length);
    const liveUrls = new Set(model.map((m) => m.url));
    for (const u of revoked) expect(liveUrls.has(u)).toBe(false);
  }
  // recency order: draining via gets in model order must all hit; then clear revokes everything once
  for (const m of model) expect(cache.get(m.key)?.blobUrl).toBe(m.url);
  cache.clear();
  expect(new Set(revoked).size).toBe(revoked.length);
  expect(new Set(revoked)).toEqual(everLive);
}

describe('preview cache', () => {
  it('ui-P44 preview-cache: bounded, recency-ordered, each URL revoked exactly once', () => {
    // **Validates: Requirements 14.6, 14.7, 14.8**
    fc.assert(fc.property(arbSmall, ({ capacity, cmds }) => run(capacity, cmds, (k) => k)), { numRuns });
  });

  it('ui-P44 preview-cache: capacity 20 evicts the least recently used on the 21st put', () => {
    // **Validates: Requirements 14.6, 14.7, 14.8**
    const wide = fc.constantFrom(...Array.from({ length: 30 }, (_, i) => `k${i}`));
    const cmd: fc.Arbitrary<Cmd> = fc.oneof(
      { weight: 3, arbitrary: wide.map((key): Cmd => ({ op: 'get', key })) },
      { weight: 6, arbitrary: fc.record({ key: wide, reuse: fc.boolean() }).map(({ key, reuse }): Cmd => ({ op: 'put', key, reuse })) },
      { weight: 1, arbitrary: fc.constant<Cmd>({ op: 'clear' }) },
    );
    fc.assert(fc.property(fc.array(cmd, { maxLength: 150 }), (cmds) => run(20, cmds, (k) => k)), { numRuns });
  });
});
