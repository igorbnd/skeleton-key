/** NFC, case-fold, collapse whitespace. Used for ids and de-duplication. */
export function normaliseTitleForId(title: string): string {
  return title.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
}
