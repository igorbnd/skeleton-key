import type { DocumentFilters, IsoDate } from '../../../core';
import type { LibraryFilterState } from '../../app/route';
import type { LibraryExtras } from './model';

export interface ModelInputs {
  query: string;
  filters: DocumentFilters;
  extras: LibraryExtras;
}

/** Splits the hash filter into the inputs of `buildLibraryModel`. `dropCategory` is for the tree. */
export function toModelInputs(
  f: LibraryFilterState | undefined,
  today: IsoDate,
  opts: { dropCategory?: boolean } = {},
): ModelInputs {
  const filters: DocumentFilters = {};
  if (f?.memberId !== undefined) filters.memberId = f.memberId;
  if (f?.category !== undefined && opts.dropCategory !== true) filters.category = f.category;
  if (f?.unreviewed === true) filters.status = 'unreviewed';
  const extras: LibraryExtras = { today };
  if (f?.status !== undefined) extras.expiry = f.status;
  if (f?.missingExpiry === true) extras.missingExpiry = true;
  if (f?.missingFiles === true) extras.missingFiles = true;
  return { query: f?.query ?? '', filters, extras };
}

/** True when any search text or filter is set. */
export function hasActiveFilter(f: LibraryFilterState | undefined): boolean {
  if (f === undefined) return false;
  return (
    (f.query !== undefined && f.query.trim() !== '') ||
    f.memberId !== undefined ||
    f.category !== undefined ||
    f.status !== undefined ||
    f.missingExpiry === true ||
    f.missingFiles === true ||
    f.unreviewed === true
  );
}

/** Returns `f` with one field changed. An unset value or an empty query removes the field. */
export function withFilter(
  f: LibraryFilterState | undefined,
  patch: Partial<Record<keyof LibraryFilterState, LibraryFilterState[keyof LibraryFilterState] | undefined>>,
): LibraryFilterState | undefined {
  const next: Record<string, unknown> = { ...f, ...patch };
  for (const k of Object.keys(next)) {
    if (next[k] === undefined || next[k] === false || next[k] === '') delete next[k];
  }
  return Object.keys(next).length > 0 ? (next as LibraryFilterState) : undefined;
}

/** Index after an arrow, Home or End key press, clamped to the list. `null` for other keys. */
export function nextIndex(key: string, current: number, length: number): number | null {
  if (length <= 0) return null;
  switch (key) {
    case 'ArrowDown':
      return Math.min(current + 1, length - 1);
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return length - 1;
    default:
      return null;
  }
}
