import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Deviation 4 (design.md): a scripts-only import of the kit harness, so the CSP string has one source.
import { STYLE_HASH, buildCsp } from '../../../packages/skeleton-key/harness/csp';

// Requirements 12.1 to 12.7, 12.9. Writes public/_headers from the harness CSP. Run after check-style-hash.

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

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', '_headers');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, buildHeaders());
  process.stdout.write('headers written\n');
}
