import type { MessageKey } from '../../../i18n';
import {
  DATE_KEY_DOCS,
  DOCUMENT_KEY_DOCS,
  DOC_FILE_KEY_DOCS,
  MEMBER_KEY_DOCS,
  SETTINGS_KEY_DOCS,
  VAULT_INFO_KEY_DOCS,
  VAULT_KEY_DOCS,
} from './example-vault';

/** The field reference tables, in display order. */
export const FIELD_TABLES: readonly { heading: MessageKey; docs: Readonly<Record<string, MessageKey>> }[] = [
  { heading: 'ui.guide.fields.heading.vault', docs: VAULT_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.info', docs: VAULT_INFO_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.member', docs: MEMBER_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.document', docs: DOCUMENT_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.file', docs: DOC_FILE_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.date', docs: DATE_KEY_DOCS },
  { heading: 'ui.guide.fields.heading.settings', docs: SETTINGS_KEY_DOCS },
];
