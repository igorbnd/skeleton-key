// Neutral fixture for the harness: a config and a seeded MemoryAdapter. Dates are relative to `today`
// so every status (overdue, due-soon, upcoming, done) is always present.
import type { AppConfig, DateEntry, Document, IsoDate, RelPath, Vault } from '../src/core';
import { addDays, serializeVault } from '../src/core';
import { MemoryAdapter, subtleSha256 } from '../src/storage';
import { heicSampleBytes } from '../src/ui/preview/heic-sample';

export const harnessConfig: AppConfig = {
  id: 'harness',
  name: 'Harness',
  locales: { en: {}, uk: {} },
  memberTypes: [
    { id: 'alpha', label: 'member.alpha', plural: 'member.alphas', icon: 'user', fields: [] },
    { id: 'beta', label: 'member.beta', plural: 'member.betas', icon: 'box', fields: [{ id: 'tag', label: 'f.tag', kind: 'text' }] },
  ],
  categories: [
    { id: 'identity', label: 'c.identity', folderAliases: ['01 Identity'], icon: 'id' },
    { id: 'records', label: 'c.records', folderAliases: ['02 Records'], uploadFolder: '02 Records', icon: 'file' },
  ],
  dateKinds: [
    { id: 'expiry', label: 'd.expiry', defaultLeadDays: 30 },
    { id: 'renewal', label: 'd.renewal', defaultLeadDays: 14, recurringByDefault: true },
  ],
  documentFields: [],
  dataDir: '_harness',
  news: null,
  folderTemplates: [{ id: 'basic', label: 't.basic', folders: ['01 Identity', '02 Records'] }],
  theme: {},
  demoVault: 'demo-vault/manifest.json',
};

// Small binary specimens so the preview visual loop covers every kind (harness only).
const PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAPAAAACWCAIAAABvmpKCAAACc0lEQVR42u3SoXXDMABAwczUITyEhjAOFi42FjYOFu5YpfEAn917N8K9ft4rcmRG5szMzJW5MzvzElpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRb6O/TvihyZkTkzM3Nl7szOCC200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgv9CL1W5MiMzJmZmStzZ3ZGaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWmihhRZaaKGFFlpooYUWWuhH6M+KHJmROTMzc2XuzM4ILbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCC/0I/bciR2ZkzszMXJk7szNCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQgsttNBCCy200EILLbTQQn/5B3uHwSCnJze7AAAAAElFTkSuQmCC';
export const SPECIMEN_PNG: Uint8Array = Uint8Array.from(atob(PNG_BASE64), (c) => c.charCodeAt(0));
export const SPECIMEN_PDF =
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 160]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n' +
  '4 0 obj<</Length 52>>stream\nBT /F1 14 Tf 20 80 Td (SPECIMEN - NOT A REAL DOCUMENT) Tj ET\nendstream endobj\n' +
  '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R/Size 6>>\n%%EOF\n';
export const SPECIMEN_HEIC: Uint8Array = heicSampleBytes();
export const SPECIMEN_OTHER = 'binary-ish specimen\n';

const rel = (p: string): RelPath => p as RelPath;
const fp = (name: string, size: number) => ({ name, size, lastModified: 1_700_000_000_000 });

