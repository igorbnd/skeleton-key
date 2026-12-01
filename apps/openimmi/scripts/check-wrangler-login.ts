// Deploy guard (requirements 10.5, 10.6). Stops with a clear code before anything is deployed:
// WRANGLER_NOT_LOGGED_IN when `wrangler whoami` fails, KV_NAMESPACE_MISSING when the NEWS
// namespace id in wrangler.jsonc is still the placeholder. It never logs in or creates anything.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KV_PLACEHOLDER = 'REPLACE_WITH_KV_NAMESPACE_ID';

export type GuardCode = 'WRANGLER_NOT_LOGGED_IN' | 'KV_NAMESPACE_MISSING';
export type WranglerRun = { status: number | null; output: string };
export type GuardDeps = {
  runWrangler: (args: string[]) => WranglerRun;
  readConfig: () => string;
};

export function newsNamespaceId(configText: string): string | null {
  // wrangler.jsonc has no comments today; strip full-line comments defensively before parsing.
  const json = configText.replace(/^\s*\/\/.*$/gm, '');
  try {
    const parsed = JSON.parse(json) as { kv_namespaces?: { binding?: string; id?: string }[] };
    return parsed.kv_namespaces?.find((n) => n.binding === 'NEWS')?.id ?? null;
  } catch {
    return null;
  }
}

/** Returns the failure code, or null when the deploy may continue. */
export function checkDeploy(deps: GuardDeps): GuardCode | null {
  const who = deps.runWrangler(['whoami']);
  const loggedIn = who.status === 0 && !/not authenticated|not logged in/i.test(who.output);
  if (!loggedIn) return 'WRANGLER_NOT_LOGGED_IN';
  const id = newsNamespaceId(deps.readConfig());
  if (id === null || id === '' || id === KV_PLACEHOLDER) return 'KV_NAMESPACE_MISSING';
  return null;
}

const MESSAGES: Record<GuardCode, string> = {
  WRANGLER_NOT_LOGGED_IN: 'WRANGLER_NOT_LOGGED_IN: run `wrangler login` yourself, then run the deploy again.',
  KV_NAMESPACE_MISSING:
    `KV_NAMESPACE_MISSING: create the namespace (\`wrangler kv namespace create NEWS\`) and put its id in wrangler.jsonc in place of ${KV_PLACEHOLDER}.`,
};

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..');
  const code = checkDeploy({
    runWrangler: (args) => {
      const r = spawnSync('wrangler', args, { encoding: 'utf8', shell: false, cwd: dir });
      return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
    },
    readConfig: () => readFileSync(join(dir, 'wrangler.jsonc'), 'utf8'),
  });
  if (code !== null) {
    console.error(MESSAGES[code]);
    process.exit(1);
  }
}
