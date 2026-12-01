import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8');

interface WranglerCfg {
  main: string;
  assets: { binding: string; run_worker_first: string[]; not_found_handling: string };
  kv_namespaces: { binding: string; id: string }[];
  triggers: { crons: string[] };
  observability: { enabled: boolean };
}

describe('wrangler.jsonc', () => {
  const cfg = JSON.parse(read('../wrangler.jsonc')) as WranglerCfg;
  it('declares the worker, assets, KV, cron and observability', () => {
    expect(cfg.main).toBe('./worker/index.ts');
    expect(cfg.assets.binding).toBe('ASSETS');
    expect(cfg.assets.run_worker_first).toEqual(['/api/*']);
    expect(cfg.assets.not_found_handling).toBe('single-page-application');
    expect(cfg.kv_namespaces).toHaveLength(1);
    expect(cfg.kv_namespaces[0]?.binding).toBe('NEWS');
    expect(cfg.kv_namespaces[0]?.id).toMatch(/^[0-9a-f]{32}$/);
    expect(cfg.kv_namespaces[0]).not.toHaveProperty('remote');
    expect(cfg.triggers.crons).toEqual(['7 * * * *']);
    expect(cfg.observability.enabled).toBe(false);
  });
});

describe('worker/index.ts', () => {
  const text = read('../worker/index.ts');
  it('has fewer than 15 lines', () => {
    expect(text.trimEnd().split('\n').length).toBeLessThan(15);
  });
  it('imports only the kit news entry and the sources JSON', () => {
    const sf = ts.createSourceFile('index.ts', text, ts.ScriptTarget.Latest, true);
    const specs = sf.statements.filter(ts.isImportDeclaration).map((d) => (d.moduleSpecifier as ts.StringLiteral).text);
    expect(specs.sort()).toEqual(['../config/news-sources.json', '@skeleton-key/kit/news']);
    expect(text).toContain('export default createNewsWorker(');
  });
});

describe('public/_headers', () => {
  it('is unchanged from the committed pre-spec copy', () => {
    const hash = createHash('sha256').update(readFileSync(new URL('../public/_headers', import.meta.url))).digest('hex');
    expect(hash).toBe('11cdb132afe2b6495aa45e9475fccc4bc2e4972dd226c3e6bc92a1f3b9fee1d4');
  });
});
