import { err, ok } from '../result';
import type { CoreError, Result } from '../result';
import type { RelPath } from '../schema';

export type { RelPath };

export type PathErrorCode = 'INVALID_PATH';
export type PathError = CoreError<PathErrorCode>;

/** The slice of a category definition that `inferCategory` needs. */
export interface CategoryConfig {
  id: string;
  folderAliases: readonly string[];
  /** Member types the category applies to; absent means all. */
  memberTypes?: readonly string[];
}

const UNCATEGORISED = 'uncategorised';

function hasControlCharacter(segment: string): boolean {
  for (let i = 0; i < segment.length; i++) {
    const code = segment.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** Normalise any path string into a RelPath, or return INVALID_PATH. */
export function toRelPath(input: string): Result<RelPath, PathError> {
  const segments = input
    .normalize('NFC')
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment !== '' && segment !== '.');
  if (
    segments.length === 0 ||
    segments.some((segment) => segment === '..' || hasControlCharacter(segment))
  ) {
    return err({ code: 'INVALID_PATH' });
  }
  return ok(segments.join('/') as RelPath);
}

function normaliseFolderName(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/^\d+[\s.-]*/, '')
    .trim();
}

/** Guess a category id from the first folder of a RelPath. */
export function inferCategory(categories: readonly CategoryConfig[], path: RelPath): string {
  const segments = path.split('/');
  if (segments.length < 2) return UNCATEGORISED;
  const folder = normaliseFolderName(segments[0] ?? '');
  for (const category of categories) {
    if (category.folderAliases.some((alias) => normaliseFolderName(alias) === folder)) {
      return category.id;
    }
  }
  return UNCATEGORISED;
}
