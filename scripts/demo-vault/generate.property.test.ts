import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  addDays,
  deriveDates,
  ok,
  parseVault,
  resolveLeadDays,
  statusOf,
  validateAgainstConfig,
} from '@skeleton-key/kit/core';
import type { IsoDate, Vault } from '@skeleton-key/kit/core';
import { openImmiConfig } from '../../apps/openimmi/src/config';
import { demoTemplate } from '../../apps/openimmi/scripts/demo-template';
import { generateDemoVault } from './generate.ts';
import type { GeneratorDeps } from './generate.ts';

// Property 61. Validates: Requirements 11.5, 11.6, 11.7, 11.8
// Each run renders every demo file (twice for clause e), so the run count is
// capped; FC_NUM_RUNS below the cap still applies.
const numRuns = Math.min(Math.max(Number(process.env.FC_NUM_RUNS ?? 100), 1), 200);

const HEIC_STUB = new Uint8Array([0, 0, 0, 12, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
const fakeEncodeHeic: GeneratorDeps = { encodeHeic: async () => ok(HEIC_STUB) };

const iso = (d: Date): IsoDate => d.toISOString().slice(0, 10) as IsoDate;
const todayArb = fc
  .date({ min: new Date('2024-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map(iso);

const generate = async (today: IsoDate) => {
  const r = await generateDemoVault(today, demoTemplate, openImmiConfig, fakeEncodeHeic);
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

describe('app-P61 demo-vault: generator correctness', () => {
  it('app-P61 demo-vault: generator correctness', async () => {
    await fc.assert(
      fc.asyncProperty(todayArb, fc.integer({ min: -400, max: 400 }), async (today, n) => {
        const out = await generate(today);

        // (b) round trip, no config warnings
        const vault = parse(out.vaultText);
        expect(validateAgainstConfig(vault, openImmiConfig)).toEqual([]);

        // (c) every status bucket is represented
        const statuses = new Set(
          deriveDates(vault).map((e) =>
            statusOf(e, today, resolveLeadDays(e, vault.settings, openImmiConfig.dateKinds)),
          ),
        );
        for (const s of ['overdue', 'due-soon', 'upcoming', 'done'] as const) {
          expect(statuses.has(s), s).toBe(true);
        }

        // (d) manifest and files map agree both ways
        const manifestPaths = out.manifest.files.map((f) => f.path);
        expect(new Set(manifestPaths).size).toBe(manifestPaths.length);
        const fileKeys = new Set<string>(out.files.keys());
        for (const p of manifestPaths) expect(fileKeys.has(p)).toBe(true);
        for (const k of fileKeys) expect(manifestPaths).toContain(k);

        // (e) shift equivariance
        const shiftedToday = shiftDate(today, n);
        const shifted = parse((await generate(shiftedToday)).vaultText);
        expect(shiftVault(shifted, -n)).toEqual(vault);
      }),
      { numRuns },
    );
  }, 300_000);
});
