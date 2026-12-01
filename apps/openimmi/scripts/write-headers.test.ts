import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildHeaders } from './write-headers';

// Requirements 12.1 to 12.5, 12.9.
describe('write-headers', () => {
  const text = buildHeaders();

  it('applies to every path and carries the baseline headers', () => {
    expect(text.startsWith('/*\n')).toBe(true);
    expect(text).toContain("connect-src 'self'");
    expect(text).toMatch(/style-src-elem 'self' 'sha256-[A-Za-z0-9+/=]+'/);
    expect(text).toContain('Referrer-Policy: no-referrer');
    expect(text).toContain('Permissions-Policy: camera=()');
    expect(text).toContain('X-Content-Type-Options: nosniff');
    expect(text).toContain('Cross-Origin-Opener-Policy: same-origin');
  });

  it('allows no third-party origin', () => {
    expect(text).not.toMatch(/https?:/);
  });

  it('matches the committed public/_headers', () => {
    const committed = readFileSync(join(import.meta.dirname, '..', 'public', '_headers'), 'utf8');
    expect(committed).toBe(text);
  });
});
