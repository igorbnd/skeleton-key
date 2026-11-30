// Shared, pure scanning rules. Every adapter applies these unchanged (Req 3.10).
import { err, ok, toRelPath } from '../core';
import type { RelPath, Result } from '../core';
import type { FileEntry } from './types';

export const DEFAULT_MAX_FILES = 5_000;

const JUNK_NAMES = new Set(['thumbs.db', 'desktop.ini', '.ds_store']);
const JUNK_SUFFIXES = ['.crswap', '.gdoc', '.gsheet'];

/** Junk by file name only: Thumbs.db, desktop.ini, .DS_Store, *.crswap, *.gdoc, *.gsheet, ~$*, dotfiles. */
export function isJunkName(name: string): boolean {
  const lower = name.normalize('NFC').toLowerCase();
  if (lower.startsWith('.') || lower.startsWith('~$')) return true;
  if (JUNK_NAMES.has(lower)) return true;
  return JUNK_SUFFIXES.some((s) => lower.endsWith(s));
}

export interface RawEntry<T> {
  segments: readonly string[];
  ref: T;
}
export interface PlannedEntry<T> {
  path: RelPath;
  refs: readonly T[];
}
export interface ScanMeta {
  size: number;
  lastModified: number;
  type: string;
  rawName: string;
}

/** Code-point order comparison (not UTF-16 order). */
function compareCodePoints(a: string, b: string): number {
  const ai = a[Symbol.iterator]();
  const bi = b[Symbol.iterator]();
  for (;;) {
    const x = ai.next();
    const y = bi.next();
    if (x.done && y.done) return 0;
    if (x.done) return -1;
    if (y.done) return 1;
    const cx = x.value.codePointAt(0) ?? 0;
    const cy = y.value.codePointAt(0) ?? 0;
    if (cx !== cy) return cx < cy ? -1 : 1;
  }
}

function fold(s: string): string {
  return s.normalize('NFC').toLowerCase();
}

export function planScan<T>(
  raw: readonly RawEntry<T>[],
  dataDir: string,
  maxFiles: number,
): Result<PlannedEntry<T>[], 'FOLDER_TOO_LARGE'> {
  const dataKey = fold(dataDir);
  const groups = new Map<RelPath, T[]>();
  for (const entry of raw) {
    const { segments } = entry;
    const last = segments[segments.length - 1];
    if (last === undefined) continue;
    const first = segments[0];
    if (first !== undefined && fold(first) === dataKey) continue;
    if (segments.some((s) => s.startsWith('.'))) continue;
    if (isJunkName(last)) continue;
    const rel = toRelPath(segments.join('/'));
    if (!rel.ok) continue;
    const refs = groups.get(rel.value);
    if (refs) refs.push(entry.ref);
    else groups.set(rel.value, [entry.ref]);
  }
  if (groups.size > maxFiles) return err('FOLDER_TOO_LARGE');
  const planned = [...groups.entries()].map(([path, refs]) => ({ path, refs }));
  planned.sort((a, b) => compareCodePoints(a.path, b.path));
  return ok(planned);
}

export function resolveEntries<T>(
  planned: readonly PlannedEntry<T>[],
  meta: ReadonlyMap<T, ScanMeta>,
): FileEntry[] {
  const out: FileEntry[] = [];
  for (const group of planned) {
    let best: ScanMeta | undefined;
    for (const ref of group.refs) {
      const m = meta.get(ref);
      if (!m) continue;
      if (
        !best ||
        m.lastModified > best.lastModified ||
        (m.lastModified === best.lastModified &&
          (m.size < best.size ||
            (m.size === best.size && compareCodePoints(m.rawName, best.rawName) < 0)))
      ) {
        best = m;
      }
    }
    if (!best) continue;
    const name = group.path.slice(group.path.lastIndexOf('/') + 1);
    out.push({ path: group.path, name, size: best.size, lastModified: best.lastModified, type: best.type });
  }
  return out;
}
