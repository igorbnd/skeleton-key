// In-memory adapter: DirectAdapter over MemoryStore, plus hooks for tests and the demo vault.
import { err, ok, toRelPath } from '../../core';
import type { Result } from '../../core';
import { mapLimit } from '../pool';
import type { StorageError } from '../errors';
import { DirectAdapter } from '../direct-adapter';
import type { AdapterDeps } from '../types';
import { MemoryStore } from './memory-store';
import type { MemoryFailureOp, MemoryFileSeed } from './memory-store';

export type { MemoryFailureOp, MemoryFileSeed };

export type FetchLike = (url: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
  headers?: { get(n: string): string | null };
}>;

type ManifestFile = { path: string; type?: string; lastModified?: number };

function isManifest(v: unknown): v is { files: ManifestFile[] } {
  if (typeof v !== 'object' || v === null) return false;
  const files = (v as { files?: unknown }).files;
  if (!Array.isArray(files)) return false;
  return files.every((f: unknown) => {
    if (typeof f !== 'object' || f === null) return false;
    const e = f as Record<string, unknown>;
    return (
      typeof e.path === 'string' &&
      (e.type === undefined || typeof e.type === 'string') &&
      (e.lastModified === undefined || (typeof e.lastModified === 'number' && Number.isFinite(e.lastModified)))
    );
  });
}

async function tryFetch(fetchFn: FetchLike, url: string): Promise<Awaited<ReturnType<FetchLike>> | null> {
  try {
    return await fetchFn(url);
  } catch {
    return null;
  }
}

export type MemoryAdapterDeps = AdapterDeps & { displayName?: string };

export class MemoryAdapter extends DirectAdapter {
  private readonly memory: MemoryStore;

  private constructor(memory: MemoryStore, deps: MemoryAdapterDeps) {
    super({
      kind: 'memory',
      store: memory,
      displayName: deps.displayName ?? 'Demo',
      capabilities: {
        write: 'memory',
        createFolders: true,
        addFiles: true,
        backups: true,
        reconnect: false,
      },
      deps,
    });
    this.memory = memory;
  }

  /** Seeds an adapter from path → file. Seed paths are used as given. */
  static fromFiles(files: Record<string, MemoryFileSeed>, deps: MemoryAdapterDeps): MemoryAdapter {
    const store = new MemoryStore({ dataDir: deps.dataDir, now: deps.now, seed: files });
    return new MemoryAdapter(store, deps);
  }

  /**
   * Seeds an adapter from a same-origin manifest. `fetchFn` is injected, so tests never touch the network.
   * Cross-origin manifest or file URLs return UNSUPPORTED. Failed requests or a bad manifest return NOT_FOUND.
   */
  static async fromManifest(
    url: string,
    fetchFn: FetchLike,
    deps: MemoryAdapterDeps & { baseUrl?: string },
  ): Promise<Result<MemoryAdapter, StorageError>> {
    let manifestUrl: URL;
    try {
      manifestUrl = new URL(url, deps.baseUrl);
    } catch {
      return err('UNSUPPORTED');
    }
    const origin = manifestUrl.origin;

    const manifestRes = await tryFetch(fetchFn, manifestUrl.href);
    if (!manifestRes || !manifestRes.ok) return err('NOT_FOUND');
    let raw: unknown;
    try {
      raw = await manifestRes.json();
    } catch {
      return err('NOT_FOUND');
    }
    if (!isManifest(raw)) return err('NOT_FOUND');

    // Resolve and origin-check every file URL before any of them is fetched.
    const planned: { path: string; href: string; entry: ManifestFile }[] = [];
    for (const entry of raw.files) {
      const rel = toRelPath(entry.path);
      if (!rel.ok) return err('NOT_FOUND');
      let href: string;
      try {
        const literal = new URL(entry.path, manifestUrl);
        if (literal.origin !== origin) return err('UNSUPPORTED');
        const encoded = rel.value.split('/').map(encodeURIComponent).join('/');
        href = new URL(encoded, manifestUrl).href;
      } catch {
        return err('UNSUPPORTED');
      }
      planned.push({ path: rel.value, href, entry });
    }

    const loaded = await mapLimit(planned, 8, async (p) => {
      const res = await tryFetch(fetchFn, p.href);
      if (!res || !res.ok) return null;
      try {
        return new Uint8Array(await res.arrayBuffer());
      } catch {
        return null;
      }
    });

    const seed: Record<string, MemoryFileSeed> = {};
    for (let i = 0; i < planned.length; i++) {
      const bytes = loaded[i];
      const p = planned[i];
      if (!bytes || !p) return err('NOT_FOUND');
      const s: MemoryFileSeed = { bytes };
      if (p.entry.lastModified !== undefined) s.lastModified = p.entry.lastModified;
      if (p.entry.type !== undefined) s.type = p.entry.type;
      seed[p.path] = s;
    }
    return ok(MemoryAdapter.fromFiles(seed, deps));
  }

  /** Replaces vault.json content, with a new lastModified. */
  simulateExternalEdit(text: string): void {
    this.memory.externalReplace(text);
  }

  /** Changes vault.json lastModified only. */
  simulateTouch(): void {
    this.memory.touch();
  }

  /** One-shot failure for the next matching operation. */
  simulateFailure(op: MemoryFailureOp, code: StorageError): void {
    this.memory.failNext(op, code);
  }

  /** Tests only: raw bytes by path. */
  snapshot(): ReadonlyMap<string, Uint8Array> {
    return this.memory.snapshot();
  }
}
