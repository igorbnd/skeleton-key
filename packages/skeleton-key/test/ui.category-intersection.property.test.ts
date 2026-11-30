import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { categoriesFor } from '../src/core';
import { categoriesForSelection } from '../src/ui/forms/category-intersection';
import { appConfig, numRuns } from './arbitraries';

describe('ui-P50 category-intersection: offering is the intersection across selected member types', () => {
  it('ui-P50 category-intersection: equals the set intersection in config order', () => {
    // **Validates: Requirements 11.2, 15.6, 15.7, 15.9**
    fc.assert(
      fc.property(
        appConfig,
        fc.array(fc.integer({ min: 0, max: 7 }), { maxLength: 4 }),
        (config, picks) => {
          const ids = config.memberTypes.map((t) => t.id);
          const types = picks.map((i) => ids[i % ids.length]!);
          const got = categoriesForSelection(config, types).map((c) => c.id);
          const expected =
            types.length === 0
              ? config.categories.map((c) => c.id)
              : config.categories
                  .filter((c) => types.every((t) => categoriesFor(config, t).some((x) => x.id === c.id)))
                  .map((c) => c.id);
          expect(got).toEqual(expected);
        },
      ),
      { numRuns },
    );
  });
});
