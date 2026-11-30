export type FileKind = 'pdf' | 'image' | 'heic' | 'text' | 'other';

const HEIC_BRANDS = new Set(['ftypheic', 'ftypheix', 'ftypmif1', 'ftypmsf1']);
const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const MAX_NAME_BYTES = 255;
const MAX_EXTENSION_BYTES = 32;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

const encoder = new TextEncoder();
const byteLength = (s: string): number => encoder.encode(s).length;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((b, i) => bytes[offset + i] === b);
}

function ascii(bytes: Uint8Array, from: number, to: number): string {
  let s = '';
  for (let i = from; i < to; i++) s += String.fromCharCode(bytes[i] ?? 0);
  return s;
}

/** Decide a file's kind from its first bytes, falling back to the extension. Never throws. */
export function classifyFile(name: string, firstBytes: Uint8Array): FileKind {
  if (firstBytes.length >= 12 && HEIC_BRANDS.has(ascii(firstBytes, 4, 12))) return 'heic';
  if (startsWith(firstBytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (
    startsWith(firstBytes, [0x89, 0x50, 0x4e, 0x47]) ||
    startsWith(firstBytes, [0xff, 0xd8, 0xff]) ||
    startsWith(firstBytes, [0x47, 0x49, 0x46, 0x38]) ||
    (startsWith(firstBytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(firstBytes, [0x57, 0x45, 0x42, 0x50], 8))
  ) {
    return 'image';
  }
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  if (ext === 'pdf') return 'pdf';
  if (IMAGE_EXTENSIONS.has(ext)) return 'image';
  if (ext === 'txt' || ext === 'md') return 'text';
  return 'other';
}

/** Cut `s` on a code point boundary to at most `maxBytes` UTF-8 bytes. */
function truncateBytes(s: string, maxBytes: number): string {
  let out = '';
  let used = 0;
  for (const ch of s) {
    const n = byteLength(ch);
    if (used + n > maxBytes) break;
    out += ch;
    used += n;
  }
  return out;
}

const trimEnd = (s: string): string => s.replace(/[. ]+$/, '');

/** Split at the last dot into stem and extension. A leading-dot name or an oversized extension has none. */
function splitName(name: string): { stem: string; ext: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { stem: name, ext: '' };
  const ext = name.slice(dot + 1);
  const stem = name.slice(0, dot);
  // Ambiguous splits (empty or oversized extension, or a stem ending in a dot or space) keep the whole name as the stem.
  if (ext === '' || /[. ]$/.test(ext) || /[. ]$/.test(stem) || byteLength(ext) > MAX_EXTENSION_BYTES) {
    return { stem: name, ext: '' };
  }
  return { stem, ext };
}

/** Make a name valid on Windows, macOS and Linux, at most 255 UTF-8 bytes. Idempotent. */
export function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_');
  const parts = splitName(trimEnd(cleaned));
  const ext = parts.ext;
  const budget = MAX_NAME_BYTES - (ext ? byteLength(ext) + 1 : 0);
  const fit = (s: string): string => trimEnd(truncateBytes(s, budget).normalize('NFC'));
  let stem = fit(trimEnd(parts.stem));
  if (stem === '') stem = 'file';
  const first = (stem.split('.')[0] ?? '').replace(/ +$/, '');
  if (RESERVED.test(first)) stem = fit('_' + stem);
  return ext ? `${stem}.${ext}` : stem;
}

const foldName = (s: string): string => s.normalize('NFC').toLowerCase();

/** `name`, or `name (2)`, `name (3)` ... before the extension, avoiding every existing name. */
export function uniqueName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map(foldName));
  if (!taken.has(foldName(name))) return name;
  const { stem, ext } = splitName(name);
  const suffixed = ext ? `.${ext}` : '';
  for (let n = 2; ; n++) {
    const tail = ` (${n})${suffixed}`;
    const room = MAX_NAME_BYTES - byteLength(tail);
    const candidate = truncateBytes(stem, Math.max(room, 0)) + tail;
    if (!taken.has(foldName(candidate))) return candidate;
  }
}