export function buildVault(today: IsoDate): Vault {
  const d = (n: number): IsoDate => {
    const r = addDays(today, n);
    if (!r.ok) throw new Error('harness: bad today');
    return r.value;
  };
  const doc = (x: Partial<Document> & Pick<Document, 'id' | 'title' | 'files'>): Document => ({
    reviewed: true,
    category: 'identity',
    memberIds: ['m1'],
    tags: [],
    notes: '',
    fields: {},
    ...x,
  });
  const date = (x: Partial<DateEntry> & Pick<DateEntry, 'id' | 'date' | 'title'>): DateEntry => ({
    kind: 'expiry',
    memberIds: ['m1'],
    documentIds: [],
    recurrence: null,
    done: false,
    ...x,
  });
  return {
    schemaVersion: 1,
    app: harnessConfig.id,
    vault: { id: 'v1', name: 'Harness vault', createdAt: '2026-01-01T00:00:00Z' },
    members: [
      { id: 'm1', type: 'alpha', displayName: 'Member One', color: 'amber', fields: {} },
      { id: 'm2', type: 'beta', displayName: 'Member Two', color: 'teal', fields: { tag: 'x' } },
    ],
    documents: [
      doc({
        id: 'd1',
        title: 'Two-file document',
        files: [
          { path: rel('01 Identity/item-front.txt'), label: 'front', fingerprint: fp('item-front.txt', 11), status: 'linked' },
          { path: rel('01 Identity/item-back.txt'), label: 'back', fingerprint: fp('item-back.txt', 10), status: 'linked' },
        ],
        number: 'AB123456',
        expiresOn: d(400),
      }),
      doc({
        id: 'd2',
        title: 'Expires soon',
        category: 'records',
        memberIds: ['m2'],
        files: [{ path: rel('02 Records/soon.txt'), fingerprint: fp('soon.txt', 9), status: 'linked' }],
        expiresOn: d(10),
      }),
      doc({
        id: 'd3',
        title: 'Already expired',
        category: 'records',
        files: [{ path: rel('02 Records/old.txt'), fingerprint: fp('old.txt', 8), status: 'linked' }],
        expiresOn: d(-20),
      }),
      doc({
        id: 'd4',
        title: 'No expiry',
        files: [{ path: rel('01 Identity/plain.txt'), fingerprint: fp('plain.txt', 11), status: 'linked' }],
      }),
      doc({
        id: 'd5',
        title: 'Missing file',
        category: 'records',
        files: [{ path: rel('02 Records/gone.txt'), fingerprint: fp('gone.txt', 7), status: 'missing' }],
      }),
      doc({
        id: 'd7',
        title: 'Scanned PDF',
        files: [{ path: rel('01 Identity/scan.pdf'), fingerprint: fp('scan.pdf', SPECIMEN_PDF.length), status: 'linked' }],
      }),
      doc({
        id: 'd8',
        title: 'Photo',
        files: [{ path: rel('01 Identity/photo.png'), fingerprint: fp('photo.png', SPECIMEN_PNG.length), status: 'linked' }],
      }),
      doc({
        id: 'd10',
        title: 'Phone photo',
        files: [{ path: rel('01 Identity/phone.heic'), fingerprint: fp('phone.heic', SPECIMEN_HEIC.length), status: 'linked' }],
      }),
      doc({
        id: 'd9',
        title: 'Other file',
        files: [{ path: rel('01 Identity/letter.eml'), fingerprint: fp('letter.eml', SPECIMEN_OTHER.length), status: 'linked' }],
      }),
      doc({
        id: 'd6',
        title: 'Unreviewed document',
        reviewed: false,
        category: 'uncategorised',
        memberIds: [],
        files: [{ path: rel('Loose/unsorted.txt'), fingerprint: fp('unsorted.txt', 14), status: 'linked' }],
      }),
    ],
    dates: [
      date({ id: 'e1', date: d(-5), title: 'Overdue item' }),
      date({ id: 'e2', date: d(7), title: 'Due soon item', kind: 'renewal', memberIds: ['m2'], recurrence: { every: 12, unit: 'month' } }),
      date({ id: 'e3', date: d(120), title: 'Upcoming item' }),
      date({ id: 'e4', date: d(-30), title: 'Done item', done: true }),
    ],
    settings: { discreetCalendarTitles: true, locale: 'en' },
  };
}

export function seededAdapter(today: IsoDate, now: () => number = () => Date.now()): MemoryAdapter {
  const text = (s: string) => ({ bytes: s, type: 'text/plain', lastModified: 1_700_000_000_000 });
  return MemoryAdapter.fromFiles(
    {
      '01 Identity/item-front.txt': text('front page\n'),
      '01 Identity/item-back.txt': text('back page\n'),
      '01 Identity/plain.txt': text('plain text\n'),
      '02 Records/soon.txt': text('soon doc\n'),
      '02 Records/old.txt': text('old doc\n'),
      'Loose/unsorted.txt': text('unsorted file\n'),
      '01 Identity/scan.pdf': { bytes: SPECIMEN_PDF, type: 'application/pdf', lastModified: 1_700_000_000_000 },
      '01 Identity/photo.png': { bytes: SPECIMEN_PNG, type: 'image/png', lastModified: 1_700_000_000_000 },
      '01 Identity/phone.heic': { bytes: SPECIMEN_HEIC, type: 'image/heic', lastModified: 1_700_000_000_000 },
      '01 Identity/letter.eml': { bytes: SPECIMEN_OTHER, type: 'message/rfc822', lastModified: 1_700_000_000_000 },
      '_harness/vault.json': { bytes: serializeVault(buildVault(today)), type: 'application/json' },
    },
    { dataDir: harnessConfig.dataDir, sha256: subtleSha256, now, displayName: 'Harness' },
  );
}
