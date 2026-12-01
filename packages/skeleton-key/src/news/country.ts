import type { CountryCode } from './types';

export type NewsCountrySource = 'explicit' | 'suggested' | 'default';

/** Priority: explicit choice, then the suggestion (unless disabled), then the default. */
export function resolveNewsCountry(input: {
  explicit: CountryCode | null;
  suggestion: CountryCode | null;
  suggestionsDisabled: boolean;
  defaultCountry: CountryCode;
}): { country: CountryCode; source: NewsCountrySource } {
  if (input.explicit) return { country: input.explicit, source: 'explicit' };
  if (!input.suggestionsDisabled && input.suggestion) {
    return { country: input.suggestion, source: 'suggested' };
  }
  return { country: input.defaultCountry, source: 'default' };
}
