// Pure helpers for the News screen and its link cards (news-page).
import type { CountryCode } from '../../../news';
import { toCountryCode } from '../../../news';
import { serializeHash } from '../../app/route';
import type { Route } from '../../app/route';
import { countryDisplayName } from './country-name';

export interface NewsLinkInput {
  /** The stored explicit choice, in any shape: invalid values give no country. */
  explicitCountry: unknown;
  locale: string;
}
export interface NewsLinkModel {
  href: string;
  countryCode: CountryCode | null;
  /** Null exactly when `countryCode` is null. */
  countryName: string | null;
}

/** Total and pure: what the News_Link_Card shows. A country appears only after an explicit choice. */
export function newsLinkModel(input: NewsLinkInput): NewsLinkModel {
  const countryCode = toCountryCode(input.explicitCountry);
  return {
    href: serializeHash({ screen: 'news' }),
    countryCode,
    countryName: countryCode === null ? null : countryDisplayName(countryCode, input.locale),
  };
}

/** Where the News screen's back link goes: the dashboard with a session, the welcome page without. */
export function newsBackTarget(isOpen: boolean): Route {
  return isOpen ? { screen: 'dashboard' } : { screen: 'welcome' };
}
