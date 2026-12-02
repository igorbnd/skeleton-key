// Shared fast-check arbitraries. Populated by the skeleton-key-core spec.
import fc from 'fast-check';
import type { AppConfig } from '../src/core/config';
import type { DateEntry, DiskFile, Document, IsoDate, Member, RelPath, Vault } from '../src/core/schema';

export const numRuns = Number(process.env['FC_NUM_RUNS'] ?? 100);

/** ISO calendar date YYYY-MM-DD between 1900 and 2100. */
export const isoDate = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2100-12-31T00:00:00Z'), noInvalidDate: true })
  .map((d) => d.toISOString().slice(0, 10) as IsoDate);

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
            newsCountry: fc.stringMatching(/^[A-Z]{2}$/),
            newsSuggestionDisabled: fc.boolean(),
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

// ---------------------------------------------------------------------------
// Storage arbitraries (vault-storage spec).
// ---------------------------------------------------------------------------

/** A file to seed into a folder. `path` is raw (may be NFD) and uses forward slashes. */
export interface SeedFile {
  path: string;
  content: string;
  lastModified: number;
}

export const STORAGE_DATA_DIR = '_testdata' as const;

const dirSegment = fc.stringMatching(/^[a-z0-9][a-z0-9 _-]{0,7}$/).filter((s) => !s.endsWith(' '));
const baseName = fc.stringMatching(/^[a-z0-9][a-z0-9_-]{0,7}$/);
const fileExt = fc.constantFrom('txt', 'pdf', 'jpg', 'md');
const junkFileName = fc.constantFrom(
  '.DS_Store',
  'Thumbs.db',
  'desktop.ini',
  'notes.gdoc',
  'sheet.gsheet',
  'swap.crswap',
  '~$draft.txt',
  '.hidden.txt',
);
const dirPath = fc.array(dirSegment, { maxLength: 3 });
const mtime = fc.integer({ min: 1_000_000_000_000, max: 1_900_000_000_000 });
const content = fc.string({ unit: 'grapheme-ascii', maxLength: 12 });

const join = (dirs: readonly string[], name: string): string => [...dirs, name].join('/');

const ordinaryFile: fc.Arbitrary<SeedFile> = fc
  .tuple(dirPath, baseName, fileExt, content, mtime)
  .map(([dirs, base, ext, c, m]) => ({ path: join(dirs, `${base}.${ext}`), content: c, lastModified: m }));

const junkFile: fc.Arbitrary<SeedFile> = fc
  .tuple(dirPath, junkFileName, content, mtime)
  .map(([dirs, name, c, m]) => ({ path: join(dirs, name), content: c, lastModified: m }));

const dotDirFile: fc.Arbitrary<SeedFile> = fc
  .tuple(dirPath, fc.constantFrom('.git', '.cache', '.trash'), dirPath, baseName, content, mtime)
  .map(([pre, dot, post, base, c, m]) => ({
    path: [...pre, dot, ...post, `${base}.txt`].join('/'),
    content: c,
    lastModified: m,
  }));

const dataDirFile: fc.Arbitrary<SeedFile> = fc
  .tuple(fc.constantFrom('note.txt', 'backups/old.json', 'conflicts/c.json'), content, mtime)
  .map(([rest, c, m]) => ({ path: `${STORAGE_DATA_DIR}/${rest}`, content: c, lastModified: m }));

/** Two files in one folder whose names differ only in Unicode normalisation form (NFC vs NFD). */
const nfcNfdPair: fc.Arbitrary<SeedFile[]> = fc
  .tuple(dirPath, baseName, fc.constantFrom('é', 'ü', 'ñ', 'å'), content, content, mtime, mtime)
  .map(([dirs, base, ch, c1, c2, m1, m2]) => [
    { path: join(dirs, `${base}${ch.normalize('NFC')}.txt`), content: c1, lastModified: m1 },
    { path: join(dirs, `${base}${ch.normalize('NFD')}.txt`), content: c2, lastModified: m2 },
  ]);

