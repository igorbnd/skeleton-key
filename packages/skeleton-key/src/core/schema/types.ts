// Vault data model types. Pure types, no runtime code.
import type { CoreError } from '../result';

// RelPath and IsoDate are declared here first; the paths and dates modules
// will re-export them once those modules exist.

export type RelPath = string & { readonly __brand: 'RelPath' };
export type IsoDate = string & { readonly __brand: 'IsoDate' };

export interface Fingerprint {
  name: string;
  size: number;
  lastModified: number;
}

export interface DocFile {
  path: RelPath;
  label?: string;
  fingerprint: Fingerprint;
  status: 'linked' | 'missing';
}

export interface Member {
  id: string;
  type: string;
  displayName: string;
  color: string;
  fields: Record<string, unknown>;
}

export interface Document {
  id: string;
  files: DocFile[];
  reviewed: boolean;
  title: string;
  category: string;
  memberIds: string[];
  number?: string;
  issuedOn?: IsoDate;
  expiresOn?: IsoDate;
  tags: string[];
  notes: string;
  fields: Record<string, unknown>;
}

export interface RecurrenceRule {
  every: number;
  unit: 'month' | 'year';
}

export interface DateEntry {
  id: string;
  kind: string;
  date: IsoDate;
  title: string;
  memberIds: string[];
  documentIds: string[];
  leadDays?: number;
  recurrence: RecurrenceRule | null;
  done: boolean;
}

export interface VaultSettings {
  discreetCalendarTitles?: boolean;
  locale?: string;
  leadDaysByKind?: Record<string, number>;
  newsCountry?: string;
  newsSuggestionDisabled?: boolean;
}

export interface Vault {
  schemaVersion: number;
  app: string;
  vault: { id: string; name: string; createdAt: string; template?: string };
  members: Member[];
  documents: Document[];
  dates: DateEntry[];
  settings: VaultSettings;
}

/** A file found in the folder, supplied by an adapter. */
export interface DiskFile {
  path: RelPath;
  name: string;
  size: number;
  lastModified: number;
}

export type DocumentStatus = 'ok' | 'unreviewed' | 'partly-missing' | 'missing';
export type Status = 'overdue' | 'due-soon' | 'upcoming' | 'done';

export type VaultErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_SCHEMA'
  | 'UNSUPPORTED_VERSION'
  | 'MEMBER_NOT_FOUND'
  | 'DUPLICATE_ID'
  | 'DUPLICATE_PATH'
  | 'INVALID_PATH';

export type VaultError = CoreError<VaultErrorCode>;
