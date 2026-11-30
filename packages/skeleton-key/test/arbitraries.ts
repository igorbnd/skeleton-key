// Shared fast-check arbitraries. Populated by the skeleton-key-core spec.
import fc from 'fast-check';
import type { AppConfig } from '../src/core/config';
import type { DateEntry, DiskFile, Document, IsoDate, Member, RelPath, Vault } from '../src/core/schema';

export const numRuns = Number(process.env['FC_NUM_RUNS'] ?? 100);

/** ISO calendar date YYYY-MM-DD between 1900 and 2100. */
export const isoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10));

const SEGMENT_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789 -_.';

/** Raw path-like input for `toRelPath`: mixes separators, `.`/`..` segments and leading slashes. */
export const relPathString: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      { weight: 8, arbitrary: fc.stringMatching(/^[a-z0-9][a-z0-9 _-]{0,11}$/) },
      { weight: 1, arbitrary: fc.constantFrom('.', '..', '') },
      { weight: 1, arbitrary: fc.string({ unit: fc.constantFrom(...SEGMENT_CHARS), maxLength: 8 }) },
    ),
    { minLength: 1, maxLength: 5 },
  )
  .chain((segs) =>
    fc.tuple(fc.constantFrom('/', '\\'), fc.boolean()).map(([sep, lead]) => (lead ? sep : '') + segs.join(sep)),
  );

/** Recurrence rule: usually valid, occasionally invalid (zero, negative, fractional, bad unit). */
export const recurrenceRule: fc.Arbitrary<{ every: number; unit: 'month' | 'year' }> = fc.oneof(
  { weight: 9, arbitrary: fc.record({ every: fc.integer({ min: 1, max: 36 }), unit: fc.constantFrom('month', 'year') }) },
  {
    weight: 1,
    arbitrary: fc.record({
      every: fc.oneof(fc.constant(0), fc.integer({ min: -5, max: -1 }), fc.double({ min: 0.1, max: 5, noNaN: true })),
      unit: fc.constantFrom('month', 'year', 'week' as 'month'),
    }),
  },
);

/** Valid recurrence rule only. */
export const validRecurrenceRule: fc.Arbitrary<{ every: number; unit: 'month' | 'year' }> = fc.record({
  every: fc.integer({ min: 1, max: 36 }),
  unit: fc.constantFrom('month', 'year'),
});

/** Strings with Cyrillic, combining marks and emoji. */
export const unicodeStressString: fc.Arbitrary<string> = fc
  .array(
    fc.oneof(
      fc.string({ unit: fc.integer({ min: 0x0410, max: 0x044f }).map((c) => String.fromCodePoint(c)), maxLength: 6 }),
      fc.string({ unit: fc.constantFrom('e\u0301', 'a\u0308', 'n\u0303', 'и\u0306', 'o\u0302', '\u0301'), maxLength: 3 }),
      fc.string({ unit: fc.constantFrom('😀', '🐕', '👨‍👩‍👧', '🇬🇧', '🔑', '💀'), maxLength: 3 }),
      fc.string({ unit: fc.constantFrom(...'abcxyz019 '), maxLength: 4 }),
    ),
    { maxLength: 5 },
  )
  .map((parts) => parts.join(''));

/** DateEntry with valid ISO dates and valid recurrence (or null). */
export const dateEntry: fc.Arbitrary<DateEntry> = fc.record(
  {
    id: fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/),
    kind: fc.constantFrom('expiry', 'application', 'appointment', 'decision', 'renewal-window', 'custom'),
    date: isoDate as fc.Arbitrary<IsoDate>,
    title: unicodeStressString,
    memberIds: fc.array(fc.stringMatching(/^m[0-9]{1,2}$/), { maxLength: 3 }),
    documentIds: fc.array(fc.stringMatching(/^d[0-9]{1,2}$/), { maxLength: 3 }),
    leadDays: fc.integer({ min: 0, max: 90 }),
    recurrence: fc.oneof(fc.constant(null), validRecurrenceRule),
    done: fc.boolean(),
  },
  { requiredKeys: ['id', 'kind', 'date', 'title', 'memberIds', 'documentIds', 'recurrence', 'done'] },
);

const word = fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/);

export const member: fc.Arbitrary<Member> = fc.record({
  id: fc.stringMatching(/^m[0-9]{1,3}$/),
  type: fc.constantFrom('a', 'b'),
  displayName: unicodeStressString,
  color: fc.constantFrom('amber', 'teal', 'rose'),
  fields: fc.dictionary(word, fc.oneof(fc.string({ maxLength: 6 }), fc.integer(), fc.boolean()), { maxKeys: 3 }),
});

/** Path segments chosen so the joined path is always already a valid RelPath. */
const pathArb: fc.Arbitrary<RelPath> = fc
  .array(fc.stringMatching(/^[a-z0-9][a-z0-9 _-]{0,7}$/), { minLength: 1, maxLength: 3 })
  .map((segs) => segs.join('/') as RelPath);

const docFile = fc.record(
  {
    path: pathArb,
    label: word,
    fingerprint: fc.record({ name: word, size: fc.nat({ max: 1e7 }), lastModified: fc.nat({ max: 2e12 }) }),
    status: fc.constantFrom('linked' as const, 'missing' as const),
  },
  { requiredKeys: ['path', 'fingerprint', 'status'] },
);

export interface VaultOptions {
  maxMembers?: number;
  maxDocuments?: number;
  maxDates?: number;
}

/**
 * A consistent Vault: unique ids, unique paths across documents, memberIds that
 * all resolve. Parameterised so tests can then mutate exactly one field.
 */
