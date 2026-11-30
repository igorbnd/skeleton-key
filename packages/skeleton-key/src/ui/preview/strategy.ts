import type { FileKind } from '../../core';

export type RenderStrategy =
  | { kind: 'pdf' | 'image' | 'text' | 'other' }
  | { kind: 'heic'; native: boolean };

/** Map a classified file kind to a render strategy. Total over FileKind. */
export function chooseStrategy(fileKind: FileKind, heicNativeSupported: boolean): RenderStrategy {
  switch (fileKind) {
    case 'pdf':
      return { kind: 'pdf' };
    case 'image':
      return { kind: 'image' };
    case 'text':
      return { kind: 'text' };
    case 'heic':
      return { kind: 'heic', native: heicNativeSupported };
    case 'other':
      return { kind: 'other' };
  }
}

/** Cut bytes to at most maxBytes without splitting a UTF-8 code point. */
export function truncateUtf8(bytes: Uint8Array, maxBytes: number): Uint8Array {
  const max = Math.max(0, Math.floor(maxBytes));
  if (bytes.length <= max) return bytes;
  let end = max;
  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end--;
  return bytes.slice(0, end);
}
