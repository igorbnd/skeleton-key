// Conformance harness: builds every adapter kind from one seed and runs shared behaviour checks.
import { describe, expect, it } from 'vitest';
import { toRelPath } from '../../src/core';
import type { RelPath } from '../../src/core';
import { FileInputAdapter } from '../../src/storage/file-input/adapter';
import type { DirectoryInputFile } from '../../src/storage/file-input/adapter';
import { FsAccessAdapter } from '../../src/storage/fs-access/adapter';
import { MemoryAdapter } from '../../src/storage/memory/adapter';
import type { AdapterDeps, VaultAdapter } from '../../src/storage/types';
import { STORAGE_DATA_DIR } from '../arbitraries';
import type { SeedFile } from '../arbitraries';
import { FakeDirectoryHandle } from './fake-directory-handle';
import { stubHasher } from './stubs';

export type { SeedFile };

export interface HarnessAdapter {
  name: 'fs-access' | 'file-input' | 'memory';
  adapter: VaultAdapter;
  /** Texts handed to the download hook (file-input only). */
  downloads: string[];
}

export interface SeedOptions {
  /** Content of `<dataDir>/vault.json`, if the folder already has one. */
  vaultText?: string;
  now?: () => number;
}

const ROOT_NAME = 'Root';

function depsFor(now: () => number): AdapterDeps {
  return { dataDir: STORAGE_DATA_DIR, sha256: stubHasher, now };
}

function withVault(files: readonly SeedFile[], vaultText: string | undefined): SeedFile[] {
  if (vaultText === undefined) return [...files];
  return [...files, { path: `${STORAGE_DATA_DIR}/vault.json`, content: vaultText, lastModified: 1_700_000_000_000 }];
}

export function makeMemory(files: readonly SeedFile[], opts: SeedOptions = {}): VaultAdapter {
  const seed: Record<string, { bytes: string; lastModified: number }> = {};
  for (const f of withVault(files, opts.vaultText)) seed[f.path] = { bytes: f.content, lastModified: f.lastModified };
  return MemoryAdapter.fromFiles(seed, { ...depsFor(opts.now ?? (() => 1_700_000_000_000)), displayName: ROOT_NAME });
}

export function makeFsAccess(files: readonly SeedFile[], opts: SeedOptions = {}): { adapter: VaultAdapter; handle: FakeDirectoryHandle } {
  const handle = new FakeDirectoryHandle({ name: ROOT_NAME });
  for (const f of withVault(files, opts.vaultText)) handle.seedFile(f.path, f.content, f.lastModified);
  return { adapter: FsAccessAdapter.fromHandle(handle, depsFor(opts.now ?? (() => 1_700_000_000_000))), handle };
}

export function makeFileInput(files: readonly SeedFile[], opts: SeedOptions = {}): { adapter: VaultAdapter; downloads: string[] } {
  const downloads: string[] = [];
  // A directory input cannot represent an empty folder, so an empty seed gets a dotfile the scan skips.
  const seeded = withVault(files, opts.vaultText);
  if (seeded.length === 0) seeded.push({ path: '.keep', content: '', lastModified: 1_700_000_000_000 });
  const list = seeded.map((f) => {
    const rel = `${ROOT_NAME}/${f.path}`;
    const file = new File([f.content], f.path.split('/').pop() ?? f.path, { lastModified: f.lastModified });
    Object.defineProperty(file, 'webkitRelativePath', { value: rel });
    return file as DirectoryInputFile;
  });
  const made = FileInputAdapter.fromFileList(list, {
    ...depsFor(opts.now ?? (() => 1_700_000_000_000)),
    download: (_name, text) => {
      downloads.push(text);
    },
  });
  if (!made.ok) throw new Error(`file-input seed failed: ${String(made.error)}`);
  return { adapter: made.value, downloads };
}

/** One adapter of each kind, all built from the same seed. */
export function makeAll(files: readonly SeedFile[], opts: SeedOptions = {}): HarnessAdapter[] {
  const fs = makeFsAccess(files, opts);
  const fi = makeFileInput(files, opts);
  return [
    { name: 'fs-access', adapter: fs.adapter, downloads: [] },
    { name: 'file-input', adapter: fi.adapter, downloads: fi.downloads },
    { name: 'memory', adapter: makeMemory(files, opts), downloads: [] },
  ];
}

export const rel = (s: string): RelPath => {
  const r = toRelPath(s);
  if (!r.ok) throw new Error('bad path');
  return r.value;
};