function uniqueByRawPath(files: SeedFile[]): SeedFile[] {
  const seen = new Set<string>();
  const out: SeedFile[] = [];
  for (const f of files) {
    if (seen.has(f.path)) continue;
    seen.add(f.path);
    out.push(f);
  }
  return out;
}

/** True when a file path is also used as a directory by another seed (would be invalid on a real disk). */
function hasFileDirClash(files: readonly SeedFile[]): boolean {
  const filePaths = new Set(files.map((f) => f.path));
  for (const f of files) {
    const parts = f.path.split('/');
    for (let i = 1; i < parts.length; i++) {
      if (filePaths.has(parts.slice(0, i).join('/'))) return true;
    }
  }
  return false;
}

/**
 * A folder seed that mixes ordinary nested files, junk files, dotfile folders,
 * data-folder files and NFC/NFD name pairs. Raw paths are unique.
 */
export const arbSeededFolder: fc.Arbitrary<SeedFile[]> = fc
  .tuple(
    fc.array(ordinaryFile, { maxLength: 8 }),
    fc.array(junkFile, { maxLength: 3 }),
    fc.array(dotDirFile, { maxLength: 2 }),
    fc.array(dataDirFile, { maxLength: 2 }),
    fc.array(nfcNfdPair, { maxLength: 2 }),
  )
  .map(([a, b, c, d, e]) => uniqueByRawPath([...a, ...b, ...c, ...d, ...e.flat()]))
  .filter((files) => !hasFileDirClash(files));

export interface ScanFolder {
  files: SeedFile[];
  maxFiles: number;
}

/**
 * A folder seed for scan tests plus a `maxFiles` limit that is sometimes below,
 * sometimes at and sometimes above the number of listable files.
 */
export const arbScanFolder: fc.Arbitrary<ScanFolder> = fc
  .tuple(arbSeededFolder, fc.integer({ min: -2, max: 2 }), fc.boolean())
  .map(([files, delta, small]) => {
    const listable = new Set(
      files
        .filter((f) => {
          const parts = f.path.split('/').map((s) => s.normalize('NFC'));
          const last = parts[parts.length - 1] ?? '';
          if (parts[0]?.toLowerCase() === STORAGE_DATA_DIR) return false;
          if (parts.some((s) => s.startsWith('.'))) return false;
          return !(last.startsWith('~$') || /^(thumbs\.db|desktop\.ini)$/i.test(last) || /\.(crswap|gdoc|gsheet)$/i.test(last));
        })
        .map((f) => f.path.normalize('NFC').toLowerCase()),
    ).size;
    return { files, maxFiles: small ? Math.max(0, listable + delta) : 5_000 };
  });

// ---------------------------------------------------------------------------
// UI arbitraries (skeleton-key-ui spec). Neutral words only (domain-free).
// ---------------------------------------------------------------------------

const fixtureBase = {
  locales: {},
  documentFields: [{ id: 'ref', label: 'f.ref', kind: 'text' as const }],
  theme: {},
  demoVault: 'demo/manifest.json',
  folderTemplates: [{ id: 'basic', label: 't.basic', folders: ['01 Group A', '02 Group B'] }],
} satisfies Partial<AppConfig>;

const fixtureCategories: AppConfig['categories'] = [
  { id: 'grp-a', label: 'c.a', folderAliases: ['01 Group A', 'group a'], icon: 'i' },
  { id: 'grp-b', label: 'c.b', folderAliases: ['02 Group B', 'group b'], icon: 'i', memberTypes: ['alpha'] },
];

