import { err, ok, parseVault, serializeVault, type AppConfig, type Result, type Vault, type VaultErrorCode } from '../../core';

/** Counts shown in the import confirmation (Req 19.9). */
export interface ImportSummary {
  members: number;
  documents: number;
  dates: number;
}

export interface ImportedVault {
  vault: Vault;
  summary: ImportSummary;
}

/** Codes only: never a value, name, path or title (Req 19.11, 19.12). */
export type VaultImportError =
  | { code: 'INVALID_VAULT'; cause: VaultErrorCode; pointer?: string }
  | { code: 'WRONG_APP' };

/** The text of the "Export vault data" download (Req 19.8). One call, no extra JSON round trip. */
export function exportVaultText(vault: Vault): string {
  return serializeVault(vault);
}

/** Counts of members, documents and dates in a vault. */
export function summariseVault(vault: Vault): ImportSummary {
  return { members: vault.members.length, documents: vault.documents.length, dates: vault.dates.length };
}

/**
 * Import path (Req 19.9 to 19.12): parse the text, check the app id, and return the vault with its counts.
 * Never throws. The caller confirms, then calls `session.save`; on any error the session vault stays unchanged.
 */
export function importVaultText(text: string, config: Pick<AppConfig, 'id'>): Result<ImportedVault, VaultImportError> {
  const parsed = parseVault(text);
  if (!parsed.ok) {
    const { code, pointer } = parsed.error;
    return err(pointer === undefined ? { code: 'INVALID_VAULT', cause: code } : { code: 'INVALID_VAULT', cause: code, pointer });
  }
  if (parsed.value.app !== config.id) return err({ code: 'WRONG_APP' });
  return ok({ vault: parsed.value, summary: summariseVault(parsed.value) });
}
