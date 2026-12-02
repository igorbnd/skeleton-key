// Deploy guard shared by every app. Stops with a clear code before anything is deployed:
// WRANGLER_NOT_LOGGED_IN when `wrangler whoami` fails, KV_NAMESPACE_MISSING when wrangler.jsonc declares
// `kv_namespaces` and an id is the placeholder, empty or absent. Apps without KV skip the second check.
// It never logs in or creates anything.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const KV_PLACEHOLDER = 'REPLACE_WITH_KV_NAMESPACE_ID';

export type GuardCode = 'WRANGLER_NOT_LOGGED_IN' | 'KV_NAMESPACE_MISSING';
export type WranglerRun = { status: number | null; output: string };
export type GuardDeps = {
  runWrangler: (args: string[]) => WranglerRun;
  readConfig: () => string;
};

type KvEntry = { binding?: string; id?: string };

function parseConfig(configText: string): { kv_namespaces?: KvEntry[] } | null {
  // Strip full-line comments defensively before parsing.
  const json = configText.replace(/^\s*\/\/.*$/gm, '');
  try {
    const parsed: unknown = JSON.parse(json);
    return typeof parsed === 'object' && parsed !== null ? (parsed as { kv_namespaces?: KvEntry[] }) : null;
  } catch {
    return null;
  }
}

export function newsNamespaceId(configText: string): string | null {
  return parseConfig(configText)?.kv_namespaces?.find((n) => n.binding === 'NEWS')?.id ?? null;
}

/** True when the config declares a `kv_namespaces` key. Unparseable text counts as declared (fail closed). */
export function declaresKv(configText: string): boolean {
  const parsed = parseConfig(configText);
  return parsed === null ? true : 'kv_namespaces' in parsed;
}

function kvIdsValid(configText: string): boolean {
  const entries = parseConfig(configText)?.kv_namespaces;
  if (!Array.isArray(entries) || entries.length === 0) return false;
  return entries.every((n) => typeof n.id === 'string' && n.id !== '' && n.id !== KV_PLACEHOLDER);
}

/** Returns the failure code, or null when the deploy may continue. */
export function checkDeploy(deps: GuardDeps): GuardCode | null {
  const who = deps.runWrangler(['whoami']);
  const loggedIn = who.status === 0 && !/not authenticated|not logged in/i.test(who.output);
  if (!loggedIn) return 'WRANGLER_NOT_LOGGED_IN';
  const config = deps.readConfig();
  if (declaresKv(config) && !kvIdsValid(config)) return 'KV_NAMESPACE_MISSING';
  return null;
}

export const MESSAGES: Record<GuardCode, string> = {
  WRANGLER_NOT_LOGGED_IN: 'WRANGLER_NOT_LOGGED_IN: run `wrangler login` yourself, then run the deploy again.',
  KV_NAMESPACE_MISSING:
    `KV_NAMESPACE_MISSING: create the namespace (\`wrangler kv namespace create NEWS\`) and put its id in wrangler.jsonc in place of ${KV_PLACEHOLDER}.`,
};

/** CLI body for an app wrapper. Exits 1 with the code's message on failure. */
export function runDeployGuard(appDir: string): void {
  const code = checkDeploy({
    runWrangler: (args) => {
      const r = spawnSync('wrangler', args, { encoding: 'utf8', shell: false, cwd: appDir });
      return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
    },
    readConfig: () => readFileSync(join(appDir, 'wrangler.jsonc'), 'utf8'),
  });
  if (code !== null) {
    console.error(MESSAGES[code]);
    process.exit(1);
  }
}