const FIXED_SEED: SeedFile[] = [
  { path: '01 Docs/letter.txt', content: 'hello', lastModified: 1_700_000_000_001 },
  { path: '01 Docs/sub/scan.pdf', content: 'pdf-bytes', lastModified: 1_700_000_000_002 },
  { path: 'root.md', content: '# root', lastModified: 1_700_000_000_003 },
  { path: '.DS_Store', content: 'junk', lastModified: 1_700_000_000_004 },
  { path: '.git/config', content: 'x', lastModified: 1_700_000_000_005 },
  { path: `${STORAGE_DATA_DIR}/note.txt`, content: 'data', lastModified: 1_700_000_000_006 },
];
const EXPECTED_PATHS = ['01 Docs/letter.txt', '01 Docs/sub/scan.pdf', 'root.md'];

const KINDS = ['fs-access', 'file-input', 'memory'] as const;

/** Capability-independent behaviour runs on all three adapters. Write behaviour runs only where capabilities allow. */
export function describeConformance(): void {
  describe.each(KINDS)('adapter conformance: %s', (kind) => {
    const build = (opts: SeedOptions = {}): HarnessAdapter => {
      const found = makeAll(FIXED_SEED, opts).find((h) => h.name === kind);
      if (!found) throw new Error('missing harness adapter');
      return found;
    };

    it('reports its kind and a bare display name', () => {
      const { adapter } = build();
      expect(adapter.kind).toBe(kind);
      expect(adapter.displayName).toBe(ROOT_NAME);
    });

    it('lists the same sorted files and applies the scanning exclusions', async () => {
      const listed = await build().adapter.listFiles();
      expect(listed.ok && listed.value.map((e) => e.path)).toEqual(EXPECTED_PATHS);
      expect(listed.ok && listed.value.map((e) => e.name)).toEqual(['letter.txt', 'scan.pdf', 'root.md']);
    });

    it('returns FOLDER_TOO_LARGE rather than a partial list', async () => {
      const listed = await build().adapter.listFiles({ maxFiles: 2 });
      expect(listed).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
    });

    it('reads file bytes and returns NOT_FOUND for a missing path', async () => {
      const { adapter } = build();
      const blob = await adapter.readFile(rel('01 Docs/letter.txt'));
      expect(blob.ok && (await blob.value.text())).toBe('hello');
      const missing = await adapter.readFile(rel('nope.txt'));
      expect(missing).toEqual({ ok: false, error: 'NOT_FOUND' });
    });

    it('reports no vault when none exists, and the text when it does', async () => {
      const none = await build().adapter.readVault();
      expect(none).toEqual({ ok: true, value: null });
      const some = await build({ vaultText: '{"a":1}' }).adapter.readVault();
      expect(some.ok && some.value?.text).toBe('{"a":1}');
    });

    it('delivers a save the way its capabilities say', async () => {
      const h = build();
      const { adapter } = h;
      const out = await adapter.writeVault('{"v":2}', null);
      expect(out.ok).toBe(true);
      if (!out.ok) return;
      if (adapter.capabilities.write === 'download') {
        expect(out.value).toEqual({ kind: 'downloaded' });
        expect(h.downloads).toEqual(['{"v":2}']);
      } else {
        expect(out.value.kind).toBe(adapter.capabilities.write === 'memory' ? 'in-memory' : 'written');
        const back = await adapter.readVault();
        expect(back.ok && back.value?.text).toBe('{"v":2}');
      }
    });

    it('adds files create-only where addFiles is set, otherwise UNSUPPORTED', async () => {
      const { adapter } = build();
      const target = rel('01 Docs/new.txt');
      const first = await adapter.addFile(target, new Blob(['fresh']));
      if (!adapter.capabilities.addFiles) {
        expect(first).toEqual({ ok: false, error: 'UNSUPPORTED' });
        return;
      }
      expect(first.ok && first.value.path).toBe(target);
      const again = await adapter.addFile(target, new Blob(['other']));
      expect(again).toEqual({ ok: false, error: 'ALREADY_EXISTS' });
      const blob = await adapter.readFile(target);
      expect(blob.ok && (await blob.value.text())).toBe('fresh');
    });

    it('creates folders only where createFolders is set, otherwise UNSUPPORTED', async () => {
      const { adapter } = build();
      const made = await adapter.createFolders([rel('02 New')]);
      if (adapter.capabilities.createFolders) expect(made.ok).toBe(true);
      else expect(made).toEqual({ ok: false, error: 'UNSUPPORTED' });
    });
  });
}
