import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkStyleHash } from '../../../scripts/check-style-hash';
import { buildHeaders } from '../scripts/write-headers';

// Requirements 12.1 to 12.5, 12.7. Complements scripts/write-headers.test.ts (baseline headers, committed file match).
const installedHash = checkStyleHash().hash ?? '';
const committed = readFileSync(join(import.meta.dirname, '..', 'public', '_headers'), 'utf8');
const csp = (committed.split('\n').find((l) => l.includes('Content-Security-Policy:')) ?? '').split('Content-Security-Policy:')[1] ?? '';
const directives = new Map(
  csp
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => [d.split(/\s+/)[0] ?? '', d.split(/\s+/).slice(1)] as const),
);

describe('public/_headers CSP', () => {
  it('has the required directives', () => {
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('connect-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).toContain("'self'");
    expect(directives.get('script-src')).toContain("'wasm-unsafe-eval'");
    expect(directives.get('worker-src')).toEqual(["'self'"]);
    expect(directives.get('object-src')).toEqual(["'none'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'none'"]);
    expect(directives.get('form-action')).toEqual(["'none'"]);
    expect(directives.get('style-src')).toEqual(["'self'"]);
  });

  it('allows no unsafe-eval, unsafe-inline, or http(s) origin', () => {
    expect(csp).not.toMatch(/'unsafe-eval'/);
    expect(csp).not.toMatch(/'unsafe-inline'/);
    expect(committed).not.toMatch(/https?:/);
  });

  it('pins exactly the current Style_Hash for style-src-elem', () => {
    expect(directives.get('style-src-elem')).toEqual(["'self'", `'${installedHash}'`]);
    expect(buildHeaders()).toBe(committed);
  });
});

describe('check-style-hash', () => {
  it('passes for the pinned hash against the installed stylesheet', () => {
    expect(checkStyleHash().ok).toBe(true);
  });

  it('reports STYLE_HASH_MISMATCH for a mismatched hash', () => {
    const result = checkStyleHash('sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('STYLE_HASH_MISMATCH');
      expect(result.message).toContain('STYLE_HASH_MISMATCH');
    }
  });
});
