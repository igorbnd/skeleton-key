import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { VaultAdapter } from '../src/storage/types';
import { numRuns } from './arbitraries';
import type { SeedFile } from './arbitraries';
import { makeFsAccess, makeMemory, rel } from './support/conformance';

const SEED: SeedFile[] = [
  { path: '01 Docs/letter.txt', content: 'hello', lastModified: 1_700_000_000_001 },
  { path: 'dirX/inner.txt', content: 'inner', lastModified: 1_700_000_000_002 },
  { path: 'root.md', content: '# root', lastModified: 1_700_000_000_003 },
];

interface Entry {
  text: string;
  lastModified: number;
}
type Model = Map<string, Entry>;

// Small pool so repeats are common; 'dirX' is an existing folder, so adding a file there must also be refused.
const PATHS = ['01 Docs/letter.txt', 'dirX', 'root.md', 'a/x.txt', 'a/y.txt', 'b.txt', 'c/d/e.txt', '01 Docs/new.txt'];
const pathArb = fc.constantFrom(...PATHS);
const textArb = fc.string({ maxLength: 12 });

const initialModel = (): Model => new Map(SEED.map((f) => [f.path, { text: f.content, lastModified: f.lastModified }]));

const exists = (m: Model, path: string): boolean => m.has(path) || [...m.keys()].some((k) => k.startsWith(`${path}/`));

async function checkAgainstModel(model: Model, adapter: VaultAdapter): Promise<void> {
  for (const [path, entry] of model) {
    const blob = await adapter.readFile(rel(path));
    expect(blob.ok).toBe(true);
    if (!blob.ok) return;
    expect(await blob.value.text()).toBe(entry.text);
  }
  const listed = await adapter.listFiles();
  expect(listed.ok).toBe(true);
  if (!listed.ok) return;
  expect(listed.value.map((e) => e.path).sort()).toEqual([...model.keys()].sort());
  for (const e of listed.value) expect(e.lastModified).toBe(model.get(e.path)?.lastModified);
}

class AddFileCommand implements fc.AsyncCommand<Model, VaultAdapter> {
  constructor(
    readonly path: string,
    readonly text: string,
  ) {}
  check(): boolean {
    return true;
  }
  async run(m: Model, adapter: VaultAdapter): Promise<void> {
    const existed = exists(m, this.path);
    const res = await adapter.addFile(rel(this.path), new Blob([this.text]));
    if (existed) {
      expect(res).toEqual({ ok: false, error: 'ALREADY_EXISTS' });
    } else {
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.value.path).toBe(this.path);
      m.set(this.path, { text: this.text, lastModified: res.value.lastModified });
    }
    await checkAgainstModel(m, adapter);
  }
  toString(): string {
    return `addFile(${this.path})`;
  }
}

class ParallelAddFileCommand implements fc.AsyncCommand<Model, VaultAdapter> {
  constructor(
    readonly path: string,
    readonly textA: string,
    readonly textB: string,
  ) {}
  check(): boolean {
    return true;
  }
  async run(m: Model, adapter: VaultAdapter): Promise<void> {
    const existed = exists(m, this.path);
    // Both calls start before either is awaited.
    const pa = adapter.addFile(rel(this.path), new Blob([this.textA]));
    const pb = adapter.addFile(rel(this.path), new Blob([this.textB]));
    const [a, b] = await Promise.all([pa, pb]);
    const oks = [a, b].filter((r) => r.ok).length;
    expect(oks).toBe(existed ? 0 : 1);
    for (const r of [a, b]) if (!r.ok) expect(r.error).toBe('ALREADY_EXISTS');
    const winner = a.ok ? { res: a, text: this.textA } : b.ok ? { res: b, text: this.textB } : null;
    if (winner?.res.ok) m.set(this.path, { text: winner.text, lastModified: winner.res.value.lastModified });
    await checkAgainstModel(m, adapter);
  }
  toString(): string {
    return `parallelAddFile(${this.path})`;
  }
}

const commandsArb = fc.commands(
  [
    fc.record({ p: pathArb, t: textArb }).map((r) => new AddFileCommand(r.p, r.t)),
    fc.record({ p: pathArb, a: textArb, b: textArb }).map((r) => new ParallelAddFileCommand(r.p, r.a, r.b)),
  ],
  { maxCommands: 15 },
);

const targets: { name: string; build: () => VaultAdapter }[] = [
  { name: 'MemoryAdapter', build: () => makeMemory(SEED) },
  { name: 'FsAccessAdapter over FakeDirectoryHandle', build: () => makeFsAccess(SEED).adapter },
];

describe('storage-P39 addFile: create-only', () => {
  it.each(targets)('never changes pre-existing files and stores exactly the given bytes: $name', async ({ build }) => {
    // Feature: vault-storage, Property 39: Create-only
    // **Validates: Requirements 9.1, 9.2, 9.5, 9.6, 19.8**
    await fc.assert(
      fc.asyncProperty(commandsArb, async (cmds) => {
        const adapter = build();
        expect(adapter.capabilities.addFiles).toBe(true);
        await fc.asyncModelRun(() => ({ model: initialModel(), real: adapter }), cmds);
      }),
      { numRuns },
    );
  });
});
