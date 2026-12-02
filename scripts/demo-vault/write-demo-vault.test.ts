import { describe, expect, it } from 'vitest';
import { err, ok } from '@skeleton-key/kit/core';
import type { IsoDate } from '@skeleton-key/kit/core';
import { openImmiConfig } from '../../apps/openimmi/src/config';
import { demoTemplate } from '../../apps/openimmi/scripts/demo-template';
import {
  buildLock,
  checkLock,
  localIsoDate,
  parseArgs,
  runCli,
  templateFiles,
  type CliIo,
} from './write-demo-vault.ts';

// Requirements 11.3, 11.10, 11.14, 11.15.
const TODAY = '2026-12-01' as IsoDate;
const OUT = '/out';
const heicCount = templateFiles(demoTemplate).filter((f) => f.kind === 'heic').length;
const sizes = Array.from({ length: heicCount }, (_, i) => 100 + i);

function memIo(initial: Record<string, string> = {}) {
  const files = new Map<string, Uint8Array | string>(Object.entries(initial));
  const logs: string[] = [];
  const io: CliIo = {
    readText: async (p) => {
      const v = files.get(p);
      return typeof v === 'string' ? v : undefined;
    },
    writeFile: async (p, d) => {
      files.set(p, d);
    },
    log: (l) => logs.push(l),
  };
  return { io, files, logs };
}

const failingEncoder = { encodeHeic: async () => err('HEIF_ENCODER_MISSING' as const) };
const fixedEncoder = {
  encodeHeic: async () => ok(new Uint8Array([0, 0, 0, 12, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])),
};

describe('parseArgs', () => {
  it('parses flags and rejects unknown ones', () => {
    expect(parseArgs([])).toEqual({ help: false, regenerateMedia: false });
    expect(parseArgs(['--regenerate-media'])).toEqual({ help: false, regenerateMedia: true });
    expect(parseArgs(['--help'])).toEqual({ help: true, regenerateMedia: false });
    expect(parseArgs(['--nope'])).toEqual({ unknown: true });
  });
});

describe('checkLock', () => {
  it('reports missing, stale and fresh', () => {
    expect(checkLock(undefined, demoTemplate).kind).toBe('missing');
    expect(checkLock('not json', demoTemplate).kind).toBe('stale');
    const lock = buildLock(demoTemplate, sizes);
    expect(checkLock(JSON.stringify(lock), demoTemplate).kind).toBe('fresh');
    expect(checkLock(JSON.stringify({ ...lock, heicEncodedSizes: [] }), demoTemplate).kind).toBe('stale');
    expect(checkLock(JSON.stringify({ ...lock, media: lock.media.slice(1) }), demoTemplate).kind).toBe('stale');
  });
});

describe('localIsoDate', () => {
  it('formats the local calendar date', () => {
    expect(localIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('runCli', () => {
  it('--help prints usage and writes nothing', async () => {
    const m = memIo();
    const code = await runCli({ argv: ['--help'], today: TODAY, outDir: OUT, io: m.io, config: openImmiConfig, template: demoTemplate, encoder: failingEncoder });
    expect(code).toBe(0);
    expect(m.logs.join('\n')).toContain('--regenerate-media');
    expect(m.files.size).toBe(0);
  });

  it('default run writes only manifest and vault, using the lock', async () => {
    const m = memIo({ [`${OUT}/.demo-vault.lock.json`]: JSON.stringify(buildLock(demoTemplate, sizes)) });
    const code = await runCli({ argv: [], today: TODAY, outDir: OUT, io: m.io, config: openImmiConfig, template: demoTemplate, encoder: failingEncoder });
    expect(code).toBe(0);
    expect([...m.files.keys()].sort()).toEqual(
      [`${OUT}/.demo-vault.lock.json`, `${OUT}/${openImmiConfig.dataDir}/vault.json`, `${OUT}/manifest.json`].sort(),
    );
  });

  it('default run without a lock fails with a code and writes nothing', async () => {
    const m = memIo();
    const code = await runCli({ argv: [], today: TODAY, outDir: OUT, io: m.io, config: openImmiConfig, template: demoTemplate, encoder: failingEncoder });
    expect(code).toBe(1);
    expect(m.logs[0]).toContain('MEDIA_LOCK_MISSING');
    expect(m.files.size).toBe(0);
  });

  it('--regenerate-media with a missing encoder prints the install hint and writes nothing', async () => {
    const m = memIo();
    const code = await runCli({ argv: ['--regenerate-media'], today: TODAY, outDir: OUT, io: m.io, config: openImmiConfig, template: demoTemplate, encoder: failingEncoder });
    expect(code).toBe(1);
    expect(m.logs.join('\n')).toContain('install libheif (brew install libheif)');
    expect(m.files.size).toBe(0);
  });

  it('--regenerate-media writes media and a lock; output never names files', async () => {
    const m = memIo();
    const code = await runCli({ argv: ['--regenerate-media'], today: TODAY, outDir: OUT, io: m.io, config: openImmiConfig, template: demoTemplate, encoder: fixedEncoder });
    expect(code).toBe(0);
    const lock = checkLock(m.files.get(`${OUT}/.demo-vault.lock.json`) as string, demoTemplate);
    expect(lock.kind).toBe('fresh');
    for (const f of templateFiles(demoTemplate)) {
      expect(m.files.has(`${OUT}/${f.path}`)).toBe(true);
      expect(m.logs.join('\n')).not.toContain(f.path);
    }
  });
});
