import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { resolveNewsCountry, toCountryCode, type CountryCode } from '../src/news';

const cc = (s: string) => toCountryCode(s) as CountryCode;
const numRuns = Number(process.env.FC_NUM_RUNS ?? 100);

describe('resolveNewsCountry priority rows', () => {
  const base = { explicit: null, suggestion: null, suggestionsDisabled: false, defaultCountry: cc('GB') };
  it('explicit wins over suggestion and default', () => {
    expect(resolveNewsCountry({ ...base, explicit: cc('UA'), suggestion: cc('DE') })).toEqual({ country: 'UA', source: 'explicit' });
  });
  it('suggestion is used when there is no explicit choice', () => {
    expect(resolveNewsCountry({ ...base, suggestion: cc('DE') })).toEqual({ country: 'DE', source: 'suggested' });
  });
  it('default is used when there is neither', () => {
    expect(resolveNewsCountry(base)).toEqual({ country: 'GB', source: 'default' });
  });
  it('disabled suggestions are ignored', () => {
    expect(resolveNewsCountry({ ...base, suggestion: cc('DE'), suggestionsDisabled: true })).toEqual({ country: 'GB', source: 'default' });
  });
  it('explicit still wins when suggestions are disabled', () => {
    expect(resolveNewsCountry({ ...base, explicit: cc('PL'), suggestionsDisabled: true })).toEqual({ country: 'PL', source: 'explicit' });
  });
});

const arbCode = fc.string({ unit: fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'), minLength: 2, maxLength: 2 }).map(cc);
const arbOpt = fc.option(arbCode, { nil: null });

/**
 * **Validates: Requirements 11.1, 11.2**
 */
describe('news-P65 country: priority is total and explicit wins', () => {
  it('news-P65 country: priority is total and explicit wins', () => {
    fc.assert(
      fc.property(arbOpt, arbOpt, fc.boolean(), arbCode, (explicit, suggestion, suggestionsDisabled, defaultCountry) => {
        const r = resolveNewsCountry({ explicit, suggestion, suggestionsDisabled, defaultCountry });
        if (explicit) return r.country === explicit && r.source === 'explicit';
        if (suggestion && !suggestionsDisabled) return r.country === suggestion && r.source === 'suggested';
        return r.country === defaultCountry && r.source === 'default';
      }),
      { numRuns },
    );
  });
});
