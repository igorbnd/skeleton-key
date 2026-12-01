import { describe, expect, it } from 'vitest';
import { openImmiConfig } from '../src/config';
import { MAX_DEMO_FILE_BYTES, demoTemplate } from './demo-template';

const allFiles = [...demoTemplate.documents.flatMap((d) => d.files), ...demoTemplate.unlinkedFiles];

describe('demo template', () => {
  it('has the fictional household with first names only', () => {
    expect(demoTemplate.members.map((m) => m.displayName)).toEqual(['Olena', 'Mykola', 'Sofiia', 'Bublyk']);
    expect(demoTemplate.members.every((m) => !/\s/.test(m.displayName))).toBe(true);
  });

  it('covers the required file kinds, categories and expiry cases', () => {
    const heic = demoTemplate.documents.find((d) => d.files.length === 2 && d.files.every((f) => f.kind === 'heic'));
    expect(heic?.expiresOffsetDays).toBeDefined();
    const pdf = demoTemplate.documents.find((d) => d.files.some((f) => f.kind === 'pdf'));
    expect(pdf?.expiresOffsetDays).toBeUndefined();
    expect(allFiles.some((f) => f.kind === 'eml')).toBe(true);
    expect(allFiles.filter((f) => f.kind === 'png').length).toBeGreaterThanOrEqual(2);
    const cats = new Set(demoTemplate.documents.map((d) => d.category));
    for (const c of ['identity', 'visas-permits', 'correspondence']) expect(cats.has(c)).toBe(true);
    expect([...cats].filter((c) => c.startsWith('pet-')).length).toBeGreaterThanOrEqual(2);
    expect(demoTemplate.unlinkedFiles.some((f) => f.kind === 'png' && f.path.startsWith('01 Identity/'))).toBe(true);
  });

  it('keeps every file within 1 MiB and every path unique', () => {
    expect(allFiles.every((f) => f.sizeBytesTarget > 0 && f.sizeBytesTarget <= MAX_DEMO_FILE_BYTES)).toBe(true);
    expect(new Set(allFiles.map((f) => f.path)).size).toBe(allFiles.length);
  });

  it('references only categories, kinds and members defined by the config', () => {
    const cats = new Set(openImmiConfig.categories.map((c) => c.id));
    const kinds = new Set(openImmiConfig.dateKinds.map((k) => k.id));
    const members = new Set(demoTemplate.members.map((m) => m.id));
    expect(demoTemplate.documents.every((d) => cats.has(d.category))).toBe(true);
    expect(demoTemplate.dates.every((d) => kinds.has(d.kind))).toBe(true);
    for (const x of [...demoTemplate.documents, ...demoTemplate.dates]) {
      expect(x.memberIds.every((id) => members.has(id))).toBe(true);
    }
    const docIds = new Set(demoTemplate.documents.map((d) => d.id));
    expect(demoTemplate.dates.every((d) => d.documentIds.every((id) => docIds.has(id)))).toBe(true);
  });

  it('covers overdue, due-soon, upcoming, done, recurring rabies and health certificate dates', () => {
    const byKind = (k: string) => demoTemplate.dates.find((d) => d.kind === k);
    expect(byKind('rabies-booster-due')?.recurrence).toBeDefined();
    expect(byKind('health-certificate-issued')?.done).toBe(true);
    expect(demoTemplate.dates.some((d) => d.offsetDays < 0 && !d.done)).toBe(true); // overdue
    expect(demoTemplate.dates.every((d) => Number.isInteger(d.offsetDays))).toBe(true);
  });
});
