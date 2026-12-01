// DOM test helper: mounts SkeletonKeyApp with no network, no IndexedDB and no real clock.
// The demo vault is served by an injected `fetch` that reads a manifest built from in-memory fixtures,
// which `MemoryAdapter.fromManifest` turns into `MemoryAdapter.fromFiles`.
import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import type { AppConfig } from '../../src/core';
import type { FetchLike } from '../../src/storage';
import { SkeletonKeyApp } from '../../src/ui/app/skeleton-key-app';
import type { SessionEnv } from '../../src/ui/app/session-provider';
import { counterIds } from './stubs';

export const TEST_BASE_URL = 'https://app.test/';
export const TEST_TODAY = '2026-12-01';

/** Demo files: path to text content. Served from `<base>/demo/<path>`, manifest at `demo/manifest.json`. */
export type DemoFixtures = Record<string, string>;

export const defaultDemoFixtures: DemoFixtures = { '01 Group A/note.txt': 'hello' };

/** A fetch that answers only same-origin demo URLs. Anything else is a failed request. */
export function fakeFetch(fixtures: DemoFixtures, requested: string[] = []): FetchLike {
  const enc = new TextEncoder();
  const respond = (body: unknown, bytes?: Uint8Array) =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(body),
      arrayBuffer: () => {
        const b = bytes ?? new Uint8Array();
        return Promise.resolve(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
      },
    });
  return (url) => {
    requested.push(url);
    const prefix = `${TEST_BASE_URL}demo/`;
    if (url === `${prefix}manifest.json`) {
      return respond({ files: Object.keys(fixtures).map((path) => ({ path })) });
    }
    if (url.startsWith(prefix)) {
      const path = decodeURIComponent(url.slice(prefix.length));
      const text = fixtures[path];
      if (text !== undefined) return respond(null, enc.encode(text));
    }
    return Promise.reject(new Error('NETWORK_BLOCKED'));
  };
}

export interface MountOptions {
  config: AppConfig;
  hash?: string;
  fixtures?: DemoFixtures;
  /** Receives every URL the injected fetch was asked for. */
  requested?: string[];
  /** Replaces the default fetch, for example to fail the demo manifest. */
  fetch?: FetchLike;
  /** Extra session env, for example an `indexedDB` so preferences persist. */
  env?: Partial<SessionEnv>;
}

export interface Mounted extends RenderResult {
  requested: string[];
}

export function mountApp(opts: MountOptions): Mounted {
  const requested = opts.requested ?? [];
  window.location.hash = opts.hash ?? '';
  const env: SessionEnv = {
    // No picker, no directory input, no document: the app is in demo-only mode.
    capabilityEnv: { isSecureContext: true },
    fetch: opts.fetch ?? fakeFetch(opts.fixtures ?? defaultDemoFixtures, requested),
    baseUrl: TEST_BASE_URL,
    clock: { now: () => Date.parse(`${TEST_TODAY}T12:00:00Z`), today: () => TEST_TODAY as never },
    randomId: counterIds('t'),
    ...opts.env,
  };
  const result = render(<SkeletonKeyApp config={opts.config} env={env} />);
  return Object.assign(result, { requested });
}
