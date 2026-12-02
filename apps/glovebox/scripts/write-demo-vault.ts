import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { err } from '@skeleton-key/kit/core';
import { main } from '../../../scripts/demo-vault/write-demo-vault.ts';
import type { GeneratorDeps, GeneratorErrorCode } from '../../../scripts/demo-vault/generate.ts';
import { gloveboxConfig } from '../src/config';
import { demoTemplate } from './demo-template';

// Thin wrapper: the generator and CLI are shared in `scripts/demo-vault/`.
// Glovebox's demo vault has no HEIC specimens, so this encoder is never used for real output.
const noHeic: GeneratorDeps = {
  encodeHeic: async () => err<GeneratorErrorCode>('HEIF_ENCODER_MISSING'),
};

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo-vault');
  void main({ config: gloveboxConfig, template: demoTemplate, outDir, encoder: noHeic });
}
