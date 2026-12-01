// Pure logic of the news country choice and the "don't suggest my country" switch (Req 11.3 to 11.9, 14.2).
// React-free. Codes only: no value is ever put into an error.
import { toCountryCode } from '../../news';
import type { CountryCode } from '../../news';
import type { Vault } from '../../core';
/** Handle_Store key of the explicit country choice. */
export const NEWS_COUNTRY_PREF = 'newsCountry';
/** Handle_Store key of the "don't suggest my country" switch (stored as `true` or `false`). */
export const NEWS_SUGGESTION_DISABLED_PREF = 'newsSuggestionDisabled';
/** Raised only by the Settings control; stored values that fail validation are ignored silently. */
export type NewsSettingsErrorCode = 'INVALID_COUNTRY';
export interface NewsSettingsInput {
  /** Null while no vault is open. */
  vault: Vault | null;
  /** Raw Handle_Store values, `null` when absent. */
  storedCountry: string | null;
  storedSuggestionDisabled: string | null;
}
export interface NewsSettingsModel {
  /** The explicit choice, or null when none (or only an invalid stored value) exists. */
  explicit: CountryCode | null;
  suggestionsDisabled: boolean;
}
/** The vault value wins over the preference; an invalid stored value counts as absent. */
export function buildNewsSettingsModel(input: NewsSettingsInput): NewsSettingsModel {
  const fromVault = toCountryCode(input.vault?.settings.newsCountry);
  const explicit = fromVault ?? toCountryCode(input.storedCountry);
  const vaultFlag = input.vault?.settings.newsSuggestionDisabled;
  const disabled = typeof vaultFlag === 'boolean' ? vaultFlag : input.storedSuggestionDisabled === 'true';
  return { explicit, suggestionsDisabled: disabled };
}
export interface PrefWrite {
  key: string;
  value: string;
}
export type NewsChange =
  | { ok: true; prefWrite: PrefWrite; nextVault: Vault | null; country?: CountryCode }
  | { ok: false; code: NewsSettingsErrorCode };
export interface NewsWriteTarget {
  vault: Vault | null;
  /** True when a save reaches the folder directly or the in-memory demo, not a download. */
  vaultWritable: boolean;
}
const withSettings = (vault: Vault, patch: Partial<Vault['settings']>): Vault => ({
  ...vault,
  settings: { ...vault.settings, ...patch },
});
/** Validates the user's pick. The preference is always written; the vault only when it is writable. */
export function applyCountryChoice(raw: unknown, target: NewsWriteTarget): NewsChange {
  const country = toCountryCode(raw);
  if (country === null) return { ok: false, code: 'INVALID_COUNTRY' };
  const nextVault =
    target.vault !== null && target.vaultWritable ? withSettings(target.vault, { newsCountry: country }) : null;
  return { ok: true, country, prefWrite: { key: NEWS_COUNTRY_PREF, value: country }, nextVault };
}
export function applySuggestionToggle(disabled: boolean, target: NewsWriteTarget): NewsChange {
  const nextVault =
    target.vault !== null && target.vaultWritable
      ? withSettings(target.vault, { newsSuggestionDisabled: disabled })
      : null;
  return { ok: true, prefWrite: { key: NEWS_SUGGESTION_DISABLED_PREF, value: String(disabled) }, nextVault };
}
