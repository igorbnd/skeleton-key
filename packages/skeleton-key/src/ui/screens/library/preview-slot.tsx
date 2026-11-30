// Slot for the document preview. Task 16 (preview pipeline) replaces the body; the detail panel
// already renders it with the selected document, so no other file needs to change.
import type { ReactNode } from 'react';
import type { Document } from '../../../core';

export interface DocumentPreviewSlotProps {
  doc: Document;
}

export function DocumentPreviewSlot({ doc }: DocumentPreviewSlotProps): ReactNode {
  return <div className="sk-detail-preview-slot" data-preview-slot={doc.id} hidden />;
}
