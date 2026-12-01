// Test-only guard: news tests must never reach the real network (Requirement 16.3).
// Global `fetch` is replaced by a function that only calls an injected fake.
// Any other call rejects with `NETWORK_FORBIDDEN`. The message carries the code only, never the URL.
export class NetworkForbiddenError extends Error {
  readonly code = 'NETWORK_FORBIDDEN' as const;
  constructor() {
    super('NETWORK_FORBIDDEN');
    this.name = 'NetworkForbiddenError';
  }
}
export type FetchFake = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

let original: typeof fetch | undefined;
let installed = false;
let fake: FetchFake | null = null;

const guarded = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if (fake === null) return Promise.reject(new NetworkForbiddenError());
  return fake(input, init);
};

/** Replace the global `fetch` with the guard. Idempotent. */
export function installNewsFetchGuard(): void {
  if (installed) return;
  original = globalThis.fetch;
  globalThis.fetch = guarded as typeof fetch;
  installed = true;
}

/** Restore the original `fetch` and drop any injected fake. */
export function uninstallNewsFetchGuard(): void {
  if (!installed) return;
  if (original !== undefined) globalThis.fetch = original;
  original = undefined;
  fake = null;
  installed = false;
}

/** Satisfy guarded calls with `f`. Pass `null` to forbid again. */
export function setFetchFake(f: FetchFake | null): void {
  fake = f;
}

export function isNewsFetchGuardInstalled(): boolean {
  return installed;
}

/** True for test files that must run under the guard: `news.*` tests and news UI tests. */
export function isNewsTestPath(path: string | undefined): boolean {
  if (path === undefined) return false;
  const base = path.split(/[\\/]/).pop() ?? '';
  return /^news[.-]/.test(base) || /\.news[.-]/.test(base);
}
