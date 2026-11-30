import { describe, expect, it, vi } from 'vitest';
import type { StorageError, VaultAdapter } from '../src/storage';
import {
  createPermissionController,
  permissionReducer,
  type PermissionControllerDeps,
  type PermissionEvent,
  type PermissionState,
  type PermissionAnswer,
} from '../src/platform/permissions';

const STATES: PermissionState[] = [
  'idle',
  'picking',
  'remembered',
  'needs-permission',
  'open',
  'denied',
  'forgotten',
];
const ANSWERS: PermissionAnswer[] = ['granted', 'prompt', 'denied'];
const CODES: StorageError[] = [
  'UNSUPPORTED',
  'ABORTED',
  'PERMISSION_PROMPT_NEEDED',
  'PERMISSION_DENIED',
  'WRITE_FAILED',
];

const step = (s: PermissionState, e: PermissionEvent) => permissionReducer(s, e);
const noop = (s: PermissionState) => ({ state: s, effects: [] });

describe('permissionReducer transition table', () => {
  it('pick: idle + gesture -> picking with showDirectoryPicker', () => {
    expect(step('idle', { type: 'pick', userGesture: true })).toEqual({
      state: 'picking',
      effects: ['showDirectoryPicker'],
    });
  });

  it('pick without a gesture, or from any other state, is a no-op', () => {
    for (const s of STATES) {
      expect(step(s, { type: 'pick', userGesture: false })).toEqual(noop(s));
      if (s !== 'idle') expect(step(s, { type: 'pick', userGesture: true })).toEqual(noop(s));
    }
  });

  it('picked: picking -> open; pick-failed: picking -> idle', () => {
    expect(step('picking', { type: 'picked' })).toEqual({ state: 'open', effects: [] });
    expect(step('picking', { type: 'pick-failed' })).toEqual({ state: 'idle', effects: [] });
    for (const s of STATES.filter((x) => x !== 'picking')) {
      expect(step(s, { type: 'picked' })).toEqual(noop(s));
      expect(step(s, { type: 'pick-failed' })).toEqual(noop(s));
    }
  });

  it('handle-found: idle -> remembered with queryPermission only', () => {
    expect(step('idle', { type: 'handle-found' })).toEqual({
      state: 'remembered',
      effects: ['queryPermission'],
    });
    for (const s of STATES.filter((x) => x !== 'idle')) {
      expect(step(s, { type: 'handle-found' })).toEqual(noop(s));
    }
  });

  it('permission-queried: remembered -> open on granted, else needs-permission', () => {
    expect(step('remembered', { type: 'permission-queried', result: 'granted' })).toEqual({
      state: 'open',
      effects: [],
    });
    for (const result of ['prompt', 'denied'] as const) {
      expect(step('remembered', { type: 'permission-queried', result })).toEqual({
        state: 'needs-permission',
        effects: [],
      });
    }
    for (const s of STATES.filter((x) => x !== 'remembered')) {
      for (const result of ANSWERS) {
        expect(step(s, { type: 'permission-queried', result })).toEqual(noop(s));
      }
    }
  });

  it('reconnect: needs-permission + gesture -> requestPermission, state unchanged', () => {
    expect(step('needs-permission', { type: 'reconnect', userGesture: true })).toEqual({
      state: 'needs-permission',
      effects: ['requestPermission'],
    });
    for (const s of STATES) {
      expect(step(s, { type: 'reconnect', userGesture: false })).toEqual(noop(s));
      if (s !== 'needs-permission') {
        expect(step(s, { type: 'reconnect', userGesture: true })).toEqual(noop(s));
      }
    }
  });

  it('permission-requested: granted -> open, denied -> denied, prompt stays', () => {
    expect(step('needs-permission', { type: 'permission-requested', result: 'granted' })).toEqual({
      state: 'open',
      effects: [],
    });
    expect(step('needs-permission', { type: 'permission-requested', result: 'denied' })).toEqual({
      state: 'denied',
      effects: [],
    });
    expect(step('needs-permission', { type: 'permission-requested', result: 'prompt' })).toEqual(
      noop('needs-permission'),
    );
    for (const s of STATES.filter((x) => x !== 'needs-permission')) {
      for (const result of ANSWERS) {
        expect(step(s, { type: 'permission-requested', result })).toEqual(noop(s));
      }
    }
  });

  it('operation-failed: only PERMISSION_* from open moves to needs-permission', () => {
    for (const code of CODES) {
      const isPerm = code === 'PERMISSION_PROMPT_NEEDED' || code === 'PERMISSION_DENIED';
      for (const s of STATES) {
        const expected = s === 'open' && isPerm ? 'needs-permission' : s;
        expect(step(s, { type: 'operation-failed', code })).toEqual({
          state: expected,
          effects: [],
        });
      }
    }
  });

  it('forget: any state -> forgotten with clearStore', () => {
    for (const s of STATES) {
      expect(step(s, { type: 'forget' })).toEqual({ state: 'forgotten', effects: ['clearStore'] });
    }
  });

  it('only pick and reconnect events produce prompting effects', () => {
    const events: PermissionEvent[] = [
      { type: 'pick', userGesture: true },
      { type: 'pick', userGesture: false },
      { type: 'picked' },
      { type: 'pick-failed' },
      { type: 'handle-found' },
      ...ANSWERS.map((result) => ({ type: 'permission-queried', result }) as const),
      { type: 'reconnect', userGesture: true },
      { type: 'reconnect', userGesture: false },
      ...ANSWERS.map((result) => ({ type: 'permission-requested', result }) as const),
      ...CODES.map((code) => ({ type: 'operation-failed', code }) as const),
      { type: 'forget' },
    ];
    for (const s of STATES) {
      for (const e of events) {
        const effects = step(s, e).effects;
        const prompting = effects.some(
          (x) => x === 'showDirectoryPicker' || x === 'requestPermission',
        );
        if (prompting) {
          expect(['pick', 'reconnect']).toContain(e.type);
          expect((e as { userGesture?: boolean }).userGesture).toBe(true);
        }
      }
    }
  });
});

