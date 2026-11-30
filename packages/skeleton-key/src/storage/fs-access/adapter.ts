import { err, ok } from '../../core';
import type { Result } from '../../core';
import { DirectAdapter } from '../direct-adapter';
import { mapDomError } from '../errors';
import type { StorageError } from '../errors';
import type { AdapterCapabilities, AdapterDeps, VaultAdapter } from '../types';
import { FsStore } from './fs-store';
import type { DirHandleLike } from './types';

export interface FsAccessDeps extends AdapterDeps {
  showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<DirHandleLike>;
}

const CAPABILITIES: AdapterCapabilities = {
  write: 'direct',
  createFolders: true,
  addFiles: true,
  backups: true,
  reconnect: true,
};

function fromHandle(handle: DirHandleLike, deps: AdapterDeps): VaultAdapter {
  // A real handle name never has a separator; drop one defensively so no path can leak into displayName.
  const displayName = /[\\/]/.test(handle.name) ? '' : handle.name;
  return new DirectAdapter({
    kind: 'fs-access',
    store: new FsStore(handle, deps.dataDir),
    displayName,
    capabilities: CAPABILITIES,
    deps,
  });
}

/** Call `pick` only from a user-gesture handler. `fromHandle` never prompts. */
async function pick(appId: string, deps: FsAccessDeps): Promise<Result<VaultAdapter, StorageError>> {
  if (typeof deps.showDirectoryPicker !== 'function') return err('UNSUPPORTED');
  try {
    const handle = await deps.showDirectoryPicker({ id: appId, mode: 'readwrite' });
    return ok(fromHandle(handle, deps));
  } catch (e) {
    return err(mapDomError(e, 'pick'));
  }
}

export const FsAccessAdapter = { pick, fromHandle };
