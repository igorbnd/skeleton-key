import { describe, expect, it } from 'vitest';
import { DEFAULT_MAX_FILES, isJunkName, planScan, resolveEntries } from '../src/storage/scan';
import type { RawEntry, ScanMeta } from '../src/storage/scan';

const raw = (path: string, ref: string = path): RawEntry<string> => ({
  segments: path.split('/'),
  ref,
});

function plan(paths: string[], dataDir = '_testdata', max = DEFAULT_MAX_FILES) {
  return planScan(paths.map((p) => raw(p)), dataDir, max);
}

function planned(paths: string[], dataDir = '_testdata', max = DEFAULT_MAX_FILES): string[] {
  const r = plan(paths, dataDir, max);
  if (!r.ok) throw new Error(String(r.error));
  return r.value.map((p) => p.path);
}

describe('scan: isJunkName', () => {
  it.each([
    'Thumbs.db',
    'THUMBS.DB',
    'desktop.ini',
    'Desktop.INI',
    '.DS_Store',
    '.hidden',
    'a.crswap',
    'A.CRSWAP',
    'x.gdoc',
    'x.GSHEET',
    '~$report.docx',
  ])('treats %s as junk', (name) => {
    expect(isJunkName(name)).toBe(true);
  });

  it.each(['passport.pdf', 'thumbs.db.pdf', 'my~$file.txt', 'gdoc', 'notes.crswap.txt'])(
    'keeps %s',
    (name) => {
      expect(isJunkName(name)).toBe(false);
    },
  );
});

describe('scan: planScan filtering', () => {
  it('drops junk files and keeps the rest', () => {
    expect(planned(['a/Thumbs.db', 'a/b.pdf', '~$x.doc', 'c.crswap'])).toEqual(['a/b.pdf']);
  });

  it('drops the data folder in any case and normalisation', () => {
    expect(
      planned(['_testdata/vault.json', '_TESTDATA/x.json', '_testdata/backups/a.json', 'k.pdf']),
    ).toEqual(['k.pdf']);
    expect(planned(['_Caf\u00e9/v.json', 'k.pdf'], '_Cafe\u0301')).toEqual(['k.pdf']);
  });

  it('keeps a nested folder that merely shares the data folder name', () => {
    expect(planned(['docs/_testdata/x.pdf'])).toEqual(['docs/_testdata/x.pdf']);
  });

  it('drops files inside dotfile folders at any depth', () => {
    expect(planned(['.git/config', 'a/.cache/x.pdf', 'a/ok.pdf'])).toEqual(['a/ok.pdf']);
  });

  it('skips invalid names without failing the rest', () => {
    const r = plan(['bad\u0001name.pdf', 'good.pdf', 'dir/ba\u007fd.pdf']);
    expect(r.ok && r.value.map((p) => p.path)).toEqual(['good.pdf']);
  });

  it('skips entries with no segments', () => {
    const r = planScan([{ segments: [], ref: 'x' }, raw('a.pdf')], '_testdata', 10);
    expect(r.ok && r.value.map((p) => p.path)).toEqual(['a.pdf']);
  });
});

describe('scan: NFC/NFD collisions', () => {
  const nfc = 'caf\u00e9.pdf';
  const nfd = 'cafe\u0301.pdf';

  it('groups both spellings under one NFC path', () => {
    const r = planScan([raw(nfc, 'a'), raw(nfd, 'b')], '_testdata', 10);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toHaveLength(1);
    expect(r.value[0]?.path).toBe(nfc);
    expect(r.value[0]?.refs).toEqual(['a', 'b']);
  });

  const meta = (entries: Record<string, Partial<ScanMeta>>): Map<string, ScanMeta> =>
    new Map(
      Object.entries(entries).map(([k, v]) => [
        k,
        { size: 1, lastModified: 1, type: '', rawName: k, ...v },
      ]),
    );

  const resolve = (m: Map<string, ScanMeta>) => {
    const r = planScan([raw(nfd, 'a'), raw(nfc, 'b')], '_testdata', 10);
    if (!r.ok) throw new Error('plan');
    return resolveEntries(r.value, m);
  };

  it('keeps the greater lastModified', () => {
    const out = resolve(meta({ a: { lastModified: 5, size: 9 }, b: { lastModified: 7, size: 1 } }));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ path: nfc, name: nfc, lastModified: 7, size: 1 });
  });

  it('breaks lastModified ties by the smaller size', () => {
    const out = resolve(meta({ a: { lastModified: 5, size: 3 }, b: { lastModified: 5, size: 8 } }));
    expect(out[0]?.size).toBe(3);
  });

  it('breaks full ties by the smaller raw name', () => {
    const out = resolve(
      meta({ a: { rawName: 'zzz', size: 4, type: 'A' }, b: { rawName: 'aaa', size: 4, type: 'B' } }),
    );
    expect(out[0]?.type).toBe('B');
  });

  it('omits groups with no metadata', () => {
    expect(resolve(new Map())).toEqual([]);
  });
});

describe('scan: maxFiles boundary', () => {
  const files = (n: number) => Array.from({ length: n }, (_, i) => `f${i}.pdf`);

  it('passes when the count equals maxFiles', () => {
    expect(plan(files(3), '_testdata', 3).ok).toBe(true);
  });

  it('fails with FOLDER_TOO_LARGE one over, with no partial list', () => {
    const r = plan(files(4), '_testdata', 3);
    expect(r).toEqual({ ok: false, error: 'FOLDER_TOO_LARGE' });
  });

  it('does not count junk or data-folder files', () => {
    expect(plan([...files(3), 'Thumbs.db', '_testdata/vault.json'], '_testdata', 3).ok).toBe(true);
  });

  it('counts collapsed NFC/NFD duplicates once', () => {
    expect(plan(['caf\u00e9.pdf', 'cafe\u0301.pdf'], '_testdata', 1).ok).toBe(true);
  });

  it('defaults to 5000', () => {
    expect(DEFAULT_MAX_FILES).toBe(5000);
  });
});

describe('scan: code-point ordering', () => {
  it('orders astral characters after BMP characters above the surrogate range', () => {
    // UTF-16 order would put U+1F600 (D83D...) before U+FF21; code-point order puts it after.
    expect(planned(['\u{1F600}.pdf', '\uFF21.pdf', 'a.pdf'])).toEqual([
      'a.pdf',
      '\uFF21.pdf',
      '\u{1F600}.pdf',
    ]);
  });

  it('sorts a prefix before its extension', () => {
    expect(planned(['ab.pdf', 'a/x.pdf', 'a.pdf'])).toEqual(['a.pdf', 'a/x.pdf', 'ab.pdf']);
  });
});
