import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runDeployGuard } from '../../../scripts/check-deploy';

// Thin wrapper over the shared deploy guard, pointed at this app's wrangler.jsonc.
export { checkDeploy, newsNamespaceId, KV_PLACEHOLDER } from '../../../scripts/check-deploy';
export type { GuardCode, GuardDeps, WranglerRun } from '../../../scripts/check-deploy';

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) runDeployGuard(join(dirname(fileURLToPath(import.meta.url)), '..'));
