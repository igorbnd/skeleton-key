import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { StorageError } from '../src/storage';
import { MemoryAdapter } from '../src/storage/memory/adapter';
import { createPermissionController, permissionReducer } from '../src/platform/permissions';
import type {
  PermissionAnswer,
  PermissionEffect,
  PermissionEvent,
  PermissionState,
} from '../src/platform/permissions';
import { numRuns } from './arbitraries';
import { fixtureConfig } from './fixtures/config';
import { fixedClock, stubHasher } from './support/stubs';
import { FakeDirectoryHandle } from './support/fake-directory-handle';

const STATES: readonly PermissionState[] = [
  'idle',
  'picking',
  'remembered',
  'needs-permission',
  'open',
  'denied',
  'forgotten',
];
const ANSWERS: readonly PermissionAnswer[] = ['granted', 'prompt', 'denied'];
const ALL_CODES: readonly StorageError[] = [
  'UNSUPPORTED',
  'ABORTED',
  'BLOCKED_FOLDER',
  'PERMISSION_PROMPT_NEEDED',
  'PERMISSION_DENIED',
  'NOT_FOUND',
  'CONFLICT',
  'BACKUP_FAILED',
  'WRITE_FAILED',
  'QUOTA_EXCEEDED',
  'FOLDER_TOO_LARGE',
  'ALREADY_EXISTS',
];

/** Every event type, with `userGesture` both true and false. Kept local: test/arbitraries.ts is not edited here. */
export const arbPermissionEvent: fc.Arbitrary<PermissionEvent> = fc.oneof(
  fc.boolean().map((userGesture): PermissionEvent => ({ type: 'pick', userGesture })),
  fc.constant<PermissionEvent>({ type: 'picked' }),
  fc.constant<PermissionEvent>({ type: 'pick-failed' }),
  fc.constant<PermissionEvent>({ type: 'handle-found' }),
  fc.constantFrom(...ANSWERS).map((result): PermissionEvent => ({ type: 'permission-queried', result })),
  fc.boolean().map((userGesture): PermissionEvent => ({ type: 'reconnect', userGesture })),
  fc.constantFrom(...ANSWERS).map((result): PermissionEvent => ({ type: 'permission-requested', result })),
  fc.constantFrom(...ALL_CODES).map((code): PermissionEvent => ({ type: 'operation-failed', code })),
  fc.constant<PermissionEvent>({ type: 'forget' }),
);

const arbState = fc.constantFrom(...STATES);

/** The literal D-21 table (Requirement 12.2 to 12.12). Anything else is a no-op. */
function expectedStep(s: PermissionState, e: PermissionEvent): { state: PermissionState; effects: PermissionEffect[] } {
  if (e.type === 'forget') return { state: 'forgotten', effects: ['clearStore'] };
  if (s === 'idle' && e.type === 'pick' && e.userGesture) return { state: 'picking', effects: ['showDirectoryPicker'] };
  if (s === 'picking' && e.type === 'picked') return { state: 'open', effects: [] };
  if (s === 'picking' && e.type === 'pick-failed') return { state: 'idle', effects: [] };
  if (s === 'idle' && e.type === 'handle-found') return { state: 'remembered', effects: ['queryPermission'] };
  if (s === 'remembered' && e.type === 'permission-queried') {
    return { state: e.result === 'granted' ? 'open' : 'needs-permission', effects: [] };
  }
  if (s === 'needs-permission' && e.type === 'reconnect' && e.userGesture) {
    return { state: s, effects: ['requestPermission'] };
  }
  if (s === 'needs-permission' && e.type === 'permission-requested' && e.result === 'granted') {
    return { state: 'open', effects: [] };
  }
  if (s === 'needs-permission' && e.type === 'permission-requested' && e.result === 'denied') {
    return { state: 'denied', effects: [] };
  }
  if (
    s === 'open' &&
    e.type === 'operation-failed' &&
    (e.code === 'PERMISSION_PROMPT_NEEDED' || e.code === 'PERMISSION_DENIED')
  ) {
    return { state: 'needs-permission', effects: [] };
  }
  return { state: s, effects: [] };
}

