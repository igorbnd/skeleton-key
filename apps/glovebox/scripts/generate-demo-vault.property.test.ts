import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addDays,
  deriveDates,
  err,
  parseVault,
  resolveLeadDays,
  statusOf,
  validateAgainstConfig,
} from '@skeleton-key/kit/core';
import type { IsoDate, Vault } from '@skeleton-key/kit/core';
import { generateDemoVault } from '../../../scripts/demo-vault/generate.ts';
import type { GeneratorDeps, GeneratorErrorCode } from '../../../scripts/demo-vault/generate.ts';
import { runCli, templateFiles } from '../../../scripts/demo-vault/write-demo-vault.ts';
import type { CliIo } from '../../../scripts/demo-vault/write-demo-vault.ts';
import { gloveboxConfig } from '../src/config';
import { demoTemplate } from './demo-template';

// app-P61 for Glovebox. Validates: Requirements 5.2, 5.3, 5.6
// Each run renders every demo file (twice for the shift check), so the run count is capped.
const numRuns = Math.min(Math.max(Number(process.env.FC_NUM_RUNS ?? 100), 1), 200);

// The template has no HEIC files, so the encoder must never be called.
const noHeic: GeneratorDeps = { encodeHeic: async () => err<GeneratorErrorCode>('HEIF_ENCODER_MISSING') };

const iso = (d: Date): IsoDate => d.toISOString().slice(0, 10) as IsoDate;
const todayArb = fc
  .date({ min: new Date('2024-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map(iso);

const generate = async (today: IsoDate) => {
  const r = await generateDemoVault(today, demoTemplate, gloveboxConfig, noHeic);
  if (!r.ok) throw new Error(`generator failed: ${r.error.code}`);
  return r.value;
};
const parse = (text: string): Vault => {
  const p = parseVault(text);
  if (!p.ok) throw new Error('parseVault failed');
  return p.value;
};
const shiftDate = (d: IsoDate, n: number): IsoDate => {
  const r = addDays(d, n);
  if (!r.ok) throw new Error('shift out of range');
  return r.value;
};
const shiftVault = (v: Vault, n: number): Vault => ({
  ...v,
  documents: v.documents.map((d) => ({
    ...d,
    ...(d.issuedOn ? { issuedOn: shiftDate(d.issuedOn, n) } : {}),
    ...(d.expiresOn ? { expiresOn: shiftDate(d.expiresOn, n) } : {}),
  })),
  dates: v.dates.map((e) => ({ ...e, date: shiftDate(e.date, n) })),
});

function memIo() {
  const files = new Map<string, Uint8Array | string>();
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

describe('app-P61 glovebox demo-vault', () => {
  it('app-P61 demo-vault: generator correctness', async () => {
    await fc.assert(
      fc.asyncProperty(todayArb, fc.integer({ min: -400, max: 400 }), async (today, n) => {
        const out = await generate(today);
        const vault = parse(out.vaultText);
        expect(validateAgainstConfig(vault, gloveboxConfig)).toEqual([]);

        const statuses = new Set(
          deriveDates(vault).map((e) => statusOf(e, today, resolveLeadDays(e, vault.settings, gloveboxConfig.dateKinds))),
        );
        for (const s of ['overdue', 'due-soon', 'upcoming', 'done'] as const) expect(statuses.has(s), s).toBe(true);

        const shifted = parse((await generate(shiftDate(today, n))).vaultText);
        expect(shiftVault(shifted, -n)).toEqual(vault);
      }),
      { numRuns },
    );
  }, 300_000);

  it('app-P61 demo-vault: manifest agreement', async () => {
    await fc.assert(
      fc.asyncProperty(todayArb, async (today) => {
        const { io, files, logs } = memIo();
        const code = await runCli({
          config: gloveboxConfig,
          template: demoTemplate,
          argv: ['--regenerate-media'],
          today,
          outDir: '/out',
          io,
          encoder: noHeic,
        });
        expect(code, logs.join('|')).toBe(0);
        const manifest = JSON.parse(String(files.get('/out/manifest.json'))) as { files: { path: string }[] };
        const paths = manifest.files.map((f) => f.path);
        expect(new Set(paths).size).toBe(paths.length);
        for (const p of paths) expect(files.has(`/out/${p}`), 'manifest entry exists').toBe(true);
        expect(paths.filter((p) => p === '_glovebox/vault.json')).toHaveLength(1);
        for (const f of templateFiles(demoTemplate)) expect(paths.filter((p) => p === f.path)).toHaveLength(1);
        expect(paths).toHaveLength(templateFiles(demoTemplate).length + 1);
      }),
      { numRuns },
    );
  }, 300_000);
});

describe('glovebox write-demo-vault output', () => {
  it('prints only codes and counts', async () => {
    const { io, logs } = memIo();
    const code = await runCli({
      config: gloveboxConfig,
      template: demoTemplate,
      argv: ['--regenerate-media'],
      today: '2026-12-01' as IsoDate,
      outDir: '/out',
      io,
      encoder: noHeic,
    });
    expect(code).toBe(0);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatch(/^ok: wrote vault\.json, manifest\.json and \d+ media files$/);
    for (const f of templateFiles(demoTemplate)) expect(logs.join('\n')).not.toContain(f.path);
  });

  it('stops with MEDIA_LOCK_MISSING and writes nothing without a lock', async () => {
    const { io, files, logs } = memIo();
    const code = await runCli({
      config: gloveboxConfig,
      template: demoTemplate,
      argv: [],
      today: '2026-12-01' as IsoDate,
      outDir: '/out',
      io,
      encoder: noHeic,
    });
    expect(code).toBe(1);
    expect(logs[0]).toContain('MEDIA_LOCK_MISSING');
    expect(files.size).toBe(0);
  });
});