function makeDeps(over: Partial<PermissionControllerDeps> = {}) {
  const adapter = { kind: 'memory' } as unknown as VaultAdapter;
  const deps = {
    pickFolder: vi.fn(async () => ({ ok: true as const, value: adapter })),
    queryPermission: vi.fn(async () => 'granted' as PermissionAnswer),
    requestPermission: vi.fn(async () => 'granted' as PermissionAnswer),
    clearStore: vi.fn(async () => undefined),
    ...over,
  } satisfies PermissionControllerDeps;
  return { deps, adapter };
}

describe('createPermissionController', () => {
  it('never calls any dep on construction', () => {
    const { deps } = makeDeps();
    const c = createPermissionController('idle', deps);
    expect(c.state).toBe('idle');
    expect(c.adapter).toBeNull();
    for (const fn of Object.values(deps)) expect(fn).not.toHaveBeenCalled();
  });

  it('pick() passes a gesture, stores the adapter and opens', async () => {
    const { deps, adapter } = makeDeps();
    const c = createPermissionController('idle', deps);
    await c.pick();
    expect(deps.pickFolder).toHaveBeenCalledWith(true);
    expect(c.state).toBe('open');
    expect(c.adapter).toBe(adapter);
  });

  it('pick() returns to idle when the picker fails or throws', async () => {
    const failing = makeDeps({
      pickFolder: vi.fn(async () => ({ ok: false as const, error: 'ABORTED' as const })),
    });
    const a = createPermissionController('idle', failing.deps);
    await a.pick();
    expect(a.state).toBe('idle');
    expect(a.adapter).toBeNull();

    const throwing = makeDeps({
      pickFolder: vi.fn(async () => {
        throw new Error('boom');
      }),
    });
    const b = createPermissionController('idle', throwing.deps);
    await b.pick();
    expect(b.state).toBe('idle');
  });

  it('pick() outside idle does not call the picker', async () => {
    const { deps } = makeDeps();
    const c = createPermissionController('open', deps);
    await c.pick();
    expect(deps.pickFolder).not.toHaveBeenCalled();
    expect(c.state).toBe('open');
  });

  it('handleFound() queries but never requests', async () => {
    const { deps } = makeDeps();
    const c = createPermissionController('idle', deps);
    await c.handleFound();
    expect(deps.queryPermission).toHaveBeenCalledTimes(1);
    expect(deps.requestPermission).not.toHaveBeenCalled();
    expect(c.state).toBe('open');
  });

  it('handleFound() lands in needs-permission on prompt, denied or a throwing query', async () => {
    for (const answer of ['prompt', 'denied'] as const) {
      const { deps } = makeDeps({ queryPermission: vi.fn(async () => answer) });
      const c = createPermissionController('idle', deps);
      await c.handleFound();
      expect(c.state).toBe('needs-permission');
      expect(deps.requestPermission).not.toHaveBeenCalled();
    }
    const { deps } = makeDeps({
      queryPermission: vi.fn(async () => {
        throw new Error('x');
      }),
    });
    const c = createPermissionController('idle', deps);
    await c.handleFound();
    expect(c.state).toBe('needs-permission');
  });

  it('reconnect() requests with a gesture and opens or denies', async () => {
    const ok = makeDeps();
    const a = createPermissionController('needs-permission', ok.deps);
    await a.reconnect();
    expect(ok.deps.requestPermission).toHaveBeenCalledWith(true);
    expect(a.state).toBe('open');

    const no = makeDeps({ requestPermission: vi.fn(async () => 'denied' as const) });
    const b = createPermissionController('needs-permission', no.deps);
    await b.reconnect();
    expect(b.state).toBe('denied');
  });

  it('reconnect() with a prompt answer or a throw stays in needs-permission', async () => {
    const p = makeDeps({ requestPermission: vi.fn(async () => 'prompt' as const) });
    const a = createPermissionController('needs-permission', p.deps);
    await a.reconnect();
    expect(a.state).toBe('needs-permission');

    const t = makeDeps({
      requestPermission: vi.fn(async () => {
        throw new Error('x');
      }),
    });
    const b = createPermissionController('needs-permission', t.deps);
    await b.reconnect();
    expect(b.state).toBe('needs-permission');
  });

  it('reconnect() from other states never calls requestPermission', async () => {
    for (const s of STATES.filter((x) => x !== 'needs-permission')) {
      const { deps } = makeDeps();
      const c = createPermissionController(s, deps);
      await c.reconnect();
      expect(deps.requestPermission).not.toHaveBeenCalled();
      expect(c.state).toBe(s);
    }
  });

  it('reportFailure with PERMISSION_* moves open to needs-permission; others do not', () => {
    for (const code of ['PERMISSION_PROMPT_NEEDED', 'PERMISSION_DENIED'] as const) {
      const c = createPermissionController('open', makeDeps().deps);
      c.reportFailure(code);
      expect(c.state).toBe('needs-permission');
    }
    const c = createPermissionController('open', makeDeps().deps);
    c.reportFailure('WRITE_FAILED');
    expect(c.state).toBe('open');
    const d = createPermissionController('idle', makeDeps().deps);
    d.reportFailure('PERMISSION_DENIED');
    expect(d.state).toBe('idle');
  });

  it('forget() clears the store, drops the adapter and ends in forgotten', async () => {
    const { deps } = makeDeps();
    const c = createPermissionController('idle', deps);
    await c.pick();
    expect(c.adapter).not.toBeNull();
    await c.forget();
    expect(deps.clearStore).toHaveBeenCalledTimes(1);
    expect(c.state).toBe('forgotten');
    expect(c.adapter).toBeNull();
  });

  it('forget() still reaches forgotten when clearStore throws', async () => {
    const { deps } = makeDeps({
      clearStore: vi.fn(async () => {
        throw new Error('x');
      }),
    });
    const c = createPermissionController('open', deps);
    await c.forget();
    expect(c.state).toBe('forgotten');
  });

  it('subscribe notifies on change only and unsubscribes', async () => {
    const { deps } = makeDeps();
    const c = createPermissionController('idle', deps);
    const seen: PermissionState[] = [];
    const off = c.subscribe((s) => seen.push(s));
    await c.pick();
    expect(seen).toEqual(['picking', 'open']);
    c.reportFailure('WRITE_FAILED'); // no state change
    expect(seen).toEqual(['picking', 'open']);
    off();
    await c.forget();
    expect(seen).toEqual(['picking', 'open']);
  });
});
