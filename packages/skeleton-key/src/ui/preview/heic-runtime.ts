// Session-scoped HEIC state (Req 14.1, 14.3, 14.6, 14.8): the native-check result, the lazily created decoder and
// the preview cache of at most 20 blob URLs. Module-level, never persisted. The cache is cleared (URLs revoked)
// and the decoder terminated when the vault session changes. Tests replace the dependencies with `configureHeicRuntime`.
import { createPreviewCache, PREVIEW_CACHE_CAPACITY } from './cache';
import type { PreviewCache } from './cache';
import { createHeicWorkerDecoder } from './heic';
import type { HeicDecoder } from './heic';
import { checkNativeHeic } from './heic-native';
import { LIBHEIF_URL, createHeicWorker } from './heic-worker-factory';

export interface HeicRuntimeDeps {
  checkNative: () => Promise<boolean>;
  createDecoder: () => HeicDecoder;
  revokeUrl: (url: string) => void;
}

const defaults: HeicRuntimeDeps = {
  checkNative: () => checkNativeHeic(),
  createDecoder: () => createHeicWorkerDecoder(createHeicWorker, LIBHEIF_URL),
  revokeUrl: (u) => URL.revokeObjectURL(u),
};

let deps: HeicRuntimeDeps = defaults;
let nativeResult: Promise<boolean> | null = null;
let decoder: HeicDecoder | null = null;
let cache: PreviewCache | null = null;
let owner: unknown;

export function configureHeicRuntime(next?: Partial<HeicRuntimeDeps>): void {
  resetSessionState();
  nativeResult = null;
  owner = undefined;
  deps = { ...defaults, ...next };
}

function resetSessionState(): void {
  cache?.clear();
  cache = null;
  decoder?.terminate();
  decoder = null;
}

export interface HeicRuntime {
  native(): Promise<boolean>;
  decoder(): HeicDecoder;
  /** Terminates and forgets the decoder (after a decode error). */
  dropDecoder(): void;
  cache: PreviewCache;
}

/** `sessionKey` identifies the vault session: a different one clears the cache and stops the decoder. */
export function heicRuntime(sessionKey: unknown): HeicRuntime {
  if (sessionKey !== owner) {
    resetSessionState();
    owner = sessionKey;
  }
  cache ??= createPreviewCache(PREVIEW_CACHE_CAPACITY, deps.revokeUrl);
  const c = cache;
  return {
    native() {
      nativeResult ??= deps.checkNative();
      return nativeResult;
    },
    decoder() {
      decoder ??= deps.createDecoder();
      return decoder;
    },
    dropDecoder() {
      decoder?.terminate();
      decoder = null;
    },
    cache: c,
  };
}
