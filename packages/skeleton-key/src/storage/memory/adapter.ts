// In-memory adapter: DirectAdapter over MemoryStore, plus hooks for tests and the demo vault.
import type { StorageError } from '../errors';
import { DirectAdapter } from '../direct-adapter';
import type { AdapterDeps } from '../types';
import { MemoryStore } from './memory-store';
import type { MemoryFailureOp, MemoryFileSeed } from './memory-store';

export type { MemoryFailureOp, MemoryFileSeed };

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
