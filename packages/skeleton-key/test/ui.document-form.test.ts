// Document form logic (Req 11.1, 11.6 to 11.8, 11.10, 11.11). Pure, no DOM.
import { describe, expect, it } from 'vitest';
import type { Document, IsoDate, RelPath, Vault } from '../src/core';
import { applyDraft, draftFromDocument, parseTags, replaceDocument, validateDraft } from '../src/ui/forms/document-form';
import { createEmptyVault } from '../src/storage/session/empty-vault';
import { fixtureAppConfig } from './arbitraries';
import { counterIds } from './support/stubs';

const config = fixtureAppConfig.twoTypes;
const doc: Document = {
  id: 'd1',
  files: [{ path: 'a/x.txt' as RelPath, fingerprint: { name: 'x.txt', size: 1, lastModified: 1 }, status: 'linked' }],
  reviewed: false,
  title: 'Alpha',
  category: 'uncategorised',
  memberIds: [],
  number: 'AB123456',
  expiresOn: '2027-01-01' as IsoDate,
  tags: ['one'],
  notes: 'n',
  fields: {},
};
const vault = (): Vault => ({ ...createEmptyVault(config, { now: () => 1, nextId: counterIds('v') }), documents: [doc] });

describe('document form', () => {
  it('rejects an empty title with TITLE_REQUIRED and bad dates with INVALID_DATE', () => {
    const d = { ...draftFromDocument(doc, config), title: '   ', issuedOn: '2027-02-30', expiresOn: 'soon' };
    expect(validateDraft(d, config, vault())).toEqual({
      title: 'TITLE_REQUIRED',
      issuedOn: 'INVALID_DATE',
      expiresOn: 'INVALID_DATE',
    });
    expect(validateDraft(draftFromDocument(doc, config), config, vault())).toEqual({});
  });

  it('applies the draft, drops emptied optional values, keeps ids and file paths', () => {
    const d = { ...draftFromDocument(doc, config), title: ' New ', number: '', expiresOn: '', tags: 'a, A, b,', labels: ['front'] };
    const next = applyDraft(doc, d, config, true);
    expect(next.title).toBe('New');
    expect('number' in next).toBe(false);
    expect('expiresOn' in next).toBe(false);
    expect(next.tags).toEqual(['a', 'b']);
    expect(next.reviewed).toBe(true);
    expect(next.files.map((f) => [f.path, f.label])).toEqual([['a/x.txt', 'front']]);
    expect(replaceDocument(vault(), next).documents).toEqual([next]);
  });

  it('parseTags trims, drops empties and repeats', () => {
    expect(parseTags(' x ,, X,y ')).toEqual(['x', 'y']);
  });
});
