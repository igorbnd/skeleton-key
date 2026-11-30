import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildAddPlan } from '../src/ui/forms/add-plan';
import { categoriesForSelection } from '../src/ui/forms/category-intersection';
import { appConfig, numRuns } from './arbitraries';

describe('ui-P50 add-plan: consistent with the category intersection', () => {
  it('ui-P50 add-plan: error code or plan with the right documentCount; CATEGORY_NOT_ALLOWED outside the intersection', () => {
    // **Validates: Requirements 11.2, 15.6, 15.7, 15.9**
    fc.assert(
      fc.property(
        appConfig,
        fc.array(fc.integer({ min: 0, max: 7 }), { maxLength: 4 }),
        fc.integer({ min: 0, max: 20 }),
        fc.option(fc.string(), { nil: '' }),
        fc.array(fc.string({ minLength: 1, maxLength: 8 }), { maxLength: 5 }),
        fc.string({ maxLength: 8 }),
        fc.constantFrom('one-document' as const, 'separate' as const),
        (config, picks, catPick, extraCat, names, title, mode) => {
          const typeIds = config.memberTypes.map((t) => t.id);
          const memberTypes = picks.map((i) => typeIds[i % typeIds.length]!);
          const memberIds = memberTypes.map((_, i) => `m${i}`);
          const catIds = config.categories.map((c) => c.id);
          const category = catPick < catIds.length ? catIds[catPick]! : (extraCat ?? '');
          const files = names.map((name) => ({ name }));
          const r = buildAddPlan(config, { memberIds, memberTypes, category, title, files, mode });
          const allowed = categoriesForSelection(config, memberTypes).some((c) => c.id === category);
          if (r.ok) {
            expect(allowed).toBe(true);
            expect(r.value.documentCount).toBe(mode === 'one-document' ? 1 : files.length);
          } else {
            expect(['NO_MEMBER_SELECTED', 'NO_CATEGORY', 'NO_FILES', 'CATEGORY_NOT_ALLOWED', 'TITLE_REQUIRED']).toContain(
              r.error.code,
            );
            // category outside the intersection (with members chosen and a category given) is always rejected
            if (category !== '' && !allowed && memberIds.length > 0) expect(r.error.code).toBe('CATEGORY_NOT_ALLOWED');
          }
        },
      ),
      { numRuns },
    );
  });
});
