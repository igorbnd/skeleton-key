import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { err, ok } from '@skeleton-key/kit/core';
import type { AppConfig, IsoDate } from '@skeleton-key/kit/core';
import { generateDemoVault } from './generate.ts';
import type { GeneratorDeps, GeneratorErrorCode } from './generate.ts';
import type { DemoTemplate } from './types.ts';

// Requirements 11.3, 11.9, 11.10, 11.14, 11.15, 1.5.
// Output is limited to error codes and counts. Never print file names or paths.

export const HELP = `Usage: tsx scripts/write-demo-vault.ts [--regenerate-media] [--help]

Writes public/demo-vault/manifest.json and public/demo-vault/_openimmi/vault.json
with every date relative to today's local date. Runs on every build.

The specimen files (HEIC, PDF, PNG, EML) are committed and are NOT rewritten by default,
so a normal build needs no extra tools. They are tracked by .demo-vault.lock.json.

  --regenerate-media  Re-render and overwrite every specimen file, then update the lock.
                      Needs heif-enc (brew install libheif). Use it only after changing
                      the app's scripts/demo-template.ts.
  --help              Show this text.
`;

export type CliArgs = { help: boolean; regenerateMedia: boolean } | { unknown: true };

export function parseArgs(argv: readonly string[]): CliArgs {
  let help = false;
  let regenerateMedia = false;
  for (const a of argv) {
    if (a === '--help' || a === '-h') help = true;
    else if (a === '--regenerate-media') regenerateMedia = true;
    else return { unknown: true };
  }
  return { help, regenerateMedia };
}

export interface MediaLock {
  version: 1;
  /** Structural identity of every template file (no pixel content). */
  media: { path: string; kind: string; label: string | null; sizeBytesTarget: number }[];
  /** Encoder output length per HEIC file, in render order. Fingerprint sizes depend on it. */
  heicEncodedSizes: number[];
}

export const LOCK_FILE = '.demo-vault.lock.json';

export function templateFiles(template: DemoTemplate): DemoTemplate['unlinkedFiles'] {
  return [...template.documents.flatMap((d) => d.files), ...template.unlinkedFiles];
}

export function mediaIdentity(template: DemoTemplate): MediaLock['media'] {
  return templateFiles(template).map((f) => ({
    path: f.path,
    kind: f.kind,
    label: f.label ?? null,
    sizeBytesTarget: f.sizeBytesTarget,
  }));
}

export function buildLock(template: DemoTemplate, heicEncodedSizes: number[]): MediaLock {
  return { version: 1, media: mediaIdentity(template), heicEncodedSizes };
}

export type LockState = { kind: 'fresh'; lock: MediaLock } | { kind: 'missing' } | { kind: 'stale' };

/** Compares the lock text (or undefined) with the template's current file identities. */
export function checkLock(lockText: string | undefined, template: DemoTemplate): LockState {
  if (lockText === undefined) return { kind: 'missing' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(lockText);
  } catch {
    return { kind: 'stale' };
  }
  const l = parsed as Partial<MediaLock> | null;
  if (
    l === null ||
    typeof l !== 'object' ||
    l.version !== 1 ||
    !Array.isArray(l.media) ||
    !Array.isArray(l.heicEncodedSizes) ||
    !l.heicEncodedSizes.every((n) => Number.isSafeInteger(n) && n >= 0)
  ) {
    return { kind: 'stale' };
  }
  const heicCount = templateFiles(template).filter((f) => f.kind === 'heic').length;
  if (JSON.stringify(l.media) !== JSON.stringify(mediaIdentity(template)) || l.heicEncodedSizes.length !== heicCount) {
    return { kind: 'stale' };
  }
  return { kind: 'fresh', lock: l as MediaLock };
}

/**
 * Stand-in encoder for builds without heif-enc: returns zero bytes of the recorded length,
 * so fingerprint sizes match the committed files. Its output is never written to disk.
 */
export function lockedEncoder(sizes: readonly number[]): GeneratorDeps {
  let next = 0;
  return {
    encodeHeic: async (_bytes, label) => {
      if (label === 'probe') return ok(new Uint8Array(0));
      const n = sizes[next];
      next += 1;
      return n === undefined ? err<GeneratorErrorCode>('WATERMARK_FAILED') : ok(new Uint8Array(n));
    },
  };
}

