import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clampPagerIndex } from '../src/ui/preview/pager';
import { arbPagerSequence, numRuns } from './arbitraries';

describe('ui-P59 pager: index stays in range and tracks a changing file count', () => {
  it('ui-P59 pager: index in [0, N-1] after every action, including count changes', () => {
    // **Validates: Requirements 13.8, 13.9**
    fc.assert(
      fc.property(arbPagerSequence, ({ initialCount, events }) => {
        let count = initialCount;
        let index = 0;
        for (const e of events) {
          if (e.kind === 'prev') index = clampPagerIndex(index - 1, count);
          else if (e.kind === 'next') index = clampPagerIndex(index + 1, count);
          else if (e.kind === 'set') index = clampPagerIndex(e.index, count);
          else {
            count = e.count;
            index = clampPagerIndex(index, count);
          }
          expect(index).toBeGreaterThanOrEqual(0);
          expect(index).toBeLessThanOrEqual(count - 1);
        }
      }),
      { numRuns: numRuns() },
    );
  });
  it('returns 0 when there are no files', () => {
    expect(clampPagerIndex(5, 0)).toBe(0);
  });
});
