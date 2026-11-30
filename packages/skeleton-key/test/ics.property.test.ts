import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { escapeText, toIcs } from '../src/core/ics';
import type { IcsOptions } from '../src/core/ics';
import type { DateEntry, IsoDate } from '../src/core/schema';
import { dateEntry, isoDate, numRuns, unicodeStressString } from './arbitraries';

const options = (over: Partial<IcsOptions> = {}): IcsOptions => ({
  now: '2026-11-30T10:00:00Z',
  today: '2026-11-30' as IsoDate,
  discreet: false,
  resolveLeadDays: (e) => e.leadDays ?? 7,
  uidDomain: 'example.invalid',
  productId: '-//Example//Kit//EN',
  genericTitle: 'Reminder',
  ...over,
});

/** Minimal parser: split CRLF, unfold continuation lines, return logical lines. */
export function unfold(text: string): string[] {
  const physical = text.split('\r\n');
  expect(physical.pop()).toBe('');
  const logical: string[] = [];
  for (const line of physical) {
    if (line.startsWith(' ') && logical.length) logical[logical.length - 1] += line.slice(1);
    else logical.push(line);
  }
  return logical;
}

export function unescapeText(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '\\') {
      const n = s[++i];
      out += n === 'n' ? '\n' : (n ?? '');
    } else out += c;
  }
  return out;
}

const text = fc.oneof(
  unicodeStressString,
  fc.string({ unit: fc.constantFrom('a', ';', ',', '\\', '\n', '\r', 'n', 'я', '😀', ' '), maxLength: 120 }),
);
const withTitle = (title: string): DateEntry => ({
  id: 'e1',
  kind: 'k',
  date: '2027-01-15' as IsoDate,
  title,
  memberIds: [],
  documentIds: [],
  recurrence: null,
  done: false,
});

describe('ics properties', () => {
  // Feature: skeleton-key-core, Property 33: ICS text escaping round-trips
  // **Validates: Requirements 9.8**
  it('core-P33 ics: text escaping round-trips', () => {
    fc.assert(
      fc.property(text, (t) => {
        expect(unescapeText(escapeText(t))).toBe(t.replace(/\r\n|\r/g, '\n'));
        const logical = unfold(toIcs([withTitle(t)], options()).text);
        const summary = logical.find((l) => l.startsWith('SUMMARY:'))!;
        expect(unescapeText(summary.slice('SUMMARY:'.length))).toBe(t.replace(/\r\n|\r/g, '\n'));
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 34: ICS line folding is always valid UTF-8 within 75 octets
  // **Validates: Requirements 9.11**
  it('core-P34 ics: line folding is valid UTF-8 within 75 octets', () => {
    const long = fc.string({ unit: fc.constantFrom('я', '😀', 'a', 'é', '👨‍👩‍👧'), minLength: 0, maxLength: 150 });
    fc.assert(
      fc.property(fc.array(long, { maxLength: 4 }), (titles) => {
        const entries = titles.map((t, i) => ({ ...withTitle(t), id: `e${i}` }));
        const { text: out } = toIcs(entries, options());
        const bytes = new TextEncoder().encode(out);
        expect(() => new TextDecoder('utf-8', { fatal: true }).decode(bytes)).not.toThrow();
        expect(out.endsWith('\r\n')).toBe(true);
        expect(out.replace(/\r\n/g, '').includes('\n')).toBe(false);
        for (const line of out.split('\r\n').slice(0, -1)) {
          expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
        }
        const logical = unfold(out);
        entries.forEach((e) => {
          expect(logical).toContain(`SUMMARY:${escapeText(e.title)}`);
        });
      }),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 35: ICS UIDs are stable
  // **Validates: Requirements 9.6, 9.12**
  it('core-P35 ics: UIDs are stable across now and list order', () => {
    const uids = (out: string) => unfold(out).filter((l) => l.startsWith('UID:'));
    fc.assert(
      fc.property(
        fc.uniqueArray(dateEntry, { selector: (e) => e.id, maxLength: 8 }),
        fc.constantFrom('2026-11-30T10:00:00Z', '2030-01-01T00:00:00.123Z'),
        (entries, now2) => {
          const a = toIcs(entries, options()).text;
          const b = toIcs([...entries].reverse(), options({ now: now2 })).text;
          const expected = entries.filter((e) => !e.done).map((e) => `UID:${e.id}@example.invalid`);
          expect(uids(a).sort()).toEqual([...expected].sort());
          expect(uids(b).sort()).toEqual(uids(a).sort());
        },
      ),
      { numRuns },
    );
  });

  // Feature: skeleton-key-core, Property 36: Discreet mode leaks no identifying text
  // **Validates: Requirements 9.13**
  it('core-P36 ics: discreet mode leaks no identifying text', () => {
    const secret = fc.stringMatching(/^[A-Z][a-z]{7,10}Q[0-9]{3}$/);
    fc.assert(
      fc.property(fc.array(secret, { minLength: 1, maxLength: 4 }), isoDate, (titles, d) => {
        const entries = titles.map((t, i) => ({ ...withTitle(t), id: `e${i}`, date: d as IsoDate }));
        const { text: out } = toIcs(entries, options({ discreet: true }));
        for (const t of titles) expect(out).not.toContain(t);
        const logical = unfold(out);
        const shown = logical.filter((l) => l.startsWith('SUMMARY:') || l.startsWith('DESCRIPTION:'));
        expect(shown.length).toBe(entries.length * 3);
        for (const l of shown) expect(l.endsWith(':Reminder')).toBe(true);
      }),
      { numRuns },
    );
  });
});
