// Display name of a country code in the UI locale (Req 13.1). Falls back to the code itself.
/** Never throws: an unsupported locale or code gives the code back. */
export function countryDisplayName(code: string, locale: string): string {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'region' }).of(code);
    return name === undefined || name === '' ? code : name;
  } catch {
    return code;
  }
}

/** The picker's options: the given countries plus the current one, unique and sorted by code. */
export function pickerCountries(countries: readonly string[], current: string): string[] {
  return [...new Set([...countries, current])].sort();
}
