import { describe, expect, it } from 'vitest';
import { subtleSha256 } from '../src/storage/hash';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import type { FetchLike } from '../src/storage/memory/adapter';

const deps = { dataDir: '_testdata' as const, sha256: subtleSha256, now: () => 1_000 };
const BASE = 'https://app.test/demo/manifest.json';

function stub(routes: Record<string, unknown>, log: string[] = []): FetchLike {
  return async (url) => {
    log.push(url);
    const hit = routes[url];
    if (hit === undefined) return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
    const bytes = typeof hit === 'string' ? new TextEncoder().encode(hit) : new Uint8Array();
    return {
      ok: true,
      status: 200,
      json: async () => (typeof hit === 'string' ? JSON.parse(hit) : hit),
      arrayBuffer: async () => bytes.buffer.slice(0) as ArrayBuffer,
    };
  };
}

describe('MemoryAdapter.fromManifest', () => {
  it('loads listed files and resolves them next to the manifest', async () => {
    const log: string[] = [];
    const fetchFn = stub(
      {
        [BASE]: { files: [{ path: '01 A/x.txt', type: 'text/plain', lastModified: 5 }] },
        'https://app.test/demo/01%20A/x.txt': 'hello',
      },
      log,
    );
    const r = await MemoryAdapter.fromManifest(BASE, fetchFn, deps);
    if (!r.ok) throw new Error(r.error);
    const list = await r.value.listFiles();
    expect(list.ok && list.value.map((f) => [f.path, f.size, f.lastModified, f.type])).toEqual([
      ['01 A/x.txt', 5, 5, 'text/plain'],
    ]);
  });

  it('returns UNSUPPORTED for a cross-origin file, without fetching it', async () => {
    const log: string[] = [];
    const fetchFn = stub({ [BASE]: { files: [{ path: 'https://evil.test/x.txt' }] } }, log);
    const r = await MemoryAdapter.fromManifest(BASE, fetchFn, deps);
    expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(log).toEqual([BASE]);
  });

  it('returns UNSUPPORTED for a relative manifest URL without a base', async () => {
    const r = await MemoryAdapter.fromManifest('manifest.json', stub({}), deps);
    expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
  });

  it('returns NOT_FOUND for a failed manifest, a bad shape and a failed file', async () => {
    expect(await MemoryAdapter.fromManifest(BASE, stub({}), deps)).toEqual({ ok: false, error: 'NOT_FOUND' });
    expect(await MemoryAdapter.fromManifest(BASE, stub({ [BASE]: { files: 3 } }), deps)).toEqual({
      ok: false,
      error: 'NOT_FOUND',
    });
    const missing = stub({ [BASE]: { files: [{ path: 'a.txt' }] } });
    expect(await MemoryAdapter.fromManifest(BASE, missing, deps)).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('makes no fetch at all for a rejected manifest URL', async () => {
    const log: string[] = [];
    const r = await MemoryAdapter.fromManifest('manifest.json', stub({}, log), deps);
    expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(log).toEqual([]);
  });

  it('fetches no file when any entry is cross-origin', async () => {
    const log: string[] = [];
    const fetchFn = stub(
      {
        [BASE]: { files: [{ path: 'ok.txt' }, { path: 'https://evil.test/x.txt' }] },
        'https://app.test/demo/ok.txt': 'ok',
      },
      log,
    );
    const r = await MemoryAdapter.fromManifest(BASE, fetchFn, deps);
    expect(r).toEqual({ ok: false, error: 'UNSUPPORTED' });
    expect(log).toEqual([BASE]);
  });

  it('resolves a relative manifest URL against baseUrl', async () => {
    const log: string[] = [];
    const fetchFn = stub({ [BASE]: { files: [{ path: 'a.txt' }] }, 'https://app.test/demo/a.txt': 'abc' }, log);
    const r = await MemoryAdapter.fromManifest('manifest.json', fetchFn, { ...deps, baseUrl: BASE });
    if (!r.ok) throw new Error(r.error);
    expect(log).toEqual([BASE, 'https://app.test/demo/a.txt']);
    const list = await r.value.listFiles();
    expect(list.ok && list.value.map((f) => f.size)).toEqual([3]);
  });

  it('returns NOT_FOUND for a manifest that is not valid JSON', async () => {
    const fetchFn: FetchLike = async () => ({
      ok: true,
      status: 200,
      json: async () => JSON.parse('{nope'),
      arrayBuffer: async () => new ArrayBuffer(0),
    });
    expect(await MemoryAdapter.fromManifest(BASE, fetchFn, deps)).toEqual({ ok: false, error: 'NOT_FOUND' });
  });

  it('returns NOT_FOUND for entries that are not objects with a string path', async () => {
    for (const files of [[1], [{}], [{ path: 5 }], null]) {
      const r = await MemoryAdapter.fromManifest(BASE, stub({ [BASE]: { files } }), deps);
      expect(r).toEqual({ ok: false, error: 'NOT_FOUND' });
    }
  });

  it('returns NOT_FOUND when fetchFn throws', async () => {
    const r = await MemoryAdapter.fromManifest(
      BASE,
      async () => {
        throw new Error('offline');
      },
      deps,
    );
    expect(r).toEqual({ ok: false, error: 'NOT_FOUND' });
  });
});