export function vault(opts: VaultOptions = {}): fc.Arbitrary<Vault> {
  const { maxMembers = 3, maxDocuments = 4, maxDates = 4 } = opts;
  return fc
    .uniqueArray(member, { selector: (m) => m.id, maxLength: maxMembers })
    .chain((members) => {
      const ids = members.map((m) => m.id);
      const memberIds = ids.length ? fc.subarray(ids) : fc.constant<string[]>([]);
      const document: fc.Arbitrary<Document> = fc.record(
        {
          id: fc.stringMatching(/^d[0-9]{1,3}$/),
          files: fc.array(docFile, { minLength: 1, maxLength: 3 }),
          reviewed: fc.boolean(),
          title: unicodeStressString,
          category: fc.constantFrom('x', 'y', 'uncategorised'),
          memberIds,
          number: word,
          issuedOn: isoDate as fc.Arbitrary<IsoDate>,
          expiresOn: isoDate as fc.Arbitrary<IsoDate>,
          tags: fc.array(word, { maxLength: 3 }),
          notes: unicodeStressString,
          fields: fc.dictionary(word, fc.string({ maxLength: 5 }), { maxKeys: 2 }),
        },
        { requiredKeys: ['id', 'files', 'reviewed', 'title', 'category', 'memberIds', 'tags', 'notes', 'fields'] },
      );
      const entry = dateEntry.chain((e) => memberIds.map((mids) => ({ ...e, memberIds: mids })));
      return fc.tuple(
        fc.uniqueArray(document, { selector: (d) => d.id, maxLength: maxDocuments }),
        fc.uniqueArray(entry, { selector: (e) => e.id, maxLength: maxDates }),
        fc.record(
          {
            discreetCalendarTitles: fc.boolean(),
            locale: fc.constantFrom('en', 'uk'),
            leadDaysByKind: fc.dictionary(word, fc.nat({ max: 90 }), { maxKeys: 2 }),
          },
          { requiredKeys: [] },
        ),
        fc.record({ id: word, name: unicodeStressString, createdAt: fc.constant('2026-01-01T00:00:00Z'), template: word }, { requiredKeys: ['id', 'name', 'createdAt'] }),
        word,
      ).map(([documents, dates, settings, meta, app]): Vault => {
        // Paths must be unique across documents: keep the first holder of each path.
        const seen = new Set<string>();
        const fixed = documents.map((d) => ({
          ...d,
          files: d.files.filter((f) => !seen.has(f.path) && seen.add(f.path)),
        }));
        return {
          schemaVersion: 1,
          app,
          vault: meta,
          members,
          documents: fixed.filter((d) => d.files.length > 0),
          dates,
          settings,
        };
      });
    });
}

/** A file on disk; optionally sharing size and lastModified with a given fingerprint. */
export function diskFile(share?: { size: number; lastModified: number }): fc.Arbitrary<DiskFile> {
  return fc
    .record({
      path: pathArb,
      size: share ? fc.constant(share.size) : fc.nat({ max: 1e7 }),
      lastModified: share ? fc.constant(share.lastModified) : fc.nat({ max: 2e12 }),
    })
    .map((f) => ({ ...f, name: f.path.split('/').pop() ?? f.path }));
}

/** A valid, domain-neutral AppConfig. Folder templates only list aliases of existing categories. */
export const appConfig: fc.Arbitrary<AppConfig> = fc
  .tuple(
    fc.uniqueArray(fc.constantFrom('ma', 'mb', 'mc', 'md'), { minLength: 1, maxLength: 3 }),
    fc.integer({ min: 1, max: 4 }),
    fc.integer({ min: 0, max: 4 }),
  )
  .chain(([types, nCats, nKinds]) => {
    const typeSubset = fc.option(fc.subarray(types, { minLength: 1 }), { nil: undefined });
    const category = (i: number) =>
      fc.record(
        {
          id: fc.constant(`grp${i}`),
          label: fc.constant(`c.${i}`),
          folderAliases: fc.constant([`${String(i + 1).padStart(2, '0')} grp${i}`, `alias${i}`]),
          icon: fc.constant('i'),
          memberTypes: typeSubset,
        },
        { requiredKeys: ['id', 'label', 'folderAliases', 'icon'] },
      );
    const kind = (i: number) =>
      fc.record(
        {
          id: fc.constant(`kind${i}`),
          label: fc.constant(`k.${i}`),
          defaultLeadDays: fc.nat({ max: 90 }),
          memberTypes: typeSubset,
          officialLink: fc.constant('https://example.invalid/x'),
        },
        { requiredKeys: ['id', 'label', 'defaultLeadDays'] },
      );
    return fc.tuple(
      fc.constant(types),
      fc.tuple(...Array.from({ length: nCats }, (_, i) => category(i))),
      fc.tuple(...Array.from({ length: nKinds }, (_, i) => kind(i))),
      fc.constantFrom(null, { defaultCountry: 'GB', sources: 's.json' }),
      fc.stringMatching(/^_[a-z0-9-]{1,8}$/),
    );
  })
  .chain(([types, cats, kinds, news, dataDir]) => {
    const aliases = cats.flatMap((c) => c.folderAliases);
    return fc.array(fc.subarray(aliases, { minLength: 0 }), { maxLength: 3 }).map(
      (folderSets): AppConfig => ({
        id: 'generated',
        name: 'Generated',
        locales: {},
        memberTypes: types.map((id) => ({ id, label: `m.${id}`, plural: `m.${id}s`, icon: 'u', fields: [] })),
        categories: cats as AppConfig['categories'],
        dateKinds: kinds as AppConfig['dateKinds'],
        documentFields: [],
        dataDir: dataDir as AppConfig['dataDir'],
        news,
        folderTemplates: folderSets.map((folders, i) => ({ id: `t${i}`, label: `t.${i}`, folders })),
        theme: {},
        demoVault: 'demo/manifest.json',
      }),
    );
  });
