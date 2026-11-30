import { describe, expect, it } from 'vitest';
import { chooseMode, detectCapabilities, type CapabilityEnv } from '../src/platform/capabilities';

const picker = () => undefined;
const dirInput = { document: { createElement: () => ({ webkitdirectory: false }) } };
const self = {};

function env(over: Partial<CapabilityEnv>): CapabilityEnv {
  return over;
}

describe('detectCapabilities', () => {
  it('returns all false for an empty env without throwing', () => {
    expect(detectCapabilities({})).toEqual({
      fsAccess: false,
      directoryInput: false,
      secureContext: false,
      inCrossOriginFrame: false,
      persistentStorage: false,
    });
  });

  // every combination of picker x secure x cross-origin
  for (const hasPicker of [false, true]) {
    for (const secure of [false, true]) {
      for (const cross of [false, true]) {
        it(`picker=${hasPicker} secure=${secure} crossOrigin=${cross}`, () => {
          const top = cross
            ? {
                get location(): never {
                  throw new Error('SecurityError');
                },
              }
            : { location: { href: 'x' } };
          const r = detectCapabilities(
            env({
              ...(hasPicker ? { showDirectoryPicker: picker } : {}),
              isSecureContext: secure,
              self,
              top,
            }),
          );
          expect(r.secureContext).toBe(secure);
          expect(r.inCrossOriginFrame).toBe(cross);
          expect(r.fsAccess).toBe(hasPicker && secure && !cross);
        });
      }
    }
  }

  it('same-window top is not cross-origin', () => {
    const r = detectCapabilities(env({ self, top: self as never, isSecureContext: true }));
    expect(r.inCrossOriginFrame).toBe(false);
  });

  it('detects directory input via webkitdirectory', () => {
    expect(detectCapabilities(dirInput).directoryInput).toBe(true);
    expect(
      detectCapabilities({ document: { createElement: () => ({}) } }).directoryInput,
    ).toBe(false);
  });

  it('detects persistent storage', () => {
    expect(detectCapabilities({ storage: { persist: () => true } }).persistentStorage).toBe(true);
    expect(detectCapabilities({ storage: {} }).persistentStorage).toBe(false);
  });

  it('survives throwing probes', () => {
    const bad = {
      get showDirectoryPicker(): never {
        throw new Error('x');
      },
      get isSecureContext(): never {
        throw new Error('x');
      },
      get storage(): never {
        throw new Error('x');
      },
      get document(): never {
        throw new Error('x');
      },
      get self(): never {
        throw new Error('x');
      },
      get top(): never {
        throw new Error('x');
      },
    } as unknown as CapabilityEnv;
    expect(() => detectCapabilities(bad)).not.toThrow();
    expect(detectCapabilities(bad)).toEqual({
      fsAccess: false,
      directoryInput: false,
      secureContext: false,
      inCrossOriginFrame: false,
      persistentStorage: false,
    });
  });

  it('does not read a user-agent string', () => {
    const reads: string[] = [];
    const proxy = new Proxy(
      {},
      {
        get(_t, p) {
          reads.push(String(p));
          return undefined;
        },
        has(_t, p) {
          reads.push(String(p));
          return false;
        },
      },
    ) as CapabilityEnv;
    detectCapabilities(proxy);
    expect(reads.some((k) => /user.?agent|navigator|platform/i.test(k))).toBe(false);
  });
});

describe('chooseMode', () => {
  const base = {
    fsAccess: false,
    directoryInput: false,
    secureContext: true,
    inCrossOriginFrame: false,
    persistentStorage: false,
  };

  it('read-write when fsAccess', () => {
    expect(chooseMode({ ...base, fsAccess: true })).toEqual({
      mode: 'read-write',
      reason: 'FS_ACCESS',
      key: 'platform.mode.FS_ACCESS',
    });
  });

  it('read-only with NO_FS_ACCESS when a secure top-level page lacks the picker', () => {
    const m = chooseMode({ ...base, directoryInput: true });
    expect(m).toMatchObject({ mode: 'read-only', reason: 'NO_FS_ACCESS', key: 'platform.mode.NO_FS_ACCESS' });
  });

  it('read-only with FS_ACCESS_BLOCKED when insecure or framed', () => {
    expect(chooseMode({ ...base, directoryInput: true, secureContext: false }).reason).toBe('FS_ACCESS_BLOCKED');
    expect(chooseMode({ ...base, directoryInput: true, inCrossOriginFrame: true }).reason).toBe('FS_ACCESS_BLOCKED');
  });

  it('demo-only when nothing is supported', () => {
    expect(chooseMode(base)).toEqual({
      mode: 'demo-only',
      reason: 'NO_DIRECTORY_SUPPORT',
      key: 'platform.mode.NO_DIRECTORY_SUPPORT',
    });
  });
});
