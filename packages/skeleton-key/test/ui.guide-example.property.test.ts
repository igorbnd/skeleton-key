import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseVault, serializeVault, validateAppConfig } from '../src/core';
import { EXAMPLE_ANNOTATIONS, buildExampleVault, exampleVaultText } from '../src/ui/screens/guide/example-vault';
import { appConfigVariant, numRuns } from './arbitraries';

const labels = fc.record({
  vaultName: fc.string({ unit: 'grapheme' }),
  member: fc.string({ unit: 'grapheme' }),
  documentTitle: fc.string({ unit: 'grapheme' }),
  fileLabel: fc.string({ unit: 'grapheme' }),
  dateTitle: fc.string({ unit: 'grapheme' }),
  note: fc.string({ unit: 'grapheme' }),
});

function resolve(json: unknown, pointer: string): boolean {
  let cur: unknown = json;
  for (const part of pointer.split('/').slice(1)) {
    if (cur === null || typeof cur !== 'object' || !(part in (cur as object))) return false;
    cur = (cur as Record<string, unknown>)[part];
  }
  return true;
}

describe('guide example vault', () => {
  it('ui-P67 guide-example: round-trips through parseVault', () => {
    // Feature: folder-guide, Property 2: the example vault always round-trips through parseVault
    fc.assert(
      fc.property(appConfigVariant, labels, (config, l) => {
        expect(validateAppConfig(config).ok).toBe(true);
        const v = buildExampleVault(config, l);
        const text = serializeVault(v);
        const parsed = parseVault(text);
        expect(parsed.ok).toBe(true);
        if (parsed.ok) expect(parsed.value).toEqual(v);
        expect(serializeVault(v)).toBe(text);
        expect(v.app).toBe(config.id);
        const result = exampleVaultText(config, l);
        expect(result).toEqual({ ok: true, value: text });
        const json: unknown = JSON.parse(text);
        for (const a of EXAMPLE_ANNOTATIONS) expect(resolve(json, a.pointer), a.pointer).toBe(true);
      }),
      { numRuns },
    );
  });
});
