import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildHeaders, writeHeadersFile } from './write-headers';

// Requirements 4.1, 4.6, 6.5.
describe('write-headers (shared)', () => {
  const text = buildHeaders();
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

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

  it('writeHeadersFile writes public/_headers into the app directory', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'headers-'));
    dirs.push(dir);
    await writeHeadersFile(dir);
    expect(readFileSync(join(dir, 'public', '_headers'), 'utf8')).toBe(text);
  });
});
