import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/locales/en.json';
import uk from '../src/i18n/locales/uk.json';
import type { Mode, PermissionState } from '../src/platform';
import { SESSION_ERROR_CODES, STORAGE_ERROR_CODES } from '../src/storage';
import type { AdapterCapabilities, SessionError, StorageError } from '../src/storage';
import { toSessionViewState } from '../src/ui/app/session-view-state';
import { numRuns } from './arbitraries';

const enKeys = en as Record<string, string>;
const ukKeys = uk as Record<string, string>;

const PERMISSIONS: readonly PermissionState[] = [
  'idle', 'picking', 'remembered', 'needs-permission', 'open', 'denied', 'forgotten',
];
const MODES: readonly Mode[] = ['read-write', 'read-only', 'demo-only'];

const arbCapabilities: fc.Arbitrary<AdapterCapabilities | null> = fc.option(
  fc.record({
    write: fc.constantFrom('direct', 'download', 'memory'),
    createFolders: fc.boolean(),
    addFiles: fc.boolean(),
    backups: fc.boolean(),
    reconnect: fc.boolean(),
  }),
  { nil: null },
);

const arbError: fc.Arbitrary<SessionError | StorageError | null> = fc.oneof(
  fc.constant(null),
  fc.constantFrom<StorageError>(...STORAGE_ERROR_CODES),
  fc.constantFrom<SessionError>(
    ...SESSION_ERROR_CODES.filter((c) => c !== 'INVALID_VAULT'),
  ),
  fc.constant<SessionError>({ code: 'INVALID_VAULT', cause: 'INVALID_JSON' } as unknown as SessionError),
);

describe('ui-P48 session view-state: total, reason key resolves, actions follow capabilities', () => {
  it('ui-P48 session view-state: reasonKey exists in en and uk; reconnect / create-folders iff capability', () => {
    // **Validates: Requirements 8.1, 8.2, 8.3**
    fc.assert(
      fc.property(
        fc.constantFrom(...PERMISSIONS),
        fc.constantFrom(...MODES),
        arbCapabilities,
        arbError,
        (permission, mode, caps, err) => {
          const s = toSessionViewState(permission, mode, caps, err);
          expect(enKeys[s.reasonKey]).toBeTypeOf('string');
          expect(ukKeys[s.reasonKey]).toBeTypeOf('string');
          expect(s.actions.includes('reconnect')).toBe(caps?.reconnect === true);
          expect(s.actions.includes('create-folders')).toBe(caps?.createFolders === true);
        },
      ),
      { numRuns },
    );
  });
});