/** Fixed, valid, domain-neutral configs: `two-types` has two member types and news; `one-type-no-news` has one and `news: null`. */
export const fixtureAppConfig: { twoTypes: AppConfig; oneTypeNoNews: AppConfig } = {
  twoTypes: {
    ...fixtureBase,
    id: 'fixture-two',
    name: 'Fixture Two',
    memberTypes: [
      { id: 'alpha', label: 'm.alpha', plural: 'm.alphas', icon: 'u', fields: [{ id: 'tag', label: 'f.tag', kind: 'text' }] },
      { id: 'beta', label: 'm.beta', plural: 'm.betas', icon: 'u', fields: [] },
    ],
    categories: fixtureCategories,
    dateKinds: [
      { id: 'expiry', label: 'k.expiry', defaultLeadDays: 30 },
      { id: 'renewal', label: 'k.renewal', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['alpha'] },
    ],
    dataDir: '_fixture-two',
    news: { defaultCountry: 'XX', sources: 'config/sources.json' },
  },
  oneTypeNoNews: {
    ...fixtureBase,
    id: 'fixture-one',
    name: 'Fixture One',
    memberTypes: [{ id: 'alpha', label: 'm.alpha', plural: 'm.alphas', icon: 'u', fields: [] }],
    categories: fixtureCategories.slice(0, 1),
    folderTemplates: [{ id: 'basic', label: 't.basic', folders: ['01 Group A'] }],
    dateKinds: [{ id: 'expiry', label: 'k.expiry', defaultLeadDays: 30 }],
    dataDir: '_fixture-one',
    news: null,
  },
};

export interface VaultWithConfig {
  config: AppConfig;
  vault: Vault;
}

/**
 * A config paired with a vault whose app id, member types, document categories
 * and date kinds all exist in that config. Documents use only categories
 * allowed for their members' types.
 */
export function arbVaultWithConfig(opts: VaultOptions = {}): fc.Arbitrary<VaultWithConfig> {
  return fc
    .tuple(fc.constantFrom(fixtureAppConfig.twoTypes, fixtureAppConfig.oneTypeNoNews), vault(opts), fc.nat())
    .map(([config, v, salt]) => {
      const typeIds = config.memberTypes.map((t) => t.id);
      const members = v.members.map((m, i) => ({ ...m, type: typeIds[(i + salt) % typeIds.length] ?? 'alpha' }));
      const typeOf = new Map(members.map((m) => [m.id, m.type]));
      const documents = v.documents.map((d, i) => {
        const types = d.memberIds.map((id) => typeOf.get(id));
        const allowed = config.categories.filter(
          (c) => !c.memberTypes || types.every((t) => t !== undefined && c.memberTypes?.includes(t)),
        );
        const category = allowed[(i + salt) % Math.max(1, allowed.length)]?.id ?? 'uncategorised';
        return { ...d, category };
      });
      const dates = v.dates.map((e, i) => {
        const types = e.memberIds.map((id) => typeOf.get(id));
        const allowed = config.dateKinds.filter(
          (k) => !k.memberTypes || types.every((t) => t !== undefined && k.memberTypes?.includes(t)),
        );
        return { ...e, kind: allowed[(i + salt) % Math.max(1, allowed.length)]?.id ?? 'expiry' };
      });
      return { config, vault: { ...v, app: config.id, members, documents, dates } };
    });
}

/** Resource-timing-like entries: URLs from a small origin x path x query set, plus malformed strings. */
export const resourceOrigins = [
  'https://app.example',
  'http://localhost:5173',
  'https://other.example',
  'https://cdn.example:8443',
] as const;
export const arbResourceEntries: fc.Arbitrary<{ name: string; initiatorType: string }[]> = fc.array(
  fc.record({
    name: fc.oneof(
      {
        weight: 8,
        arbitrary: fc
          .tuple(
            fc.constantFrom(...resourceOrigins),
            fc.constantFrom('', '/', '/a.js', '/api/news', '/x/y/z.png'),
            fc.constantFrom('', '?q=1', '?a=b&c=d'),
            fc.constantFrom('', '#frag', '#a/b'),
          )
          .map(([o, p, q, h]) => `${o}${p}${q}${h}`),
      },
      { weight: 2, arbitrary: fc.constantFrom('', 'not a url', '/relative/path', '://x', 'http://', 'a b c') },
    ),
    initiatorType: fc.constantFrom('script', 'img', 'fetch', 'link', 'css', ''),
  }),
  { maxLength: 40 },
);

/** Pager events: previous, next, set index, or the document's file count changing. */
export type PagerEvent =
  | { kind: 'prev' }
  | { kind: 'next' }
  | { kind: 'set'; index: number }
  | { kind: 'count'; count: number };
