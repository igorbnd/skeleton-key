import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { defineApp } from '@skeleton-key/kit/core';
import { openImmiConfig } from './config';

// Property 60 (app-P60). Validates: Requirements 5.12, 3.5.
const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);

describe('app-P60 config: date kind invariants', () => {
  it('app-P60 config: date kind invariants', () => {
    expect(openImmiConfig.dateKinds.length).toBeGreaterThan(0);
    fc.assert(
      fc.property(fc.constantFrom(...openImmiConfig.dateKinds), (kind) => {
        expect(Number.isSafeInteger(kind.defaultLeadDays)).toBe(true);
        expect(kind.defaultLeadDays).toBeGreaterThanOrEqual(0);
        if (kind.officialLink !== undefined) {
          expect(kind.officialLink.startsWith('https://www.gov.uk/')).toBe(true);
        }
        expect(() => defineApp(openImmiConfig)).not.toThrow();
      }),
      { numRuns },
    );
  });
});
