import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkDeploy, newsNamespaceId } from './check-wrangler-login';

// Guard logic is tested in scripts/check-deploy.test.ts (shared). This checks the wiring to this app's config.
describe('openimmi deploy guard wrapper', () => {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');

  it('reads a real NEWS id from the committed wrangler.jsonc', () => {
    expect(newsNamespaceId(text)).not.toBeNull();
  });

  it('passes for the committed config when logged in', () => {
    expect(checkDeploy({ runWrangler: () => ({ status: 0, output: 'ok' }), readConfig: () => text })).toBeNull();
  });
});
