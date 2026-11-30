// Shared fast-check arbitraries. Populated by the skeleton-key-core spec.
import fc from 'fast-check';

export const numRuns = Number(process.env['FC_NUM_RUNS'] ?? 100);

/** ISO calendar date YYYY-MM-DD between 1900 and 2100. */
export const isoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));
