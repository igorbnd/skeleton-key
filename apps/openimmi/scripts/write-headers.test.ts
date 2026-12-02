import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildHeaders } from './write-headers';

// Requirements 12.1 to 12.5, 12.9. Baseline header tests live in scripts/write-headers.test.ts (shared).
describe('openimmi write-headers wrapper', () => {
  it('re-exports the shared generator and matches the committed public/_headers', () => {
    const committed = readFileSync(join(import.meta.dirname, '..', 'public', '_headers'), 'utf8');
    expect(committed).toBe(buildHeaders());
  });
});
