// The detail panel's preview (Req 13). Remounted per document so paging and URLs reset.
import type { ReactNode } from 'react';
import type { Document } from '../../../core';
import { DocumentPreview } from '../../preview/document-preview';

export interface DocumentPreviewSlotProps {
  doc: Document;
}

export function DocumentPreviewSlot({ doc }: DocumentPreviewSlotProps): ReactNode {
  return <DocumentPreview key={doc.id} doc={doc} />;
}
