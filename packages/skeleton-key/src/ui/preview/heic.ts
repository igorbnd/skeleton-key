// Pure sizing maths for HEIC previews (Req 14.5, ui-P58). No worker or decoder here.

export const HEIC_MAX_SIDE = 2560;

/**
 * Scales (width, height) so the longer side is at most `maxSide`.
 * Never enlarges. Each dimension is at least 1.
 */
export function downscale(
  width: number,
  height: number,
  maxSide: number,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

// Worker client (Req 14.3, 14.4, 14.9, 14.10). The worker is created on the first `decode` and only then,
// so nothing loads before the first non-native HEIC preview. Failures are codes, never messages.
export type HeicErrorCode = 'HEIC_UNSUPPORTED' | 'HEIC_DECODE_FAILED';

export class HeicError extends Error {
  readonly code: HeicErrorCode;
  constructor(code: HeicErrorCode) {
    super(code);
    this.name = 'HeicError';
    this.code = code;
  }
}

export interface HeicDecoded {
  blob: Blob;
  width: number;
  height: number;
}

export interface HeicDecoder {
  decode(bytes: Uint8Array): Promise<HeicDecoded>;
  /** Terminates the worker, if any, and rejects pending decodes. A later `decode` starts a fresh worker. */
  terminate(): void;
}

export interface HeicRequest {
  id: number;
  bytes: ArrayBuffer;
  libheifUrl: string;
  maxSide: number;
}

export type HeicResponse =
  | { id: number; ok: true; blob: Blob; width: number; height: number }
  | { id: number; ok: false; code: HeicErrorCode };

interface Pending {
  resolve: (v: HeicDecoded) => void;
  reject: (e: HeicError) => void;
}

export function createHeicWorkerDecoder(
  createWorker: () => Worker,
  libheifUrl: string,
  maxSide: number = HEIC_MAX_SIDE,
): HeicDecoder {
  let worker: Worker | null = null;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const failAll = (code: HeicErrorCode): void => {
    const all = [...pending.values()];
    pending.clear();
    const w = worker;
    worker = null;
    w?.terminate();
    for (const p of all) p.reject(new HeicError(code));
  };

  const start = (): Worker => {
    if (typeof WebAssembly === 'undefined') throw new HeicError('HEIC_UNSUPPORTED');
    let w: Worker;
    try {
      w = createWorker();
    } catch {
      throw new HeicError('HEIC_UNSUPPORTED');
    }
    w.onmessage = (e: MessageEvent<HeicResponse>) => {
      if (w !== worker) return;
      const msg = e.data;
      const p = pending.get(msg.id);
      if (p === undefined) return;
      pending.delete(msg.id);
      if (msg.ok) {
        p.resolve({ blob: msg.blob, width: msg.width, height: msg.height });
      } else {
        // Requirement 14.10: an error from the decoder ends the worker.
        p.reject(new HeicError(msg.code));
        failAll('HEIC_DECODE_FAILED');
      }
    };
    w.onerror = () => {
      if (w === worker) failAll('HEIC_DECODE_FAILED');
    };
    w.onmessageerror = () => {
      if (w === worker) failAll('HEIC_DECODE_FAILED');
    };
    return w;
  };

  return {
    decode(bytes) {
      return new Promise<HeicDecoded>((resolve, reject) => {
        try {
          worker ??= start();
        } catch (e) {
          reject(e instanceof HeicError ? e : new HeicError('HEIC_UNSUPPORTED'));
          return;
        }
        const id = nextId++;
        pending.set(id, { resolve, reject });
        const copy = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(copy).set(bytes);
        const request: HeicRequest = { id, bytes: copy, libheifUrl, maxSide };
        try {
          worker.postMessage(request, [copy]);
        } catch {
          failAll('HEIC_DECODE_FAILED');
        }
      });
    },
    terminate() {
      failAll('HEIC_DECODE_FAILED');
    },
  };
}
