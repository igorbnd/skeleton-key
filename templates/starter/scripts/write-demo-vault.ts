import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appConfig } from '../src/config';
import { demoVaultFiles } from '../src/demo-vault';
// Writes the static demo vault into public/demo-vault/. Same output on every run.
export function writeDemoVault(outDir: string): void {
  const files = demoVaultFiles({
    id: appConfig.id,
    name: appConfig.name,
    dataDir: appConfig.dataDir,
    folderTemplateId: appConfig.folderTemplates[0]?.id ?? 'default',
  });
  for (const f of files) {
    const target = join(outDir, f.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, f.content);
  }
}
const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) writeDemoVault(join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo-vault'));
