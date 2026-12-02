import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { err, ok } from '@skeleton-key/kit/core';
import { main } from '../../../scripts/demo-vault/write-demo-vault.ts';
import type { GeneratorDeps, GeneratorErrorCode } from '../../../scripts/demo-vault/generate.ts';
import { openImmiConfig } from '../src/config';
import { demoTemplate } from './demo-template';

// Thin wrapper: the generator and CLI are shared in `scripts/demo-vault/`. Only the HEIC encoder lives here,
// because OpenImmi is the only app whose demo vault has HEIC specimens.

/** Real encoder: shells out to heif-enc, which reads PNG. Missing binary -> HEIF_ENCODER_MISSING. */
export const heifEncEncoder: GeneratorDeps = {
  encodeHeic: async (pngBytes) => {
    const dir = await mkdtemp(join(tmpdir(), 'demo-heic-'));
    const input = join(dir, 'in.png');
    const output = join(dir, 'out.heic');
    try {
      await writeFile(input, pngBytes);
      const code = await new Promise<'ok' | 'missing' | 'failed'>((resolve) => {
        execFile('heif-enc', ['-q', '80', '-o', output, input], (e) => {
          if (e === null) resolve('ok');
          else resolve((e as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'failed');
        });
      });
      if (code === 'missing') return err<GeneratorErrorCode>('HEIF_ENCODER_MISSING');
      if (code === 'failed') return err<GeneratorErrorCode>('WATERMARK_FAILED');
      return ok(new Uint8Array(await readFile(output)));
    } catch {
      return err<GeneratorErrorCode>('WATERMARK_FAILED');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  },
};

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo-vault');
  void main({ config: openImmiConfig, template: demoTemplate, outDir, encoder: heifEncEncoder });
}
