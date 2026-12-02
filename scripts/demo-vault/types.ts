import type { RelPath } from '@skeleton-key/kit/core';

/** One specimen file. The template says which files exist, not their pixel content. */
export interface DemoFileSpec {
  path: RelPath;
  kind: 'heic' | 'pdf' | 'png' | 'eml';
  label?: string;
  sizeBytesTarget: number; // <= 1 MiB (Req 10.10)
}
export interface DemoDocumentSpec {
  id: string;
  files: DemoFileSpec[];
  title: string;
  category: string;
  memberIds: string[];
  issuedOffsetDays?: number;
  expiresOffsetDays?: number;
  reviewed: boolean;
  tags: string[];
}
export interface DemoDateSpec {
  id: string;
  kind: string;
  offsetDays: number;
  title: string;
  memberIds: string[];
  documentIds: string[];
  leadDays?: number;
  recurrence?: { every: number; unit: 'month' | 'year' };
  done?: boolean;
}
export interface DemoTemplate {
  members: {
    id: string;
    type: string;
    displayName: string;
    color: string;
    fields: Record<string, string>;
  }[];
  documents: DemoDocumentSpec[];
  dates: DemoDateSpec[];
  unlinkedFiles: DemoFileSpec[];
}

export const MAX_DEMO_FILE_BYTES = 1024 * 1024;
