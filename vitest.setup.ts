import { afterEach, beforeEach, expect } from 'vitest';
import {
  installNewsFetchGuard,
  isNewsTestPath,
  setFetchFake,
  uninstallNewsFetchGuard,
} from './packages/skeleton-key/test/support/news-fetch-guard';

// Default fast-check run count: 100 locally, 1000 in CI. An explicit FC_NUM_RUNS wins.
process.env['FC_NUM_RUNS'] ??= process.env['CI'] ? '1000' : '100';

// News tests (`news.*` files and news UI tests) never reach the network: global fetch is guarded.
beforeEach(() => {
  if (isNewsTestPath(expect.getState().testPath)) installNewsFetchGuard();
});
afterEach(() => {
  setFetchFake(null);
  uninstallNewsFetchGuard();
});
