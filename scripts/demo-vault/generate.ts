import { PDFDict, PDFDocument, PDFName, PDFString, StandardFonts, degrees, rgb } from 'pdf-lib';
import { PNG } from 'pngjs';
import { addDays, err, isValidIsoDate, ok, serializeVault, toRelPath } from '@skeleton-key/kit/core';
import type {
  AppConfig,
  DateEntry,
  Document,
  IsoDate,
  RelPath,
  Result,
  Vault,
} from '@skeleton-key/kit/core';
import { MAX_DEMO_FILE_BYTES } from './demo-template';
import type { DemoFileSpec, DemoTemplate } from './demo-template';

export const WATERMARK = 'SPECIMEN, NOT A REAL DOCUMENT';

export type GeneratorErrorCode =
  | 'HEIF_ENCODER_MISSING'
  | 'INVALID_TEMPLATE'
  | 'INVALID_TODAY'
  | 'WATERMARK_FAILED';

export interface GenerateResult {
  manifest: { files: { path: string }[] };
  vaultText: string;
  files: Map<RelPath, Uint8Array | string>;
}

export interface GeneratorDeps {
  /** Encodes PNG bytes to HEIC (the real CLI shells out to heif-enc, which accepts PNG input). */
  encodeHeic: (imageBytes: Uint8Array, label: string) => Promise<Result<Uint8Array, GeneratorErrorCode>>;
}

export interface GeneratorError {
  code: GeneratorErrorCode;
  /** A JSON-pointer-shaped location. Never a file name, path or title. */
  detail?: string;
}

const fail = (code: GeneratorErrorCode, detail?: string): Result<never, GeneratorError> =>
  err(detail === undefined ? { code } : { code, detail });

// Fixed so output depends on `today` only through the template's day offsets.
const FIXED_LAST_MODIFIED = 1764496800000;
const FIXED_CREATED_AT = '2026-01-01T00:00:00Z';
const TEMPLATE_ID = 'uk-ukraine-schemes';

// --- PNG rendering ---------------------------------------------------------

