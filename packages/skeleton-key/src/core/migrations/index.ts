import { err, ok } from '../result';
import type { CoreError, Result } from '../result';

export type MigrationErrorCode = 'UNSUPPORTED_VERSION' | 'INVALID_SCHEMA';
export type MigrationError = CoreError<MigrationErrorCode>;

export const LATEST_SCHEMA_VERSION = 1;

type PlainObject = Record<string, unknown>;

const isPlainObject = (v: unknown): v is PlainObject => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/** Convert one v0 Document (single path/fingerprint/status, `expires`) to v1. Never mutates its input. */
function migrateDocumentV0(doc: unknown): unknown {
  if (!isPlainObject(doc)) return doc;
  const out: PlainObject = {};
  const file: PlainObject = {};
  let hasFile = false;
  for (const [key, val] of Object.entries(doc)) {
    if (key === 'path' || key === 'fingerprint' || key === 'status') {
      file[key] = val;
      hasFile = true;
    } else if (key === 'expires') {
      out['expiresOn'] = val;
    } else {
      out[key] = val;
    }
  }
  if (hasFile && !('files' in out)) out['files'] = [file];
  return out;
}

/**
 * Upgrade a parsed vault value to the latest schema version. Pure; the input is never mutated.
 * Versions above the latest are rejected and never rewritten.
 */
export function migrate(value: unknown): Result<unknown, MigrationError> {
  if (!isPlainObject(value)) return err({ code: 'INVALID_SCHEMA' });

  let version = 0;
  if ('schemaVersion' in value && value['schemaVersion'] !== undefined) {
    const v = value['schemaVersion'];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
      return err({ code: 'INVALID_SCHEMA', pointer: '/schemaVersion' });
    }
    if (v > LATEST_SCHEMA_VERSION) return err({ code: 'UNSUPPORTED_VERSION', pointer: '/schemaVersion' });
    version = v;
  }

  if (version === LATEST_SCHEMA_VERSION) return ok(value);

  // version 0 -> 1
  const migrated: PlainObject = { ...value, schemaVersion: 1 };
  const docs = value['documents'];
  if (Array.isArray(docs)) migrated['documents'] = docs.map(migrateDocumentV0);
  return ok(migrated);
}
