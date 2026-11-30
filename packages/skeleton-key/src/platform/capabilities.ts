import type { MessageKey } from '../core';

export interface CapabilityEnv {
  showDirectoryPicker?: unknown;
  isSecureContext?: boolean;
  document?: { createElement(tag: 'input'): { webkitdirectory?: unknown } };
  self?: unknown;
  top?: { location?: { href?: unknown } } | null;
  storage?: { persist?: unknown };
}

export interface CapabilityReport {
  fsAccess: boolean;
  directoryInput: boolean;
  secureContext: boolean;
  inCrossOriginFrame: boolean;
  persistentStorage: boolean;
}

export type Mode = 'read-write' | 'read-only' | 'demo-only';
export type ModeReason = 'FS_ACCESS' | 'FS_ACCESS_BLOCKED' | 'NO_FS_ACCESS' | 'NO_DIRECTORY_SUPPORT';

function probe(fn: () => boolean): boolean {
  try {
    return fn();
  } catch {
    return false;
  }
}

/** Feature detection only. Never reads the user-agent string. Never throws. */
export function detectCapabilities(env: CapabilityEnv): CapabilityReport {
  const secureContext = probe(() => env.isSecureContext === true);
  const persistentStorage = probe(() => typeof env.storage?.persist === 'function');
  const inCrossOriginFrame = probe(() => {
    const top = env.top;
    const self = env.self;
    if (top === undefined || top === null || self === undefined || self === null) return false;
    if (top === self) return false;
    try {
      void top.location?.href;
      return false;
    } catch {
      return true;
    }
  });
  const hasPicker = probe(() => typeof env.showDirectoryPicker === 'function');
  const fsAccess = hasPicker && secureContext && !inCrossOriginFrame;
  const directoryInput = probe(() => {
    const doc = env.document;
    if (!doc) return false;
    const input = doc.createElement('input');
    return 'webkitdirectory' in input;
  });
  return { fsAccess, directoryInput, secureContext, inCrossOriginFrame, persistentStorage };
}

export function chooseMode(r: CapabilityReport): { mode: Mode; reason: ModeReason; key: MessageKey } {
  const pick = (mode: Mode, reason: ModeReason) => ({ mode, reason, key: `platform.mode.${reason}` });
  if (r.fsAccess) return pick('read-write', 'FS_ACCESS');
  if (r.directoryInput) {
    return !r.secureContext || r.inCrossOriginFrame
      ? pick('read-only', 'FS_ACCESS_BLOCKED')
      : pick('read-only', 'NO_FS_ACCESS');
  }
  return pick('demo-only', 'NO_DIRECTORY_SUPPORT');
}
