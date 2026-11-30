// Turns a file Blob into what the preview components need (Req 13.1 to 13.6). React-free.
// Creates no URLs: the component owns every Blob URL (Req 13.10).
import { classifyFile } from '../../core';
import type { FileKind } from '../../core';
import { chooseStrategy, truncateUtf8 } from './strategy';
import type { RenderStrategy } from './strategy';

export const TEXT_PREVIEW_MAX_BYTES = 1_048_576;

export type LoadedPreview =
  | { strategy: RenderStrategy; kind: FileKind; text?: undefined; truncated?: undefined }
  | { strategy: { kind: 'text' }; kind: 'text'; text: string; truncated: boolean };

export function baseName(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? path : path.slice(i + 1);
}

export async function loadPreview(blob: Blob, name: string, heicNativeSupported = false): Promise<LoadedPreview> {
  const head = new Uint8Array(await blob.slice(0, 512).arrayBuffer());
  const kind = classifyFile(name, head);
  const strategy = chooseStrategy(kind, heicNativeSupported);
  if (strategy.kind === 'text') {
    const bytes = new Uint8Array(await blob.slice(0, TEXT_PREVIEW_MAX_BYTES + 4).arrayBuffer());
    const cut = truncateUtf8(bytes, TEXT_PREVIEW_MAX_BYTES);
    return {
      strategy: { kind: 'text' },
      kind: 'text',
      text: new TextDecoder('utf-8').decode(cut),
      truncated: blob.size > cut.length,
    };
  }
  return { strategy, kind };
}
