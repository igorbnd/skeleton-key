import { LATEST_SCHEMA_VERSION } from '../../core';
import type { AppConfig, Vault } from '../../core';

export interface EmptyVaultContext {
  now: () => number;
  nextId: () => string;
}

/** An in-memory vault for a folder with no `vault.json`. Nothing is written (Req 13.2). */
export function createEmptyVault(config: AppConfig, ctx: EmptyVaultContext): Vault {
  const createdAt = new Date(ctx.now()).toISOString().replace(/\.\d{3}Z$/, 'Z');
  const template = config.folderTemplates[0]?.id;
  return {
    schemaVersion: LATEST_SCHEMA_VERSION,
    app: config.id,
    vault: {
      id: ctx.nextId(),
      name: config.name,
      createdAt,
      ...(template === undefined ? {} : { template }),
    },
    members: [],
    documents: [],
    dates: [],
    settings: {},
  };
}
