import { filterDocuments } from '../../../core';
import type { AppConfig, Document, DocumentFilters, Vault } from '../../../core';

export interface LibraryModel {
  /** Subset of `vault.documents`, in input order. */
  filtered: Document[];
  /** One node per distinct category present in `filtered`, in first-seen order. */
  tree: { categoryId: string; documents: Document[] }[];
}

/**
 * Library view model. Searching and filtering is entirely core's `filterDocuments`;
 * this only groups its result by category in a single pass.
 */
export function buildLibraryModel(
  vault: Vault,
  _config: AppConfig,
  query: string,
  filters: DocumentFilters,
): LibraryModel {
  const filtered = filterDocuments(vault.documents, query, filters);
  const groups = new Map<string, Document[]>();
  for (const doc of filtered) {
    const list = groups.get(doc.category);
    if (list) list.push(doc);
    else groups.set(doc.category, [doc]);
  }
  const tree = Array.from(groups, ([categoryId, documents]) => ({ categoryId, documents }));
  return { filtered, tree };
}
