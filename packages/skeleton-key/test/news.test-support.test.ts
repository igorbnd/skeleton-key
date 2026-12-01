import { describe, expect, it } from 'vitest';
import { isNewsFetchGuardInstalled, setFetchFake } from './support/news-fetch-guard';
import { createKvFake, fakeSleep, fixedNow } from './support/kv-fake';

describe('news test support', () => {
  it('guard is installed by the Vitest setup and rejects an unmocked fetch with NETWORK_FORBIDDEN', async () => {
    expect(isNewsFetchGuardInstalled()).toBe(true);
    await expect(fetch('https://example.invalid/x')).rejects.toMatchObject({ code: 'NETWORK_FORBIDDEN' });
  });

  it('guard lets an injected fake satisfy the call', async () => {
    setFetchFake(async () => new Response('ok'));
    expect(await (await fetch('https://example.invalid/x')).text()).toBe('ok');
  });

  it('KV_Fake round-trips and lists by prefix', async () => {
    const kv = createKvFake();
    expect(await kv.get('news:GB')).toBeNull();
    await kv.put('news:GB', '{"a":1}');
    await kv.put('other', 'x');
    expect(await kv.get('news:GB')).toBe('{"a":1}');
    expect((await kv.list({ prefix: 'news:' })).keys).toEqual([{ name: 'news:GB' }]);
  });

  it('KV_Fake injected failure throws per operation and can be cleared', async () => {
    const kv = createKvFake({ k: 'v' });
    kv.failOn('put');
    await expect(kv.put('k', 'w')).rejects.toThrow('KV_FAILURE');
    expect(await kv.get('k')).toBe('v');
    kv.clearFailure('put');
    await kv.put('k', 'w');
    expect(await kv.get('k')).toBe('w');
  });

  it('fakeSleep records delays and fixedNow is constant', async () => {
    const s = fakeSleep();
    await s.sleep(1000);
    await s.sleep(250);
    expect(s.delays).toEqual([1000, 250]);
    expect(fixedNow(5)()).toBe(5);
  });
});
