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

const keys = (o: object): string[] => Object.keys(o).sort();
const labels = { vaultName: 'a', member: 'b', documentTitle: 'c', fileLabel: 'd', dateTitle: 'e', note: 'f' };

describe('guide key documentation records', () => {
  it('ui-P68 guide-i18n: records match the runtime keys of a serialised example', () => {
    // Feature: folder-guide, Property 3: drift guard (record half)
    const v = JSON.parse(serializeVault(buildExampleVault(fixtureConfig, labels))) as Record<string, any>;
    expect(keys(v)).toEqual(keys(VAULT_KEY_DOCS));
    expect(keys(v['vault'])).toEqual(keys(VAULT_INFO_KEY_DOCS));
    expect(keys(v['members'][0])).toEqual(keys(MEMBER_KEY_DOCS));
    expect(keys(v['documents'][0])).toEqual(keys(DOCUMENT_KEY_DOCS));
    expect(keys(v['documents'][0].files[0])).toEqual(keys(DOC_FILE_KEY_DOCS));
    expect(keys(v['dates'][0])).toEqual(keys(DATE_KEY_DOCS));
    expect(keys(v['settings'])).toEqual(keys(SETTINGS_KEY_DOCS));
  });
});
