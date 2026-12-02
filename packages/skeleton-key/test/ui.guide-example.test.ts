import { describe, expect, it, vi } from 'vitest';
import { fixtureConfig } from './fixtures/config';

vi.mock('../src/core', async (importActual) => {
  const actual = await importActual<typeof import('../src/core')>();
  return { ...actual, parseVault: () => actual.err({ code: 'INVALID_SCHEMA' as const }) };
});

describe('guide example failure', () => {
  it('exampleVaultText returns EXAMPLE_INVALID when the round trip fails', async () => {
    const { exampleVaultText } = await import('../src/ui/screens/guide/example-vault');
    const labels = { vaultName: 'a', member: 'b', documentTitle: 'c', fileLabel: 'd', dateTitle: 'e', note: 'f' };
    expect(exampleVaultText(fixtureConfig, labels)).toEqual({ ok: false, error: 'EXAMPLE_INVALID' });
  });
});