export const arbPagerSequence: fc.Arbitrary<{ initialCount: number; events: PagerEvent[] }> = fc.record({
  initialCount: fc.integer({ min: 1, max: 12 }),
  events: fc.array(
    fc.oneof(
      fc.constant<PagerEvent>({ kind: 'prev' }),
      fc.constant<PagerEvent>({ kind: 'next' }),
      fc.integer({ min: -50, max: 50 }).map((index): PagerEvent => ({ kind: 'set', index })),
      fc.integer({ min: 1, max: 12 }).map((count): PagerEvent => ({ kind: 'count', count })),
    ),
    { maxLength: 60 },
  ),
});

// ---- news sources config (news-feed task 3.3) ----
const newsHosts = ['www.example.test', 'news.example.net', 'feeds.example.org'] as const;
/** Two ASCII letters, upper or lower case. */
export const arbCountryCode: fc.Arbitrary<string> = fc
  .tuple(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('')), fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split('')))
  .map(([a, b]) => a + b);
export type ArbFeedSourceConfig = { id: string; url: string; include?: string[]; exclude?: string[] };
const arbTerms = fc.array(fc.stringMatching(/^[a-z]{1,8}$/), { maxLength: 4 });
export const arbFeedSourceConfig: fc.Arbitrary<ArbFeedSourceConfig> = fc
  .record(
    {
      id: fc.stringMatching(/^[a-z][a-z0-9-]{0,8}$/),
      url: fc
        .tuple(fc.constantFrom(...newsHosts), fc.stringMatching(/^[a-z0-9/]{0,12}$/))
        .map(([h, p]) => `https://${h}/${p}`),
      include: arbTerms,
      exclude: arbTerms,
    },
    { requiredKeys: ['id', 'url'] },
  );
/** A valid raw sources config (unknown-typed JSON): 1..3 countries, 1..3 feeds each, unique feed ids. */
export const arbSourcesConfigValid: fc.Arbitrary<Record<string, unknown>> = fc
  .uniqueArray(arbCountryCode, { minLength: 1, maxLength: 3, selector: (c) => c.toUpperCase() })
  .chain((codes) =>
    fc.tuple(
      ...codes.map((code) =>
        fc
          .record(
            {
              label: fc.string({ maxLength: 20 }),
              attribution: fc.string({ maxLength: 40 }),
              feeds: fc.array(arbFeedSourceConfig, { minLength: 1, maxLength: 3 }),
              watchedPages: fc.array(fc.stringMatching(/^[a-z0-9/-]{0,12}$/).map((s) => `/${s}`), { maxLength: 3 }),
              withHosts: fc.boolean(),
            },
            { requiredKeys: ['label', 'attribution', 'feeds'] },
          )
          .map(({ withHosts, feeds, ...rest }) => {
            const uniqueFeeds = feeds.map((f, i) => ({ ...f, id: `${f.id}${i}` }));
            const hosts = [...new Set(uniqueFeeds.map((f) => new URL(f.url).hostname))];
            return [
              code,
              { ...rest, feeds: uniqueFeeds, ...(withHosts ? { allowedHosts: [...hosts, 'extra.example.com'] } : {}) },
            ] as const;
          }),
      ),
    ),
  )
  .map((entries) => Object.fromEntries(entries));
