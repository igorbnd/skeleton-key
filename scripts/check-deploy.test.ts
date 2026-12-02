import { describe, expect, it } from 'vitest';
import { checkDeploy, declaresKv, newsNamespaceId, type WranglerRun } from './check-deploy';

// Requirements 4.2, 4.7 to 4.10.
const withKv = (id: string) => `{ "kv_namespaces": [{ "binding": "NEWS", "id": "${id}" }] }`;
const assetsOnly = '{ "name": "glovebox", "assets": { "directory": "./dist" }, "observability": { "enabled": false } }';
const ok: WranglerRun = { status: 0, output: 'You are logged in' };
const run = (config: string) => checkDeploy({ runWrangler: () => ok, readConfig: () => config });

describe('deploy guard', () => {
  it('returns WRANGLER_NOT_LOGGED_IN when whoami fails, without reading config', () => {
    for (const who of [
      { status: 1, output: '' },
      { status: 0, output: 'You are not authenticated' },
    ]) {
      let read = false;
      const code = checkDeploy({ runWrangler: () => who, readConfig: () => ((read = true), withKv('abc')) });
      expect(code).toBe('WRANGLER_NOT_LOGGED_IN');
      expect(read).toBe(false);
    }
  });

  describe('config with a NEWS binding', () => {
    it('returns KV_NAMESPACE_MISSING for the placeholder, an empty id, no entries or an entry without an id', () => {
      for (const text of [
        withKv('REPLACE_WITH_KV_NAMESPACE_ID'),
        withKv(''),
        '{ "kv_namespaces": [] }',
        '{ "kv_namespaces": [{ "binding": "NEWS" }] }',
        'not json',
      ]) {
        expect(run(text)).toBe('KV_NAMESPACE_MISSING');
      }
    });

    it('passes with a real id and calls only whoami', () => {
      const calls: string[][] = [];
      const code = checkDeploy({
        runWrangler: (a) => (calls.push(a), ok),
        readConfig: () => withKv('0123456789abcdef0123456789abcdef'),
      });
      expect(code).toBeNull();
      expect(calls).toEqual([['whoami']]);
    });
  });

  describe('config without kv_namespaces', () => {
    it('skips the KV check and passes', () => {
      expect(declaresKv(assetsOnly)).toBe(false);
      expect(run(assetsOnly)).toBeNull();
    });

    it('still stops on WRANGLER_NOT_LOGGED_IN', () => {
      const code = checkDeploy({ runWrangler: () => ({ status: 1, output: '' }), readConfig: () => assetsOnly });
      expect(code).toBe('WRANGLER_NOT_LOGGED_IN');
    });
  });

  it('newsNamespaceId reads the NEWS id and ignores full-line comments', () => {
    expect(newsNamespaceId(`// note\n${withKv('abc')}`)).toBe('abc');
    expect(newsNamespaceId(assetsOnly)).toBeNull();
  });
});
