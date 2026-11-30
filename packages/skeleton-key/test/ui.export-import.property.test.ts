import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { exportVaultText, importVaultText, summariseVault } from '../src/ui/forms/vault-io';
import { numRuns, unicodeStressString, vault } from './arbitraries';

describe('ui-P53 vault-io: export then import round-trips, and import never throws', () => {
  it('ui-P53 vault-io: import(export(v)) equals v with matching counts', () => {
    // **Validates: Requirements 19.10, 19.11**
    fc.assert(
      fc.property(vault(), (v) => {
        const r = importVaultText(exportVaultText(v), { id: v.app });
        expect(r.ok).toBe(true);
        if (r.ok) {
          expect(r.value.vault).toEqual(v);
          expect(r.value.summary).toEqual(summariseVault(v));
        }
      }),
      { numRuns },
    );
  });

  it('ui-P53 vault-io: a different app id gives WRONG_APP', () => {
    // **Validates: Requirements 19.10, 19.11**
    fc.assert(
      fc.property(vault(), (v) => {
        const r = importVaultText(exportVaultText(v), { id: `${v.app}-other` });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error).toEqual({ code: 'WRONG_APP' });
      }),
      { numRuns },
    );
  });

  it('ui-P53 vault-io: arbitrary strings never throw and return a Result', () => {
    // **Validates: Requirements 19.10, 19.11**
    fc.assert(
      fc.property(fc.oneof(fc.string(), unicodeStressString, fc.json(), fc.string({ unit: 'binary' })), (text) => {
        const r = importVaultText(text, { id: 'x' });
        expect(typeof r.ok).toBe('boolean');
        if (!r.ok && r.error.code === 'INVALID_VAULT') expect(typeof r.error.cause).toBe('string');
      }),
      { numRuns },
    );
  });
});