type NewsFeedLoose = { id?: string; url: string; include?: unknown[] };
type NewsCountryLoose = { feeds: { id?: string; url: string; include?: unknown[] }[]; watchedPages?: unknown; allowedHosts?: unknown; label?: unknown };
export const newsLeakSentinel = 'zqxleak7';
export type NewsConfigMutation = { input: unknown; mutation: string };
/** Takes a valid config and breaks it in one way; every offending value contains `newsLeakSentinel`. */
export const arbSourcesConfigInvalid: fc.Arbitrary<NewsConfigMutation> = fc
  .tuple(
    arbSourcesConfigValid,
    fc.constantFrom(
      'non-object',
      'bad-country-key',
      'http-url',
      'duplicate-feed-id',
      'bad-watched-path',
      'host-not-allowed',
      'bad-include',
      'bad-label',
    ),
  )
  .map(([valid, mutation]) => {
    const cfg = structuredClone(valid) as Record<string, NewsCountryLoose>;
    const key = Object.keys(cfg)[0] as string;
    const c = cfg[key] as NewsCountryLoose;
    const s = newsLeakSentinel;
    switch (mutation) {
      case 'non-object':
        return { input: [s], mutation };
      case 'bad-country-key':
        cfg[`${s}`] = c;
        break;
      case 'http-url':
        (c.feeds[0] as NewsFeedLoose).url = `http://${s}.example.com/`;
        break;
      case 'duplicate-feed-id':
        c.feeds.push({ ...(c.feeds[0] as NewsFeedLoose), url: `https://${new URL((c.feeds[0] as NewsFeedLoose).url).hostname}/${s}` });
        break;
      case 'bad-watched-path':
        c.watchedPages = [s];
        break;
      case 'host-not-allowed':
        c.allowedHosts = [s + '.example.com'];
        break;
      case 'bad-include':
        (c.feeds[0] as NewsFeedLoose).include = [s, 5];
        break;
      default:
        c.label = { s };
    }
    return { input: cfg, mutation };
  });

// ---- news filter (task 5.3) ----
const newsWordPool = ['alpha', 'Beta', 'GAMMA', 'delta', 'épsilon', 'Zeta', 'ukr', 'Київ', 'ÉCOLE', 'sponsor'];
const arbNewsText = fc
  .array(fc.constantFrom(...newsWordPool, 'x', 'ab', '1'), { maxLength: 6 })
  .map((w) => w.join(' '));

/** A NewsItem with an https URL on an allowlisted host, plain-text title/summary and ISO publishedAt. */
export const arbNewsItem: fc.Arbitrary<import('../src/news/types').NewsItem> = fc
  .record({
    id: fc.stringMatching(/^[0-9a-f]{16}$/),
    title: arbNewsText,
    path: fc.stringMatching(/^[a-z0-9-]{1,12}$/),
    publishedAt: fc
      .integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2100, 0, 1) })
      .map((ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')),
    source: fc.constantFrom('main-news', 'home-office-news', 'watched:/a'),
    kind: fc.constantFrom('news' as const, 'page-updated' as const),
    summary: arbNewsText,
  })
  .map(({ path, ...rest }) => ({ ...rest, url: `https://www.example.test/${path}` }));

/** Include/exclude term lists drawn from the same word pool (plus case/NFD variants) so matches are common. */
const arbNewsTerm = fc
  .constantFrom(...newsWordPool, 'x', 'ab', 'alpha beta', 'e\u0301psilon')
  .chain((t) => fc.constantFrom(t, t.toUpperCase(), t.toLowerCase(), t.normalize('NFD')));
export const arbFilterRules: fc.Arbitrary<{ include?: string[]; exclude?: string[] }> = fc.record(
  {
    include: fc.array(arbNewsTerm, { maxLength: 3 }),
    exclude: fc.array(arbNewsTerm, { maxLength: 3 }),
  },
  { requiredKeys: [] },
);

// ---- news: Atom entry model (task 4.3) ----
export const atomAllowedHosts = ['www.example.test', 'news.example.net'] as const;
const hostileFragments = [
  '<script>alert(1)</script>', '</title>', '<![CDATA[', ']]>', '&lt;b&gt;', '&amp;lt;', '&#60;', '&#x3C;script&#x3E;',
  '<img src=x onerror=alert(1)>', '<', '>', '&', '&#0;', '&#xD800;', '&#99999999;', '"', "'", '\u0000', '😀', 'Привіт',
] as const;
/** Text mixing ordinary words with markup, entities, CDATA markers and astral characters. */
export const arbHostileText: fc.Arbitrary<string> = fc
  .array(fc.oneof(fc.constantFrom(...hostileFragments), fc.stringMatching(/^[a-zA-Z0-9 ]{0,12}$/), fc.string({ maxLength: 6 })), { maxLength: 8 })
  .map((parts) => parts.join(''));

