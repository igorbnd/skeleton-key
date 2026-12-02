import { describe, expect, it } from 'vitest';
import { serializeVault } from '../src/core';
import {
  DATE_KEY_DOCS,
  DOCUMENT_KEY_DOCS,
  DOC_FILE_KEY_DOCS,
  MEMBER_KEY_DOCS,
  SETTINGS_KEY_DOCS,
  VAULT_INFO_KEY_DOCS,
  VAULT_KEY_DOCS,
  buildExampleVault,
} from '../src/ui/screens/guide/example-vault';
import { fixtureConfig } from './fixtures/config';

interface Parsed {
  vault: object;
  members: object[];
  documents: { files: object[] }[];
  dates: object[];
  settings: object;
}
const keys = (o: object): string[] => Object.keys(o).sort();
const labels = { vaultName: 'a', member: 'b', documentTitle: 'c', fileLabel: 'd', dateTitle: 'e', note: 'f' };

describe('guide key documentation records', () => {
  it('ui-P68 guide-i18n: records match the runtime keys of a serialised example', () => {
    // Feature: folder-guide, Property 3: drift guard (record half)
    const v = JSON.parse(serializeVault(buildExampleVault(fixtureConfig, labels))) as Parsed;
    expect(keys(v as object)).toEqual(keys(VAULT_KEY_DOCS));
    expect(keys(v.vault)).toEqual(keys(VAULT_INFO_KEY_DOCS));
    expect(keys(v.members[0] as object)).toEqual(keys(MEMBER_KEY_DOCS));
    expect(keys(v.documents[0] as object)).toEqual(keys(DOCUMENT_KEY_DOCS));
    expect(keys(v.documents[0]?.files[0] as object)).toEqual(keys(DOC_FILE_KEY_DOCS));
    expect(keys(v.dates[0] as object)).toEqual(keys(DATE_KEY_DOCS));
    expect(keys(v.settings)).toEqual(keys(SETTINGS_KEY_DOCS));
  });
});
