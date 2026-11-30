import type { LocaleCode } from './types';

export function resolveLocale(
  stored: string | null,
  config: { readonly locales: Readonly<Record<string, unknown>> },
): { locale: LocaleCode; unsupported: boolean } {
  if (stored === null) return { locale: 'en', unsupported: false };
  if (stored === 'en' || Object.prototype.hasOwnProperty.call(config.locales, stored)) {
    return { locale: stored, unsupported: false };
  }
  return { locale: 'en', unsupported: true };
}
