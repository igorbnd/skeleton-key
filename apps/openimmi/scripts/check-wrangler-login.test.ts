import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkDeploy, newsNamespaceId, type WranglerRun } from './check-wrangler-login';

const cfg = (id: string) => `{ "kv_namespaces": [{ "binding": "NEWS", "id": "${id}" }] }`;
const ok: WranglerRun = { status: 0, output: 'You are logged in' };

describe('deploy guard', () => {
  it('returns WRANGLER_NOT_LOGGED_IN when whoami fails, without reading config', () => {
    for (const run of [
      { status: 1, output: '' },
      { status: 0, output: 'You are not authenticated' },
    ]) {
      let read = false;
      const code = checkDeploy({
        runWrangler: () => run,
        readConfig: () => ((read = true), cfg('abc')),
      });
      expect(code).toBe('WRANGLER_NOT_LOGGED_IN');
      expect(read).toBe(false);
    }
  });

  it('returns KV_NAMESPACE_MISSING for the placeholder, an empty id or no NEWS binding', () => {
    for (const text of [cfg('REPLACE_WITH_KV_NAMESPACE_ID'), cfg(''), '{ "kv_namespaces": [] }', 'not json']) {
      expect(checkDeploy({ runWrangler: () => ok, readConfig: () => text })).toBe('KV_NAMESPACE_MISSING');
    }
  });

  it('passes with a real namespace id and calls only whoami', () => {
    const calls: string[][] = [];
    const code = checkDeploy({
      runWrangler: (a) => (calls.push(a), ok),
      readConfig: () => cfg('0123456789abcdef0123456789abcdef'),
    });
    expect(code).toBeNull();
    expect(calls).toEqual([['whoami']]);
  });

  it('reads the NEWS id from the committed wrangler.jsonc', () => {
    const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
    expect(newsNamespaceId(text)).not.toBeNull();
  });
});
