import { defineApp } from '@skeleton-key/kit/core';
import type { AppConfig } from '@skeleton-key/kit/core';
import en from './locales/en.json';
import uk from './locales/uk.json';
export const appConfig: AppConfig = defineApp({
  id: '__APP_ID__',
  name: '__APP_NAME__',
  dataDir: '__DATA_DIR__',
  news: null,
  memberTypes: [{ id: 'item', label: 'c.item', plural: 'c.item.plural', icon: 'box', fields: [] }],
  categories: [
    { id: 'general', label: 'c.general', icon: 'file-text', folderAliases: ['01 General'] },
    { id: 'other', label: 'c.other', icon: 'folder', folderAliases: ['02 Other'] },
  ],
  dateKinds: [{ id: 'reminder', label: 'c.dateKind.reminder', defaultLeadDays: 14 }],
  documentFields: [],
  folderTemplates: [{ id: 'starter', label: 'c.template.starter', folders: ['01 General', '02 Other'] }],
  demoVault: 'demo-vault/manifest.json',
  theme: {},
  locales: { en, uk },
});
