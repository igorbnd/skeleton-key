import { deriveDates, documentStatus, filterDocuments, resolveLeadDays, statusOf } from '../../../core';
import type { AppConfig, Document, DocumentFilters, IsoDate, Status, Vault } from '../../../core';

export type ExpiryStatus = Status | 'none';

/** Filters that `filterDocuments` does not cover. All are optional and combine with AND. */
export interface LibraryExtras {
  today: IsoDate;
  /** Expiry status of the document's `expiresOn` (`none`: no expiry date). */
  expiry?: ExpiryStatus;
  missingExpiry?: boolean;
  /** Documents whose status is `missing` or `partly-missing`. */
  missingFiles?: boolean;
}

export interface LibraryModel {
  /** Subset of `vault.documents`, in input order. */
  filtered: Document[];
  /** One node per distinct category present in `filtered`, in first-seen order. */
  tree: { categoryId: string; documents: Document[] }[];
  /** Expiry status per document id, for the documents in `filtered` (present when `extras` is given). */
  expiry: Map<string, ExpiryStatus>;
}

/** Expiry status of every document: the status of its derived `exp:<id>` date, or `none`. */
export function expiryStatuses(vault: Vault, config: AppConfig, today: IsoDate): Map<string, ExpiryStatus> {
  const out = new Map<string, ExpiryStatus>();
  for (const doc of vault.documents) out.set(doc.id, 'none');
  for (const entry of deriveDates(vault)) {
    if (!entry.id.startsWith('exp:')) continue;
    out.set(entry.id.slice(4), statusOf(entry, today, resolveLeadDays(entry, vault.settings, config.dateKinds)));
  }
  return out;
}

/**
 * Library view model. Searching and filtering is core's `filterDocuments`; the optional
 * `extras` narrow its result further by expiry status and the two warning flags.
 * Documents are then grouped by category in a single pass.
 */
export function buildLibraryModel(
  vault: Vault,
  config: AppConfig,
  query: string,
  filters: DocumentFilters,
  extras?: LibraryExtras,
): LibraryModel {
  const base = filterDocuments(vault.documents, query, filters);
  const expiry = extras ? expiryStatuses(vault, config, extras.today) : new Map<string, ExpiryStatus>();
  const filtered = extras
    ? base.filter((doc) => {
        const e = expiry.get(doc.id) ?? 'none';
        if (extras.expiry !== undefined && e !== extras.expiry) return false;
        if (extras.missingExpiry === true && doc.expiresOn) return false;
        if (extras.missingFiles === true) {
          const s = documentStatus(doc);
          if (s !== 'missing' && s !== 'partly-missing') return false;
        }
        return true;
      })
    : base;
  const groups = new Map<string, Document[]>();
  for (const doc of filtered) {
    const list = groups.get(doc.category);
    if (list) list.push(doc);
    else groups.set(doc.category, [doc]);
  }
  const tree = Array.from(groups, ([categoryId, documents]) => ({ categoryId, documents }));
  return { filtered, tree, expiry };
}
