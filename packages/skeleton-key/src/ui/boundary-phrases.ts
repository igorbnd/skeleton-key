/**
 * Phrases the kit's own message catalogues must never contain (product boundaries:
 * no eligibility language, no "you must", no government host names).
 * Used by `test/ui-guard.test.ts` and available to app tests via the `ui` entry point.
 */
export const BOUNDARY_PHRASES_EN: readonly RegExp[] = [
  /\byou\s+must\b/i,
  /\byou\s+need\s+to\b/i,
  /\byou\s+are\s+eligible\b/i,
  /\byou(?:'|\u2019)re\s+eligible\b/i,
  /\byou\s+have\s+to\b/i,
  /\byou\s+are\s+entitled\b/i,
];

export const BOUNDARY_PHRASES_UK: readonly RegExp[] = [
  /(?<!\p{L})ви\s+повинні(?!\p{L})/iu,
  /(?<!\p{L})ви\s+маєте\s+право(?!\p{L})/iu,
  /(?<!\p{L})ви\s+мусите(?!\p{L})/iu,
  /(?<!\p{L})вам\s+потрібно(?!\p{L})/iu,
  /(?<!\p{L})вам\s+необхідно(?!\p{L})/iu,
  /(?<!\p{L})вам\s+слід(?!\p{L})/iu,
  /(?<!\p{L})ви\s+відповідаєте\s+вимогам(?!\p{L})/iu,
  /(?<!\p{L})ви\s+маєте\s+право\s+на(?!\p{L})/iu,
];

/** Government host names, any host whose label is `gov`, `gouv` or `gob`, with an optional country suffix. */
export const GOVERNMENT_HOST_PATTERN: RegExp =
  /(?:[a-z0-9-]+\.)*\b(?:gov|gouv|gob)(?:\.[a-z]{2,3})?\b(?=[\s/:?#"'.,;)]|$)(?<=\.(?:gov|gouv|gob)(?:\.[a-z]{2,3})?)/i;

export const ALL_BOUNDARY_PATTERNS: readonly RegExp[] = [
  ...BOUNDARY_PHRASES_EN,
  ...BOUNDARY_PHRASES_UK,
  GOVERNMENT_HOST_PATTERN,
];

/** First boundary pattern a message violates, or `undefined`. */
export function findBoundaryViolation(message: string): string | undefined {
  for (const re of ALL_BOUNDARY_PATTERNS) {
    if (re.test(message)) return re.source;
  }
  return undefined;
}