describe('storage-P33 permissions: only listed transitions and gesture-only prompts', () => {
  /** **Validates: Requirements 12.2, 12.8, 12.13, 12.14, 12.15, 19.6** */
  it('storage-P33 reducer matches the literal transition table', () => {
    fc.assert(
      fc.property(arbState, arbPermissionEvent, (s, e) => {
        expect(permissionReducer(s, e)).toEqual(expectedStep(s, e));
      }),
      { numRuns },
    );
  });

  /** **Validates: Requirements 12.13, 12.15** */
  it('storage-P33 prompting effects only follow an event with userGesture true', () => {
    fc.assert(
      fc.property(arbState, arbPermissionEvent, (s, e) => {
        const { effects } = permissionReducer(s, e);
        if (effects.includes('showDirectoryPicker') || effects.includes('requestPermission')) {
          expect(e.type === 'pick' || e.type === 'reconnect').toBe(true);
          expect((e as { userGesture?: boolean }).userGesture).toBe(true);
        }
        if ((e.type === 'pick' || e.type === 'reconnect') && !e.userGesture) {
          expect(permissionReducer(s, e)).toEqual({ state: s, effects: [] });
        }
      }),
      { numRuns },
    );
  });

  /** **Validates: Requirements 12.2, 12.8, 12.14, 16.5** */
  it('storage-P33 any event sequence only reaches states via listed transitions', () => {
    fc.assert(
      fc.property(fc.array(arbPermissionEvent, { maxLength: 40 }), (events) => {
        let s: PermissionState = 'idle';
        for (const e of events) {
          const step = permissionReducer(s, e);
          expect(step).toEqual(expectedStep(s, e));
          s = step.state;
        }
      }),
      { numRuns },
    );
  });

  // ---- stateful half: controller wired to a FakeDirectoryHandle ----

  interface Model {
    state: PermissionState;
    requests: number;
    clears: number;
  }
  interface Real {
    handle: FakeDirectoryHandle;
    controller: ReturnType<typeof createPermissionController>;
    clears: () => number;
    pickOk: { value: boolean };
  }

  const answerOf = (handle: FakeDirectoryHandle): PermissionAnswer =>
    handle.permissionState as PermissionAnswer;

  const check = (m: Model, r: Real): void => {
    expect(r.controller.state).toBe(m.state);
    expect(r.handle.requestPermissionCallCount).toBe(m.requests);
    expect(r.clears()).toBe(m.clears);
  };

  class PickCmd implements fc.AsyncCommand<Model, Real> {
    constructor(readonly ok: boolean) {}
    check = (): boolean => true;
    async run(m: Model, r: Real): Promise<void> {
      r.pickOk.value = this.ok;
      await r.controller.pick();
      if (m.state === 'idle') m.state = this.ok ? 'open' : 'idle';
      check(m, r);
    }
    toString = (): string => `pick(ok=${this.ok})`;
  }

  class HandleFoundCmd implements fc.AsyncCommand<Model, Real> {
    constructor(readonly perm: PermissionAnswer) {}
    check = (): boolean => true;
    async run(m: Model, r: Real): Promise<void> {
      r.handle.setPermission(this.perm);
      await r.controller.handleFound();
      if (m.state === 'idle') m.state = this.perm === 'granted' ? 'open' : 'needs-permission';
      check(m, r);
    }
    toString = (): string => `handleFound(${this.perm})`;
  }

  class ReconnectCmd implements fc.AsyncCommand<Model, Real> {
    constructor(readonly perm: PermissionAnswer) {}
    check = (): boolean => true;
    async run(m: Model, r: Real): Promise<void> {
      r.handle.setPermission(this.perm);
      await r.controller.reconnect();
      if (m.state === 'needs-permission') {
        m.requests += 1;
        const after = answerOf(r.handle);
        // `prompt` is resolved by requestPermission to the handle's configured result.
        m.state = after === 'granted' ? 'open' : 'denied';
      }
      check(m, r);
    }
    toString = (): string => `reconnect(${this.perm})`;
  }

  class FailCmd implements fc.AsyncCommand<Model, Real> {
    constructor(readonly code: StorageError) {}
    check = (): boolean => true;
    async run(m: Model, r: Real): Promise<void> {
      r.controller.reportFailure(this.code);
      if (m.state === 'open' && (this.code === 'PERMISSION_PROMPT_NEEDED' || this.code === 'PERMISSION_DENIED')) {
        m.state = 'needs-permission';
      }
      check(m, r);
    }
    toString = (): string => `reportFailure(${this.code})`;
  }

  class ForgetCmd implements fc.AsyncCommand<Model, Real> {
    check = (): boolean => true;
    async run(m: Model, r: Real): Promise<void> {
      await r.controller.forget();
      m.state = 'forgotten';
      m.clears += 1;
      check(m, r);
    }
    toString = (): string => 'forget';
  }

  const arbCommands = fc.commands(
    [
      fc.boolean().map((ok) => new PickCmd(ok)),
      fc.constantFrom(...ANSWERS).map((p) => new HandleFoundCmd(p)),
      fc.constantFrom(...ANSWERS).map((p) => new ReconnectCmd(p)),
      fc.constantFrom(...ALL_CODES).map((c) => new FailCmd(c)),
      fc.constant(new ForgetCmd()),
    ],
    { maxCommands: 30 },
  );

  /** **Validates: Requirements 12.8, 12.13, 12.15, 12.16, 16.5, 19.6** */
  it('storage-P33 controller follows the model and calls requestPermission only on gestured reconnect', async () => {
    await fc.assert(
      fc.asyncProperty(arbCommands, fc.constantFrom('granted' as const, 'denied' as const), async (cmds, requestResult) => {
        const handle = new FakeDirectoryHandle({ permission: 'prompt', requestResult });
        let clears = 0;
        const pickOk = { value: true };
        const controller = createPermissionController('idle', {
          pickFolder: async () =>
            pickOk.value
              ? { ok: true, value: MemoryAdapter.fromFiles({}, { dataDir: fixtureConfig.dataDir, sha256: stubHasher, now: fixedClock().now }) }
              : { ok: false, error: 'ABORTED' },
          queryPermission: () => handle.queryPermission(),
          requestPermission: () => handle.requestPermission(),
          clearStore: async () => {
            clears += 1;
          },
        });
        // Construction never prompts.
        expect(handle.requestPermissionCallCount).toBe(0);
        const model: Model = { state: 'idle', requests: 0, clears: 0 };
        await fc.asyncModelRun(() => ({ model, real: { handle, controller, clears: () => clears, pickOk } }), cmds);
      }),
      { numRuns },
    );
  });
});