export type AtomEntryModel = {
  title: string | null;
  href: string | null;
  rel: 'alternate' | 'self' | null;
  date: string | null;
  summary: string | null;
  useContent: boolean;
  cdata: boolean;
};
const arbHref = fc.oneof(
  fc.constantFrom(...atomAllowedHosts).chain((h) => fc.stringMatching(/^[a-z0-9/-]{0,12}$/).map((p) => `https://${h}/${p}`)),
  fc.constantFrom(
    'http://www.example.test/x', 'javascript:alert(1)', 'data:text/html,<script>1</script>', 'https://evil.example.com/x',
    '//www.example.test/x', 'not a url', '', 'https://www.example.test.evil.example/x',
  ),
);
export const arbAtomEntryModel: fc.Arbitrary<AtomEntryModel> = fc.record({
  title: fc.option(arbHostileText, { nil: null }),
  href: fc.option(arbHref, { nil: null }),
  rel: fc.constantFrom('alternate', 'self', null),
  date: fc.option(
    fc.oneof(
      fc.date({ min: new Date('1990-01-01T00:00:00Z'), max: new Date('2100-01-01T00:00:00Z'), noInvalidDate: true }).map((d) => d.toISOString()),
      fc.constantFrom('garbage', '', '2026-13-45'),
    ),
    { nil: null },
  ),
  summary: fc.option(arbHostileText, { nil: null }),
  useContent: fc.boolean(),
  cdata: fc.boolean(),
});

const xmlEscape = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Renders a model as an Atom `<entry>`. Hostile text is sometimes XML-escaped, sometimes raw or CDATA-wrapped. */
export function renderAtomEntry(m: AtomEntryModel): string {
  const wrap = (s: string): string => (m.cdata && !s.includes(']]>') ? `<![CDATA[${s}]]>` : s);
  const parts: string[] = [];
  if (m.title !== null) parts.push(`<title>${wrap(m.title)}</title>`);
  if (m.href !== null) parts.push(`<link${m.rel ? ` rel="${m.rel}"` : ''} href="${m.href.replace(/"/g, '&quot;')}"/>`);
  if (m.date !== null) parts.push(`<updated>${m.date}</updated>`);
  if (m.summary !== null) {
    const tag = m.useContent ? 'content' : 'summary';
    parts.push(`<${tag}>${m.cdata ? wrap(m.summary) : xmlEscape(m.summary)}</${tag}>`);
  }
  return `<entry>${parts.join('')}</entry>`;
}

// ---- news snapshot (task 7.3) ----
/** A configured NewsSnapshot (clean items) or the unconfigured shape. */
export const arbNewsSnapshot: fc.Arbitrary<
  import('../src/news/types').NewsSnapshot | import('../src/news/types').UnconfiguredSnapshot
> = fc.oneof(
  { weight: 1, arbitrary: fc.constant({ configured: false as const, items: [] as [] }) },
  {
    weight: 6,
    arbitrary: fc.record({
      configured: fc.constant(true as const),
      updatedAt: fc.option(
        fc
          .integer({ min: Date.UTC(2000, 0, 1), max: Date.UTC(2100, 0, 1) })
          .map((ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')),
        { nil: null },
      ),
      items: fc.array(arbNewsItem, { maxLength: 8 }),
      sources: fc.array(fc.constantFrom('main-news', 'home-office-news', 'watched:/a'), { maxLength: 3 }),
      attribution: arbNewsText,
    }),
  },
);
/**
 * An AppConfig variant for the Guide tests: random id and data folder, 0..n categories and
 * folder templates, news set or null, and an optional https repository URL.
 */
export const appConfigVariant: fc.Arbitrary<AppConfig> = fc
  .tuple(
    appConfig,
    fc.stringMatching(/^[a-z]{3,8}$/),
    fc.stringMatching(/^_[a-z]{3,12}$/),
    fc.option(fc.webUrl({ validSchemes: ['https'] }), { nil: undefined }),
    fc.boolean(),
  )
  .map(([base, id, dataDir, repositoryUrl, empty]): AppConfig => {
    const config: AppConfig = {
      ...base,
      id,
      dataDir: dataDir as AppConfig['dataDir'],
      ...(empty ? { categories: [], folderTemplates: [] } : {}),
    };
    if (repositoryUrl !== undefined) config.repositoryUrl = repositoryUrl;
    return config;
  });
