import type {
  DirHandleLike,
  FileHandleLike,
  FileLike,
  PermissionStateLike,
  WritableLike,
} from '../../src/storage/fs-access/types.js';

export type FakeOp = 'write' | 'close' | 'rename' | 'getFile' | 'getFileHandle' | 'entries';
export type FakeErrorName = 'NotAllowedError' | 'NotFoundError' | 'QuotaExceededError' | 'UnknownError';

export class FakeDomError extends Error {
  constructor(name: FakeErrorName, message: string = name) {
    super(message);
    this.name = name;
  }
}

type FileNode = { kind: 'file'; bytes: Uint8Array; lastModified: number };
type DirNode = { kind: 'directory'; children: Map<string, FileNode | DirNode> };

/** State shared by a whole fake tree: clock, failure plan, counters, permission. */
class Shared {
  clock = 1_700_000_000_000;
  permission: PermissionStateLike;
  requestPermissionCalls = 0;
  readonly callCounts = new Map<FakeOp, number>();
  /** op -> call index (0-based, per op) -> error name */
  readonly plan = new Map<FakeOp, Map<number, FakeErrorName>>();
  constructor(permission: PermissionStateLike) {
    this.permission = permission;
  }
  tick(): number {
    return ++this.clock;
  }
  /** Counts the call and throws when a failure is planned for this index. */
  hit(op: FakeOp): void {
    const index = this.callCounts.get(op) ?? 0;
    this.callCounts.set(op, index + 1);
    const name = this.plan.get(op)?.get(index);
    if (name) throw new FakeDomError(name);
  }
  assertReadable(): void {
    if (this.permission !== 'granted') throw new FakeDomError('NotAllowedError');
  }
}

function toBytes(data: Blob | Uint8Array): Promise<Uint8Array> {
  if (data instanceof Uint8Array) return Promise.resolve(data.slice());
  return data.arrayBuffer().then((b) => new Uint8Array(b));
}

class FakeFile extends Blob implements FileLike {
  readonly name: string;
  readonly lastModified: number;
  constructor(bytes: Uint8Array, name: string, lastModified: number) {
    super([bytes as unknown as ArrayBuffer]);
    this.name = name;
    this.lastModified = lastModified;
  }
}

class FakeWritable implements WritableLike {
  private chunks: Uint8Array[] = [];
  private done = false;
  constructor(
    private readonly shared: Shared,
    private readonly node: FileNode,
  ) {}

  async write(data: Blob | Uint8Array): Promise<void> {
    this.assertOpen();
    try {
      this.shared.hit('write');
      this.chunks.push(await toBytes(data));
    } catch (e) {
      this.discard();
      throw e;
    }
  }

  async close(): Promise<void> {
    this.assertOpen();
    try {
      this.shared.hit('close');
      // The swap file replaces the original only here.
      this.shared.hit('rename');
    } catch (e) {
      this.discard();
      throw e;
    }
    const total = this.chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    this.node.bytes = out;
    this.node.lastModified = this.shared.tick();
    this.discard();
  }

  async abort(): Promise<void> {
    this.discard();
  }

  private discard(): void {
    this.chunks = [];
    this.done = true;
  }

  private assertOpen(): void {
    if (this.done) throw new TypeError('writable is closed');
  }
}

class FakeFileHandle implements FileHandleLike {
  readonly kind = 'file' as const;
  constructor(
    private readonly shared: Shared,
    readonly name: string,
    private readonly node: FileNode,
  ) {}

  async getFile(): Promise<FileLike> {
    this.shared.assertReadable();
    this.shared.hit('getFile');
    return new FakeFile(this.node.bytes, this.name, this.node.lastModified);
  }

  async createWritable(): Promise<WritableLike> {
    if (this.shared.permission !== 'granted') throw new FakeDomError('NotAllowedError');
    return new FakeWritable(this.shared, this.node);
  }
}

export interface FakeDirectoryOptions {
  name?: string;
  permission?: PermissionStateLike;
  /** What `requestPermission` resolves to when the state is `prompt`. */
  requestResult?: 'granted' | 'denied';
}

export class FakeDirectoryHandle implements DirHandleLike {
  readonly kind = 'directory' as const;
  private readonly requestResult: 'granted' | 'denied';

  constructor(
    options: FakeDirectoryOptions = {},
    private readonly shared: Shared = new Shared(options.permission ?? 'granted'),
    private readonly node: DirNode = { kind: 'directory', children: new Map() },
    readonly name: string = options.name ?? 'root',
  ) {
    this.requestResult = options.requestResult ?? 'granted';
  }

  // ---- DirHandleLike ----

  async getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<DirHandleLike> {
    this.shared.assertReadable();
    const existing = this.node.children.get(name);
    if (existing?.kind === 'file') throw new FakeDomError('UnknownError', 'TypeMismatchError');
    if (existing) return this.wrapDir(name, existing);
    if (!o?.create) throw new FakeDomError('NotFoundError');
    const dir: DirNode = { kind: 'directory', children: new Map() };
    this.node.children.set(name, dir);
    return this.wrapDir(name, dir);
  }

