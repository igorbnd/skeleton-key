import { describe, expect, it } from 'vitest';
import { err, ok, parseVault } from '@skeleton-key/kit/core';
import type { IsoDate, Result } from '@skeleton-key/kit/core';
import { openImmiConfig } from '../../apps/openimmi/src/config';
import { demoTemplate } from '../../apps/openimmi/scripts/demo-template';
import type { DemoTemplate } from './types.ts';
import { WATERMARK, generateDemoVault } from './generate.ts';
import type { GeneratorDeps, GeneratorErrorCode } from './generate.ts';

// Requirements 10.7, 10.8, 11.1-11.4, 11.9-11.13, 11.15.
const TODAY = '2026-12-01' as IsoDate;
const HEIC_STUB = new Uint8Array([0, 0, 0, 12, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
const okEncoder: GeneratorDeps = { encodeHeic: async () => ok(HEIC_STUB) };
const latin1 = (b: Uint8Array | string): string =>
  typeof b === 'string' ? b : Array.from(b, (c) => String.fromCharCode(c)).join('');

describe('generateDemoVault', () => {
  it('succeeds, and the vault round-trips through parseVault', async () => {
    const r = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, okEncoder);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const parsed = parseVault(r.value.vaultText);
    expect(parsed.ok).toBe(true);
    expect(r.value.manifest.files.length).toBe(r.value.files.size);
  });

  it('is deterministic for a fixed today', async () => {
    const a = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, okEncoder);
    const b = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, okEncoder);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.value.vaultText).toBe(b.value.vaultText);
      for (const [p, c] of a.value.files) expect(latin1(b.value.files.get(p) ?? '')).toBe(latin1(c));
    }
  });

  it('every rendered file contains the watermark text', async () => {
    const r = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, okEncoder);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const kinds = new Set<string>();
    for (const [path, content] of r.value.files) {
      kinds.add(path.slice(path.lastIndexOf('.') + 1));
      expect(latin1(content), path).toContain(WATERMARK);
    }
    expect([...kinds].sort()).toEqual(['eml', 'heic', 'pdf', 'png']);
  });

  it('hands the HEIC encoder a watermarked image', async () => {
    const seen: string[] = [];
    const deps: GeneratorDeps = {
      encodeHeic: async (bytes) => {
        seen.push(latin1(bytes));
        return ok(HEIC_STUB);
      },
    };
    await generateDemoVault(TODAY, demoTemplate, openImmiConfig, deps);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.slice(1).every((s) => s.includes(WATERMARK))).toBe(true);
  });

  it('INVALID_TODAY for a malformed or impossible date', async () => {
    for (const bad of ['2026-02-30', 'tomorrow', '']) {
      const r = await generateDemoVault(bad as IsoDate, demoTemplate, openImmiConfig, okEncoder);
      expect(r).toEqual({ ok: false, error: { code: 'INVALID_TODAY' } });
    }
  });

  it('INVALID_TEMPLATE with a pointer-shaped detail and no file names', async () => {
    const broken: DemoTemplate = structuredClone(demoTemplate);
    const doc = broken.documents[2];
    if (!doc) throw new Error('fixture');
    doc.category = 'no-such-category';
    const r = await generateDemoVault(TODAY, broken, openImmiConfig, okEncoder);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toEqual({ code: 'INVALID_TEMPLATE', detail: '/documents/2/category' });
  });

  it('INVALID_TEMPLATE with a pointer for an undeclared member type, and vault name and template id come from config', async () => {
    const t = structuredClone(demoTemplate);
    t.members[1]!.type = 'undeclared';
    const bad = await generateDemoVault(TODAY, t, openImmiConfig, okEncoder);
    expect(!bad.ok && bad.error).toEqual({ code: 'INVALID_TEMPLATE', detail: '/members/1/type' });
    const good = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, okEncoder);
    if (!good.ok) throw new Error('fixture');
    const parsed = parseVault(good.value.vaultText);
    if (!parsed.ok) throw new Error('fixture');
    expect(parsed.value.vault.name).toBe(openImmiConfig.name);
    expect(parsed.value.vault.template).toBe(openImmiConfig.folderTemplates[0]?.id);
  });
  it('INVALID_TEMPLATE for an unknown date kind, offset out of range and missing member', async () => {
    const mutate = (fn: (t: DemoTemplate) => void): Promise<Result<unknown, { code: GeneratorErrorCode; detail?: string }>> => {
      const t = structuredClone(demoTemplate);
      fn(t);
      return generateDemoVault(TODAY, t, openImmiConfig, okEncoder);
    };
    const kind = await mutate((t) => void (t.dates[0]!.kind = 'nope'));
    const offset = await mutate((t) => void (t.dates[0]!.offsetDays = Number.MAX_SAFE_INTEGER));
    const member = await mutate((t) => void (t.documents[0]!.memberIds = ['zz']));
    for (const r of [kind, offset, member]) {
      expect(!r.ok && r.error.code).toBe('INVALID_TEMPLATE');
      if (!r.ok) expect(r.error.detail).toMatch(/^\/[A-Za-z0-9/]+$/);
    }
    expect(!kind.ok && kind.error.detail).toBe('/dates/0/kind');
  });

  it('HEIF_ENCODER_MISSING is detected before any render, with no partial result', async () => {
    let calls = 0;
    const deps: GeneratorDeps = {
      encodeHeic: async () => {
        calls += 1;
        return err('HEIF_ENCODER_MISSING');
      },
    };
    const r = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, deps);
    expect(r).toEqual({ ok: false, error: { code: 'HEIF_ENCODER_MISSING' } });
    expect(calls).toBe(1);
  });

  it('does not need the encoder when the template has no HEIC files', async () => {
    const t = structuredClone(demoTemplate);
    t.documents = t.documents.filter((d) => d.files.every((f) => f.kind !== 'heic'));
    t.dates = t.dates.filter((e) => e.documentIds.every((id) => t.documents.some((d) => d.id === id)));
    const deps: GeneratorDeps = { encodeHeic: async () => err('HEIF_ENCODER_MISSING') };
    const r = await generateDemoVault(TODAY, t, openImmiConfig, deps);
    expect(r.ok).toBe(true);
  });

  it('WATERMARK_FAILED when a render step fails', async () => {
    let n = 0;
    const deps: GeneratorDeps = {
      encodeHeic: async () => {
        n += 1;
        if (n === 1) return ok(HEIC_STUB); // probe
        throw new Error('boom');
      },
    };
    const r = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, deps);
    expect(r).toEqual({ ok: false, error: { code: 'WATERMARK_FAILED' } });
  });

  it('WATERMARK_FAILED when the encoder reports a render error', async () => {
    let n = 0;
    const deps: GeneratorDeps = {
      encodeHeic: async () => (++n === 1 ? ok(HEIC_STUB) : err('WATERMARK_FAILED')),
    };
    const r = await generateDemoVault(TODAY, demoTemplate, openImmiConfig, deps);
    expect(!r.ok && r.error.code).toBe('WATERMARK_FAILED');
  });
});
