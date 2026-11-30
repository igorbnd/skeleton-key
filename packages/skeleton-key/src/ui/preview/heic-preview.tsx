// Hook point for HEIC rendering. Task 17.4 replaces the body (native check, worker decoder, cache).
// Until then it shows the generic panel passed as children.
import type { ReactNode } from 'react';

export interface HeicPreviewProps {
  children: ReactNode;
}

export function HeicPreview({ children }: HeicPreviewProps): ReactNode {
  return <>{children}</>;
}
