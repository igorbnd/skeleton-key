import type { AppConfig } from '../../src/core/config';

/** A valid, domain-neutral config used by tests. */
export const fixtureConfig: AppConfig = {
  id: 'fixture',
  name: 'Fixture',
  locales: { en: { 'member.person': 'Person' }, uk: {} },
  memberTypes: [
    { id: 'alpha', label: 'member.alpha', plural: 'member.alphas', icon: 'user', fields: [] },
    { id: 'beta', label: 'member.beta', plural: 'member.betas', icon: 'box', fields: [{ id: 'tag', label: 'f.tag', kind: 'text' }] },
  ],
  categories: [
    { id: 'identity', label: 'c.identity', folderAliases: ['01 Identity'], icon: 'id' },
    { id: 'records', label: 'c.records', folderAliases: ['02 Records', 'Papers'], uploadFolder: '02 Records', icon: 'file', memberTypes: ['beta'] },
  ],
  dateKinds: [
    { id: 'expiry', label: 'd.expiry', defaultLeadDays: 30 },
    { id: 'booster', label: 'd.booster', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['beta'], officialLink: 'https://example.invalid/rule', officialNote: 'd.booster.note' },
  ],
  documentFields: [],
  dataDir: '_fixture',
  news: { defaultCountry: 'GB', sources: 'config/news-sources.json' },
  folderTemplates: [{ id: 'basic', label: 't.basic', folders: ['01 Identity', '02 Records'], officialLink: 'https://example.invalid/guide' }],
  theme: {},
  demoVault: 'demo-vault/manifest.json',
};