const GLYPHS: Record<string, readonly string[]> = {
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

const SCALE = 2;
const IMG_W = 400;
const IMG_H = 200;

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = (CRC_TABLE[(c ^ b) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const latin1 = (s: string): Uint8Array => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const u32 = (n: number): Uint8Array => Uint8Array.of((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);

/** A flat-colour placeholder with a pixel-drawn watermark band, plus a tEXt chunk carrying the text. */
function renderPng(tone: number): Uint8Array {
  const png = new PNG({ width: IMG_W, height: IMG_H });
  const base: [number, number, number] = [200 - (tone % 5) * 12, 210 - (tone % 3) * 10, 225];
  for (let i = 0; i < IMG_W * IMG_H; i++) {
    png.data[i * 4] = base[0];
    png.data[i * 4 + 1] = base[1];
    png.data[i * 4 + 2] = base[2];
    png.data[i * 4 + 3] = 255;
  }
  const textW = WATERMARK.length * 6 * SCALE;
  const bandTop = Math.floor(IMG_H / 2) - 7 * SCALE;
  const bandH = 7 * SCALE + 8 * SCALE;
  const left = Math.floor((IMG_W - textW) / 2);
  for (let y = bandTop - 4 * SCALE; y < bandTop - 4 * SCALE + bandH; y++) {
    for (let x = 0; x < IMG_W; x++) {
      const i = (y * IMG_W + x) * 4;
      png.data[i] = 150;
      png.data[i + 1] = 30;
      png.data[i + 2] = 30;
    }
  }
  [...WATERMARK].forEach((ch, ci) => {
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error('GLYPH_MISSING');
    glyph.forEach((row, gy) => {
      [...row].forEach((cell, gx) => {
        if (cell !== '#') return;
        for (let dy = 0; dy < SCALE; dy++) {
          for (let dx = 0; dx < SCALE; dx++) {
            const x = left + (ci * 6 + gx) * SCALE + dx;
            const y = bandTop + gy * SCALE + dy;
            const i = (y * IMG_W + x) * 4;
            png.data[i] = 255;
            png.data[i + 1] = 255;
            png.data[i + 2] = 255;
          }
        }
      });
    });
  });
  const raw = new Uint8Array(PNG.sync.write(png));
  const body = concat(latin1('tEXt'), latin1(`Comment\0${WATERMARK}`));
  const chunk = concat(u32(body.length - 4), body, u32(crc32(body)));
  const afterIhdr = 8 + 25;
  return concat(raw.subarray(0, afterIhdr), chunk, raw.subarray(afterIhdr));
}

// --- PDF / EML / HEIC ------------------------------------------------------

const winAnsi = (s: string): string => s.replace(/[^\x20-\x7e]/g, '?');

async function renderPdf(title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  page.drawText(winAnsi(title), { x: 60, y: 760, size: 18, font, color: rgb(0.1, 0.1, 0.1) });
  page.drawText('Fictional specimen letter.', { x: 60, y: 730, size: 11, font, color: rgb(0.3, 0.3, 0.3) });
  for (let row = 0; row < 5; row++) {
    page.drawText(WATERMARK, {
      x: 40,
      y: 120 + row * 150,
      size: 30,
      font,
      rotate: degrees(40),
      color: rgb(0.7, 0.1, 0.1),
      opacity: 0.45,
    });
  }
  // Uncompressed copy of the watermark so it is present as plain text in the file.
  doc.setTitle(winAnsi(title)); // ensures the Info dictionary exists
  const info = doc.context.lookup(doc.context.trailerInfo.Info, PDFDict);
  info.set(PDFName.of('Specimen'), PDFString.of(WATERMARK));
  return doc.save({ useObjectStreams: false });
}

function renderEml(title: string): string {
  return [
    `X-Watermark: ${WATERMARK}`,
    'From: specimen@example.invalid',
    'To: household@example.invalid',
    `Subject: ${winAnsi(title)}`,
    'Content-Type: text/plain; charset=us-ascii',
    '',
    `*** ${WATERMARK} ***`,
    '',
    'This is a fictional message used only to demonstrate the app.',
    '',
  ].join('\r\n');
}

/** An ISO BMFF `free` box is skipped by readers, so the text rides along harmlessly. */
const withHeicWatermark = (heic: Uint8Array): Uint8Array => {
  const text = latin1(WATERMARK);
  return concat(heic, u32(8 + text.length), latin1('free'), text);
};

// A small grey PNG, only used to probe the encoder before any real render. Built with pngjs
// so its chunk CRCs are valid (a hand-written base64 literal had a bad IDAT CRC that libpng rejects).
function probePng(): Uint8Array {
  const size = 64;
  const png = new PNG({ width: size, height: size });
  png.data.fill(200);
  return new Uint8Array(PNG.sync.write(png));
}

// --- Validation ------------------------------------------------------------

function validateTemplate(template: DemoTemplate, config: AppConfig): string | undefined {
  const categoryIds = new Set(config.categories.map((c) => c.id));
  const kindIds = new Set(config.dateKinds.map((k) => k.id));
  const typeIds = new Set(config.memberTypes.map((t) => t.id));
  const memberIds = new Set<string>();
  const docIds = new Set<string>();
  const paths = new Set<string>();

  for (const [i, m] of template.members.entries()) {
    if (memberIds.has(m.id)) return `/members/${i}/id`;
    memberIds.add(m.id);
    if (!typeIds.has(m.type)) return `/members/${i}/type`;
  }
  const checkFile = (f: DemoFileSpec, pointer: string): string | undefined => {
    const r = toRelPath(f.path);
    if (!r.ok || r.value !== f.path || paths.has(f.path)) return `${pointer}/path`;
    paths.add(f.path);
    if (!Number.isSafeInteger(f.sizeBytesTarget) || f.sizeBytesTarget < 0 || f.sizeBytesTarget > MAX_DEMO_FILE_BYTES) {
      return `${pointer}/sizeBytesTarget`;
    }
    return undefined;
  };
  for (const [i, d] of template.documents.entries()) {
    if (docIds.has(d.id)) return `/documents/${i}/id`;
    docIds.add(d.id);
    if (!categoryIds.has(d.category)) return `/documents/${i}/category`;
    if (d.files.length === 0) return `/documents/${i}/files`;
    for (const [j, m] of d.memberIds.entries()) if (!memberIds.has(m)) return `/documents/${i}/memberIds/${j}`;
    for (const key of ['issuedOffsetDays', 'expiresOffsetDays'] as const) {
      const v = d[key];
      if (v !== undefined && !Number.isSafeInteger(v)) return `/documents/${i}/${key}`;
    }
    for (const [j, f] of d.files.entries()) {
      const bad = checkFile(f, `/documents/${i}/files/${j}`);
      if (bad) return bad;
    }
  }
  for (const [i, f] of template.unlinkedFiles.entries()) {
    const bad = checkFile(f, `/unlinkedFiles/${i}`);
    if (bad) return bad;
  }
  for (const [i, e] of template.dates.entries()) {
    if (!kindIds.has(e.kind)) return `/dates/${i}/kind`;
    if (!Number.isSafeInteger(e.offsetDays)) return `/dates/${i}/offsetDays`;
    for (const [j, m] of e.memberIds.entries()) if (!memberIds.has(m)) return `/dates/${i}/memberIds/${j}`;
    for (const [j, d] of e.documentIds.entries()) if (!docIds.has(d)) return `/dates/${i}/documentIds/${j}`;
  }
  return undefined;
}

// --- Generator -------------------------------------------------------------

const utf8 = new TextEncoder();
const byteLength = (c: Uint8Array | string): number => (typeof c === 'string' ? utf8.encode(c).length : c.length);

/**
 * Builds the demo vault in memory. Pure apart from the injected `encodeHeic`:
 * no fs, no clock, no console. Async because PDF serialisation and HEIC encoding are.
 */
export async function generateDemoVault(
  today: IsoDate,
  template: DemoTemplate,
  config: AppConfig,
  deps: GeneratorDeps,
): Promise<Result<GenerateResult, GeneratorError>> {
  if (typeof today !== 'string' || !isValidIsoDate(today)) return fail('INVALID_TODAY');

  const bad = validateTemplate(template, config);
  if (bad !== undefined) return fail('INVALID_TEMPLATE', bad);

  const shift = (offset: number): IsoDate | undefined => {
    const r = addDays(today, offset);
    return r.ok ? r.value : undefined;
  };
  // Resolve every date up front so an out-of-range offset is an INVALID_TEMPLATE, not a throw.
  const issued = new Map<string, IsoDate>();
  const expires = new Map<string, IsoDate>();
  for (const [i, d] of template.documents.entries()) {
    if (d.issuedOffsetDays !== undefined) {
      const v = shift(d.issuedOffsetDays);
      if (!v) return fail('INVALID_TEMPLATE', `/documents/${i}/issuedOffsetDays`);
      issued.set(d.id, v);
    }
    if (d.expiresOffsetDays !== undefined) {
      const v = shift(d.expiresOffsetDays);
      if (!v) return fail('INVALID_TEMPLATE', `/documents/${i}/expiresOffsetDays`);
      expires.set(d.id, v);
    }
  }
  const entryDates = new Map<string, IsoDate>();
  for (const [i, e] of template.dates.entries()) {
    const v = shift(e.offsetDays);
    if (!v) return fail('INVALID_TEMPLATE', `/dates/${i}/offsetDays`);
    entryDates.set(e.id, v);
  }

  const allSpecs = [...template.documents.flatMap((d) => d.files), ...template.unlinkedFiles];

  // Encoder check runs before any render so a missing encoder leaves nothing half-built.
  if (allSpecs.some((f) => f.kind === 'heic')) {
    try {
      const probe = await deps.encodeHeic(probePng(), 'probe');
      if (!probe.ok) return fail(probe.error === 'HEIF_ENCODER_MISSING' ? 'HEIF_ENCODER_MISSING' : 'WATERMARK_FAILED');
    } catch {
      return fail('HEIF_ENCODER_MISSING');
    }
  }

  const files = new Map<RelPath, Uint8Array | string>();
  try {
    let tone = 0;
    const render = async (f: DemoFileSpec, title: string): Promise<void> => {
      tone += 1;
      switch (f.kind) {
        case 'png':
          files.set(f.path, renderPng(tone));
          return;
        case 'pdf':
          files.set(f.path, await renderPdf(title));
          return;
        case 'eml':
          files.set(f.path, renderEml(title));
          return;
        case 'heic': {
          const encoded = await deps.encodeHeic(renderPng(tone), f.label ?? 'image');
          if (!encoded.ok) throw new Error('ENCODE_FAILED');
          files.set(f.path, withHeicWatermark(encoded.value));
          return;
        }
      }
    };
    for (const d of template.documents) for (const f of d.files) await render(f, d.title);
    for (const f of template.unlinkedFiles) await render(f, 'Unlinked file');
  } catch {
    return fail('WATERMARK_FAILED');
  }

  const fileName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

  const documents: Document[] = template.documents.map((d) => {
    const doc: Document = {
      id: d.id,
      files: d.files.map((f) => ({
        path: f.path,
        ...(f.label === undefined ? {} : { label: f.label }),
        fingerprint: {
          name: fileName(f.path),
          size: byteLength(files.get(f.path) ?? ''),
          lastModified: FIXED_LAST_MODIFIED,
        },
        status: 'linked' as const,
      })),
      reviewed: d.reviewed,
      title: d.title,
      category: d.category,
      memberIds: [...d.memberIds],
      tags: [...d.tags],
      notes: '',
      fields: {},
    };
    const i = issued.get(d.id);
    const x = expires.get(d.id);
    if (i) doc.issuedOn = i;
    if (x) doc.expiresOn = x;
    return doc;
  });

  const dates: DateEntry[] = template.dates.map((e) => ({
    id: e.id,
    kind: e.kind,
    date: entryDates.get(e.id) as IsoDate,
    title: e.title,
    memberIds: [...e.memberIds],
    documentIds: [...e.documentIds],
    ...(e.leadDays === undefined ? {} : { leadDays: e.leadDays }),
    recurrence: e.recurrence ? { ...e.recurrence } : null,
    done: e.done === true,
  }));

  const vault: Vault = {
    schemaVersion: 1,
    app: config.id,
    vault: { id: 'demo-vault', name: 'Demo household', createdAt: FIXED_CREATED_AT, template: TEMPLATE_ID },
    members: template.members.map((m) => ({
      id: m.id,
      type: m.type,
      displayName: m.displayName,
      color: m.color,
      fields: { ...m.fields },
    })),
    documents,
    dates,
    settings: { discreetCalendarTitles: true },
  };

  const manifest = { files: [...files.keys()].sort().map((path) => ({ path })) };
  return ok({ manifest, vaultText: serializeVault(vault), files });
}