/** Wraps an encoder and records each real (non-probe) output length. */
export function recordingEncoder(inner: GeneratorDeps, sizes: number[]): GeneratorDeps {
  return {
    encodeHeic: async (bytes, label) => {
      const r = await inner.encodeHeic(bytes, label);
      if (r.ok && label !== 'probe') sizes.push(r.value.length);
      return r;
    },
  };
}

export interface CliIo {
  readText(path: string): Promise<string | undefined>;
  writeFile(path: string, data: Uint8Array | string): Promise<void>;
  log(line: string): void;
}

export type CliCode = GeneratorErrorCode | 'USAGE' | 'MEDIA_LOCK_MISSING' | 'MEDIA_LOCK_STALE' | 'WRITE_FAILED';

export interface WriteDemoVaultOptions {
  /** The app's config: supplies the app id, name, data folder and the declared ids the template is checked against. */
  config: AppConfig;
  /** The app's demo template. */
  template: DemoTemplate;
  argv: readonly string[];
  today: IsoDate;
  /** Absolute path of `public/demo-vault`. */
  outDir: string;
  io: CliIo;
  encoder: GeneratorDeps;
}
/** @deprecated Use WriteDemoVaultOptions. */
export type CliOptions = WriteDemoVaultOptions;

/** Returns the process exit code. Prints only codes and counts. */
export async function runCli(o: WriteDemoVaultOptions): Promise<number> {
  const args = parseArgs(o.argv);
  if ('unknown' in args) {
    o.io.log('error USAGE (run with --help)');
    return 2;
  }
  if (args.help) {
    o.io.log(HELP);
    return 0;
  }
  const { config, template } = o;
  const lockPath = join(o.outDir, LOCK_FILE);
  let encoder: GeneratorDeps;
  const recorded: number[] = [];
  if (args.regenerateMedia) {
    encoder = recordingEncoder(o.encoder, recorded);
  } else {
    const state = checkLock(await o.io.readText(lockPath), template);
    if (state.kind !== 'fresh') {
      o.io.log(`error ${state.kind === 'missing' ? 'MEDIA_LOCK_MISSING' : 'MEDIA_LOCK_STALE'} (run with --regenerate-media)`);
      return 1;
    }
    encoder = lockedEncoder(state.lock.heicEncodedSizes);
  }
  const r = await generateDemoVault(o.today, template, config, encoder);
  if (!r.ok) {
    if (r.error.code === 'HEIF_ENCODER_MISSING') o.io.log('error HEIF_ENCODER_MISSING: install libheif (brew install libheif)');
    else o.io.log(`error ${r.error.code}`);
    return 1;
  }
  try {
    // The in-memory demo is seeded only from the manifest, so the vault metadata file must be listed in it.
    const vaultEntry = { path: `${config.dataDir}/vault.json` };
    const manifest = { files: [...r.value.manifest.files, vaultEntry].sort((a, b) => (a.path < b.path ? -1 : 1)) };
    await o.io.writeFile(join(o.outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    await o.io.writeFile(join(o.outDir, config.dataDir, 'vault.json'), r.value.vaultText);
    if (args.regenerateMedia) {
      for (const [path, content] of r.value.files) await o.io.writeFile(join(o.outDir, path), content);
      await o.io.writeFile(lockPath, `${JSON.stringify(buildLock(template, recorded), null, 2)}\n`);
    }
  } catch {
    o.io.log('error WRITE_FAILED');
    return 1;
  }
  o.io.log(
    args.regenerateMedia
      ? `ok: wrote vault.json, manifest.json and ${r.value.files.size} media files`
      : `ok: wrote vault.json and manifest.json (${r.value.files.size} media files unchanged)`,
  );
  return 0;
}

export function localIsoDate(d: Date): IsoDate {
  const p = (n: number, w = 2): string => String(n).padStart(w, '0');
  return `${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as IsoDate;
}

export const nodeIo: CliIo = {
  readText: async (path) => {
    try {
      return await readFile(path, 'utf8');
    } catch {
      return undefined;
    }
  },
  writeFile: async (path, data) => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  },
  // Build-time CLI output: codes and counts only.
  log: (line) => console.log(line),
};

/** Shared CLI entry for an app wrapper. Sets the exit code. The single clock read for the run happens here. */
export async function main(o: Pick<WriteDemoVaultOptions, 'config' | 'template' | 'outDir' | 'encoder'>): Promise<void> {
  try {
    process.exitCode = await runCli({ ...o, argv: process.argv.slice(2), today: localIsoDate(new Date()), io: nodeIo });
  } catch {
    process.exitCode = 1;
  }
}
