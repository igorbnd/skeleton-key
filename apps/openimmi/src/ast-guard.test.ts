import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findBoundaryImports, findNetworkAndConsole, listAppSources } from '../../../scripts/ast-guard';

// Requirements 13.3, 13.5 (no network calls, no console in app code).
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(appDir, '..', '..');

describe('openimmi AST guard', () => {
  it('inspects src and scripts', () => {
    const files = listAppSources(appDir).map((f) => path.relative(appDir, f));
    expect(files).toContain(path.join('src', 'config.ts'));
    expect(files.some((f) => f.startsWith('scripts' + path.sep))).toBe(true);
  });

  it('has no fetch, XMLHttpRequest, sendBeacon or console use in src, worker or scripts', () => {
    expect(findNetworkAndConsole(appDir)).toEqual([]);
  });

  it('imports no other app and no kit-internal path', () => {
    expect(findBoundaryImports(appDir, repoRoot)).toEqual([]);
  });
});
