// Deploy guard: stops with a clear message when wrangler is not logged in.
// The human must run `wrangler login`; this script never retries or logs in.
import { spawnSync } from 'node:child_process';

const result = spawnSync('wrangler', ['whoami'], { encoding: 'utf8', shell: false });
const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
const loggedIn = result.status === 0 && !/not authenticated|not logged in/i.test(output);

if (!loggedIn) {
  console.error('WRANGLER_NOT_LOGGED_IN: run `wrangler login` yourself, then run the deploy again.');
  process.exit(1);
}
