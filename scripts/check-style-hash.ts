// Fails when the stylesheet that react-remove-scroll injects no longer matches the CSP hash pinned in
// packages/skeleton-key/harness/csp.ts. Run: node scripts/check-style-hash.ts (add --print to show the hash).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STYLE_HASH } from '../packages/skeleton-key/harness/csp.ts';

const kitDir = join(import.meta.dirname, '..', 'packages', 'skeleton-key');
const resolveFrom = (from: string, id: string): string => createRequire(join(from, 'x.js')).resolve(id);

type GetStyles = (
  gap: { left: number; top: number; right: number; gap: number },
  relative: boolean,
  mode: string,
  important: string,
) => string;

function loadGetStyles(): GetStyles | null {
  const dialog = resolveFrom(kitDir, '@radix-ui/react-dialog');
  const removeScroll = resolveFrom(dirname(dialog), 'react-remove-scroll');
  const barEntry = resolveFrom(dirname(removeScroll), 'react-remove-scroll-bar');
  const barDir = join(dirname(barEntry), '..', 'es2015');
  const constants = readFileSync(join(barDir, 'constants.js'), 'utf8').replace(/export /g, '');
  const component = readFileSync(join(barDir, 'component.js'), 'utf8');
  const start = component.indexOf('var getStyles');
  const end = component.indexOf('var getCurrentUseCounter');
  if (start < 0 || end < 0) return null;
  const lock = "var lockAttribute = 'data-scroll-locked';";
  const body = `${constants}\n${lock}\n${component.slice(start, end)}\nreturn getStyles;`;
  return new Function(body)() as GetStyles;
}

export type StyleHashCheck =
  | { ok: true; hash: string }
  | { ok: false; code: string; message: string; hash?: string };

/** Hashes the installed stylesheet and compares it with `pinned` (defaults to the harness STYLE_HASH). */
export function checkStyleHash(pinned: string = STYLE_HASH): StyleHashCheck {
  const getStyles = loadGetStyles();
  if (getStyles === null) {
    return { ok: false, code: 'STYLE_HASH_SOURCE_CHANGED', message: 'STYLE_HASH_SOURCE_CHANGED: cannot locate getStyles' };
  }
  // Default props, no scrollbar gap: the same call RemoveScrollBar makes in a browser with overlay scrollbars.
  const css = getStyles({ left: 0, top: 0, right: 0, gap: 0 }, true, 'margin', '!important');
  const hash = `sha256-${createHash('sha256').update(css).digest('base64')}`;
  if (hash !== pinned) {
    return { ok: false, code: 'STYLE_HASH_MISMATCH', message: `STYLE_HASH_MISMATCH: pinned ${pinned}, installed ${hash}`, hash };
  }
  return { ok: true, hash };
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const result = checkStyleHash();
  if (process.argv.includes('--print') && result.hash !== undefined) process.stdout.write(`${result.hash}\n`);
  if (!result.ok) {
    process.stderr.write(`${result.message}\n`);
    process.exit(1);
  }
  process.stdout.write('style hash ok\n');
}
