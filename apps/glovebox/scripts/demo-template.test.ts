import { describe, expect, it } from 'vitest';
import { gloveboxConfig } from '../src/config';
import { MAX_DEMO_FILE_BYTES, demoTemplate } from './demo-template';

const allFiles = [...demoTemplate.documents.flatMap((d) => d.files), ...demoTemplate.unlinkedFiles];

describe('glovebox demo template', () => {
  it('has one vehicle and one property', () => {
    expect(demoTemplate.members.map((m) => m.type).sort()).toEqual(['property', 'vehicle']);
  });
  it('uses PDF, PNG and EML only, within 1 MiB, with unique paths', () => {
    expect(allFiles.every((f) => ['pdf', 'png', 'eml'].includes(f.kind))).toBe(true);
    expect(allFiles.every((f) => f.sizeBytesTarget > 0 && f.sizeBytesTarget <= MAX_DEMO_FILE_BYTES)).toBe(true);
    expect(new Set(allFiles.map((f) => f.path)).size).toBe(allFiles.length);
  });
  it('covers at least five categories defined by the config, and one annual recurrence', () => {
    const cats = new Set(demoTemplate.documents.map((d) => d.category));
    expect(cats.size).toBeGreaterThanOrEqual(5);
    const known = new Set(gloveboxConfig.categories.map((c) => c.id));
    expect([...cats].every((c) => known.has(c))).toBe(true);
    expect(demoTemplate.dates.some((d) => d.recurrence?.unit === 'year' && d.recurrence.every === 1)).toBe(true);
  });
});