  async getFileHandle(name: string, o?: { create?: boolean }): Promise<FileHandleLike> {
    this.shared.assertReadable();
    this.shared.hit('getFileHandle');
    const existing = this.node.children.get(name);
    if (existing?.kind === 'directory') throw new FakeDomError('UnknownError', 'TypeMismatchError');
    if (existing) return new FakeFileHandle(this.shared, name, existing);
    if (!o?.create) throw new FakeDomError('NotFoundError');
    const file: FileNode = { kind: 'file', bytes: new Uint8Array(0), lastModified: this.shared.tick() };
    this.node.children.set(name, file);
    return new FakeFileHandle(this.shared, name, file);
  }

  async removeEntry(name: string, o?: { recursive?: boolean }): Promise<void> {
    this.shared.assertReadable();
    const existing = this.node.children.get(name);
    if (!existing) throw new FakeDomError('NotFoundError');
    if (existing.kind === 'directory' && existing.children.size > 0 && !o?.recursive) {
      throw new FakeDomError('UnknownError', 'InvalidModificationError');
    }
    this.node.children.delete(name);
  }

  async *entries(): AsyncIterable<[string, DirHandleLike | FileHandleLike]> {
    this.shared.assertReadable();
    this.shared.hit('entries');
    for (const [name, child] of [...this.node.children]) {
      yield [name, this.wrap(name, child)];
    }
  }

  async queryPermission(): Promise<PermissionStateLike> {
    return this.shared.permission;
  }

  async requestPermission(): Promise<PermissionStateLike> {
    this.shared.requestPermissionCalls++;
    if (this.shared.permission === 'prompt') this.shared.permission = this.requestResult;
    return this.shared.permission;
  }

  // ---- test controls ----

  get requestPermissionCallCount(): number {
    return this.shared.requestPermissionCalls;
  }

  get permissionState(): PermissionStateLike {
    return this.shared.permission;
  }

  /** Simulates the browser revoking or restoring access outside `requestPermission`. */
  setPermission(state: PermissionStateLike): void {
    this.shared.permission = state;
  }

  /** Fails the `index`-th (0-based, counted per operation from creation) call to `op`. */
  failAt(op: FakeOp, index: number, error: FakeErrorName): void {
    let m = this.shared.plan.get(op);
    if (!m) this.shared.plan.set(op, (m = new Map()));
    m.set(index, error);
  }

  /** Fails the next call to `op`. */
  failNext(op: FakeOp, error: FakeErrorName): void {
    this.failAt(op, this.shared.callCounts.get(op) ?? 0, error);
  }

  clearFailures(): void {
    this.shared.plan.clear();
  }

  callCount(op: FakeOp): number {
    return this.shared.callCounts.get(op) ?? 0;
  }

  /** Seeds a file (creating parent folders) without touching counters or permission. */
  seedFile(path: string, data: string | Uint8Array, lastModified?: number): void {
    const parts = path.split('/').filter((p) => p.length > 0);
    const fileName = parts.pop();
    if (fileName === undefined) throw new Error('empty path');
    let dir = this.node;
    for (const part of parts) {
      let next = dir.children.get(part);
      if (!next) dir.children.set(part, (next = { kind: 'directory', children: new Map() }));
      if (next.kind !== 'directory') throw new Error('path segment is a file');
      dir = next;
    }
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data.slice();
    dir.children.set(fileName, { kind: 'file', bytes, lastModified: lastModified ?? this.shared.tick() });
  }

  /** Reads a file's bytes without counters or permission checks. */
  peekFile(path: string): Uint8Array | undefined {
    let cur: FileNode | DirNode = this.node;
    for (const part of path.split('/').filter((p) => p.length > 0)) {
      if (cur.kind !== 'directory') return undefined;
      const next: FileNode | DirNode | undefined = cur.children.get(part);
      if (!next) return undefined;
      cur = next;
    }
    return cur.kind === 'file' ? cur.bytes.slice() : undefined;
  }

  /** All file paths, sorted, without counters or permission checks. */
  peekPaths(): string[] {
    const out: string[] = [];
    const walk = (dir: DirNode, prefix: string): void => {
      for (const [name, child] of dir.children) {
        if (child.kind === 'file') out.push(prefix + name);
        else walk(child, `${prefix}${name}/`);
      }
    };
    walk(this.node, '');
    return out.sort();
  }

  private wrapDir(name: string, child: DirNode): DirHandleLike {
    return new FakeDirectoryHandle({ requestResult: this.requestResult }, this.shared, child, name);
  }

  private wrap(name: string, child: FileNode | DirNode): DirHandleLike | FileHandleLike {
    return child.kind === 'file'
      ? new FakeFileHandle(this.shared, name, child)
      : new FakeDirectoryHandle({ requestResult: this.requestResult }, this.shared, child, name);
  }
}
