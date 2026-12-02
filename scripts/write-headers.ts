import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// A scripts-only import of the kit harness, so the CSP string has one source.
import { STYLE_HASH, buildCsp } from '../packages/skeleton-key/harness/csp.ts';
import { checkStyleHash } from './check-style-hash.ts';

// Writes <appDir>/public/_headers from the harness CSP. Shared by every app's thin write-headers wrapper.

export function buildHeaders(styleHash: string = STYLE_HASH): string {
  return [
    '/*',
    `  Content-Security-Policy: ${buildCsp(styleHash)}`,
    '  Referrer-Policy: no-referrer',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    '  X-Content-Type-Options: nosniff',
    '  Cross-Origin-Opener-Policy: same-origin',
    '',
  ].join('\n');
}

/** Runs the style-hash check first, then writes the file. Throws an Error whose message starts with the code. */
export async function writeHeadersFile(appDir: string): Promise<void> {
  const check = checkStyleHash();
  if (!check.ok) throw new Error(check.message);
  const dir = join(appDir, 'public');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '_headers'), buildHeaders());
}

/** CLI body for an app wrapper: prints the error code and exits 1 on failure. */
export async function runWriteHeaders(appDir: string): Promise<void> {
  try {
    await writeHeadersFile(appDir);
    process.stdout.write('headers written\n');
  } catch (e) {
    process.stderr.write(`${e instanceof Error ? e.message : 'WRITE_HEADERS_FAILED'}\n`);
    process.exit(1);
  }
}
