import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// Doc coverage (requirements 11.6, 11.7). Lives in scripts/ so the kit never depends on docs/.
const root = resolve(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(resolve(root, rel), 'utf8');

export type DocCode = 'DOC_EXPORT_MISSING' | 'DOC_FIELD_MISSING';
export interface DocGap { code: DocCode; name: string }

/** Public export names pinned in public-api.test.ts (core list, runtime key lists, ui exports). */
export function pinnedExports(apiTestSource: string): string[] {
  const names = new Set<string>();
  const quoted = (block: string): void => {
    for (const m of block.matchAll(/'([A-Za-z_][A-Za-z0-9_]*)'/g)) names.add(m[1] as string);
  };
  const documented = /const documented = \[([\s\S]*?)\];/.exec(apiTestSource);
  if (documented) quoted(documented[1] as string);
  for (const m of apiTestSource.matchAll(/toEqual\(\s*\[([\s\S]*?)\]\s*\)/g)) quoted(m[1] as string);
  for (const m of apiTestSource.matchAll(/ui\['([A-Za-z_][A-Za-z0-9_]*)'\]/g)) names.add(m[1] as string);
  return [...names].sort();
}

/** AppConfig field names, read from the interface in the core config source. */
export function appConfigFields(configSource: string): string[] {
  const body = /export interface AppConfig \{([\s\S]*?)\n\}/.exec(configSource)?.[1] ?? '';
  const fields: string[] = [];
  for (const line of body.split('\n')) {
    const m = /^ {2}([A-Za-z_][A-Za-z0-9_]*)\??:/.exec(line);
    if (m) fields.push(m[1] as string);
  }
  return fields;
}

export function docGaps(doc: string, exportNames: readonly string[], fields: readonly string[]): DocGap[] {
  const gaps: DocGap[] = [];
  for (const name of exportNames) {
    if (!new RegExp(`(^|[^A-Za-z0-9_])${name}([^A-Za-z0-9_]|$)`).test(doc)) gaps.push({ code: 'DOC_EXPORT_MISSING', name });
  }
  for (const name of fields) {
    if (!doc.includes('`' + name + '`')) gaps.push({ code: 'DOC_FIELD_MISSING', name });
  }
  return gaps;
}

const describeGaps = (gaps: DocGap[]): string => gaps.map((g) => `${g.code}: ${g.name}`).join('\n');

describe('foundation doc coverage', () => {
  const exportNames = pinnedExports(read('packages/skeleton-key/test/public-api.test.ts'));
  const fields = appConfigFields(read('packages/skeleton-key/src/core/config/index.ts'));

  it('reads a plausible set of exports and fields from the real sources', () => {
    expect(exportNames).toEqual(expect.arrayContaining(['defineApp', 'openSession', 'createNewsWorker', 'FlagIcon']));
    expect(fields).toEqual(expect.arrayContaining(['id', 'dataDir', 'demoVault', 'tagline']));
  });

  it('docs/foundation.md mentions every pinned public export', () => {
    const gaps = docGaps(read('docs/foundation.md'), exportNames, []);
    expect(describeGaps(gaps)).toBe('');
  });

  it('docs/foundation.md mentions every AppConfig field', () => {
    const gaps = docGaps(read('docs/foundation.md'), [], fields);
    expect(describeGaps(gaps)).toBe('');
  });

  it('reports DOC_EXPORT_MISSING and the name when an export is not mentioned', () => {
    const doc = 'Uses `defineApp` and `openSession`.';
    expect(docGaps(doc, ['defineApp', 'openSession', 'createNewsWorker'], [])).toEqual([
      { code: 'DOC_EXPORT_MISSING', name: 'createNewsWorker' },
    ]);
  });

  it('reports DOC_FIELD_MISSING and the name when a field is not mentioned', () => {
    const doc = '| `id` | string |\n| `name` | string |';
    expect(docGaps(doc, [], ['id', 'name', 'dataDir'])).toEqual([{ code: 'DOC_FIELD_MISSING', name: 'dataDir' }]);
  });
});
