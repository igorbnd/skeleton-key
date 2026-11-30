import { documentStatus } from '../documents';
import type { Document, DocumentStatus } from '../schema';

export interface DocumentFilters {
  memberId?: string;
  category?: string;
  status?: DocumentStatus;
}

const isMark = (code: number): boolean => code >= 0x0300 && code <= 0x036f;

/**
 * NFC, lower-case, then drop combining marks that sit on an ASCII Latin letter.
 * Marks on other scripts stay, so a Cyrillic short i never folds to its base letter.
 */
export function fold(text: string): string {
  const decomposed = text.normalize('NFC').toLowerCase().normalize('NFD');
  let out = '';
  let onLatin = false;
  for (const ch of decomposed) {
    const code = ch.codePointAt(0) ?? 0;
    if (isMark(code)) {
      if (!onLatin) out += ch;
      continue;
    }
    onLatin = code >= 0x61 && code <= 0x7a;
    out += ch;
  }
  return out.normalize('NFC');
}

const searchableText = (doc: Document): string =>
  fold([...doc.files.map((f) => f.fingerprint.name), doc.title, ...doc.tags, doc.notes].join(' '));

/**
 * Metadata search: every whitespace-separated token must appear in the file names,
 * title, tags or notes. Document numbers and file contents are never searched.
 * The result is a subsequence of `docs`, in input order.
 */
export function filterDocuments(
  docs: readonly Document[],
  query: string,
  filters: DocumentFilters,
): Document[] {
  const tokens = query.trim().split(/\s+/).filter(Boolean).map(fold);
  const hasFilter =
    filters.memberId !== undefined || filters.category !== undefined || filters.status !== undefined;
  if (tokens.length === 0 && !hasFilter) return docs.slice();
  return docs.filter((doc) => {
    if (filters.memberId !== undefined && !doc.memberIds.includes(filters.memberId)) return false;
    if (filters.category !== undefined && doc.category !== filters.category) return false;
    if (filters.status !== undefined && documentStatus(doc) !== filters.status) return false;
    if (tokens.length === 0) return true;
    const text = searchableText(doc);
    return tokens.every((t) => text.includes(t));
  });
}
