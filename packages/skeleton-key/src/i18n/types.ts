import type enMessages from './locales/en.json';

export type LocaleCode = string;
/** Flat dotted keys mapped to ICU-lite templates. */
export type Messages = Readonly<Record<string, string>>;
/** Every key in the kit's English catalogue (Req 2.2). */
export type MessageKey = keyof typeof enMessages & string;
type StripPlural<K extends string> = K extends `${infer B}.other` ? B : never;
/** Base key of a plural group (the part before `.one`/`.other`, etc.). */
export type PluralKey = StripPlural<MessageKey>;

export type MessageParams = Readonly<Record<string, string | number>>;

export interface I18nDeps {
  onMissingKey?: (key: string, locale: LocaleCode) => void;
}

export interface Catalogue {
  readonly locale: LocaleCode;
  t(key: MessageKey, params?: MessageParams): string;
  tPlural(key: PluralKey, n: number, params?: MessageParams): string;
  readonly pluralCategories: readonly Intl.LDMLPluralRule[];
}
