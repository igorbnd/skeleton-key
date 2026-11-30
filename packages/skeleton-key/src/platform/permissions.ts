import type { Result } from '../core';
import type { StorageError, VaultAdapter } from '../storage';

export type PermissionState =
  | 'idle'
  | 'picking'
  | 'remembered'
  | 'needs-permission'
  | 'open'
  | 'denied'
  | 'forgotten';

export type PermissionAnswer = 'granted' | 'prompt' | 'denied';

export type PermissionEvent =
  | { type: 'pick'; userGesture: boolean }
  | { type: 'picked' }
  | { type: 'pick-failed' }
  | { type: 'handle-found' }
  | { type: 'permission-queried'; result: PermissionAnswer }
  | { type: 'reconnect'; userGesture: boolean }
  | { type: 'permission-requested'; result: PermissionAnswer }
  | { type: 'operation-failed'; code: StorageError }
  | { type: 'forget' };

export type PermissionEffect =
  | 'showDirectoryPicker'
  | 'queryPermission'
  | 'requestPermission'
  | 'clearStore';

export interface PermissionStep {
  state: PermissionState;
  effects: PermissionEffect[];
}

/** Pure transition function (D-21). Anything not in the table is a no-op. */
export function permissionReducer(s: PermissionState, e: PermissionEvent): PermissionStep {
  const same: PermissionStep = { state: s, effects: [] };
  switch (e.type) {
    case 'forget':
      return { state: 'forgotten', effects: ['clearStore'] };
    case 'pick':
      return s === 'idle' && e.userGesture === true
        ? { state: 'picking', effects: ['showDirectoryPicker'] }
        : same;
    case 'picked':
      return s === 'picking' ? { state: 'open', effects: [] } : same;
    case 'pick-failed':
      return s === 'picking' ? { state: 'idle', effects: [] } : same;
    case 'handle-found':
      return s === 'idle' ? { state: 'remembered', effects: ['queryPermission'] } : same;
    case 'permission-queried':
      if (s !== 'remembered') return same;
      return { state: e.result === 'granted' ? 'open' : 'needs-permission', effects: [] };
    case 'reconnect':
      return s === 'needs-permission' && e.userGesture === true
        ? { state: s, effects: ['requestPermission'] }
        : same;
    case 'permission-requested':
      if (s !== 'needs-permission') return same;
      if (e.result === 'granted') return { state: 'open', effects: [] };
      if (e.result === 'denied') return { state: 'denied', effects: [] };
      return same;
    case 'operation-failed':
      return s === 'open' &&
        (e.code === 'PERMISSION_PROMPT_NEEDED' || e.code === 'PERMISSION_DENIED')
        ? { state: 'needs-permission', effects: [] }
        : same;
    default:
      return same;
  }
}

export interface PermissionControllerDeps {
  pickFolder: (gesture: boolean) => Promise<Result<VaultAdapter, StorageError>>;
  queryPermission: () => Promise<PermissionAnswer>;
  requestPermission: (gesture: boolean) => Promise<PermissionAnswer>;
  clearStore: () => Promise<void>;
}

export interface PermissionController {
  readonly state: PermissionState;
  /** Adapter produced by the last successful `pick()`, else null. */
  readonly adapter: VaultAdapter | null;
  /** Call from a click handler only. */
  pick(): Promise<void>;
  /** Call from a click handler only. */
  reconnect(): Promise<void>;
  /** A remembered handle exists: query (never request) its permission. */
  handleFound(): Promise<void>;
  reportFailure(code: StorageError): void;
  forget(): Promise<void>;
  subscribe(fn: (s: PermissionState) => void): () => void;
}

export function createPermissionController(
  initial: PermissionState,
  deps: PermissionControllerDeps,
): PermissionController {
  let state = initial;
  let adapter: VaultAdapter | null = null;
  const listeners = new Set<(s: PermissionState) => void>();

  const dispatch = (event: PermissionEvent): PermissionEffect[] => {
    const step = permissionReducer(state, event);
    const changed = step.state !== state;
    state = step.state;
    if (changed) for (const fn of [...listeners]) fn(state);
    return step.effects;
  };

  const run = async (effects: PermissionEffect[], gesture: boolean): Promise<void> => {
    for (const effect of effects) {
      if (effect === 'showDirectoryPicker') {
        let picked: Result<VaultAdapter, StorageError>;
        try {
          picked = await deps.pickFolder(gesture);
        } catch {
          picked = { ok: false, error: 'UNSUPPORTED' };
        }
        if (picked.ok) {
          adapter = picked.value;
          dispatch({ type: 'picked' });
        } else {
          dispatch({ type: 'pick-failed' });
        }
      } else if (effect === 'queryPermission') {
        let result: PermissionAnswer;
        try {
          result = await deps.queryPermission();
        } catch {
          result = 'prompt';
        }
        dispatch({ type: 'permission-queried', result });
      } else if (effect === 'requestPermission') {
        let result: PermissionAnswer;
        try {
          result = await deps.requestPermission(gesture);
        } catch {
          result = 'prompt';
        }
        dispatch({ type: 'permission-requested', result });
      } else {
        try {
          await deps.clearStore();
        } catch {
          // clearing is best effort; state is already `forgotten`
        }
        adapter = null;
      }
    }
  };

  return {
    get state() {
      return state;
    },
    get adapter() {
      return adapter;
    },
    pick: () => run(dispatch({ type: 'pick', userGesture: true }), true),
    reconnect: () => run(dispatch({ type: 'reconnect', userGesture: true }), true),
    handleFound: () => run(dispatch({ type: 'handle-found' }), false),
    reportFailure(code) {
      dispatch({ type: 'operation-failed', code });
    },
    forget: () => run(dispatch({ type: 'forget' }), false),
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}
