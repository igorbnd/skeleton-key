// Session provider (Req 6). Wires capability detection, the permission controller, the handle store,
// the adapters and `openSession` behind a React context. Branches on capability flags and mode only.
// Nothing here writes to the console: state and error codes live in React state.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { err } from '../../core';
import type { AppConfig, RelPath, Result, Vault } from '../../core';
import type { MessageKey as CoreMessageKey } from '../../core';
import {
  chooseMode,
  createHandleStore,
  createPermissionController,
  detectCapabilities,
  persistOnce,
} from '../../platform';
import type {
  CapabilityEnv,
  CapabilityReport,
  HandleStore,
  IDBFactoryLike,
  Mode,
  ModeReason,
  PermissionAnswer,
  PermissionController,
  PermissionState,
} from '../../platform';
import {
  FileInputAdapter,
  FsAccessAdapter,
  MemoryAdapter,
  errorCode,
  openSession,
  subtleSha256,
} from '../../storage';
import type {
  AddOptions,
  AdapterDeps,
  DirHandleLike,
  FetchLike,
  FileLike,
  SessionError,
  SessionResult,
  StorageError,
  VaultAdapter,
  VaultSession,
} from '../../storage';
import { createClock } from '../clock';
import type { Clock } from '../clock';
import type { UiErrorCode } from '../errors';

type ModeKey = CoreMessageKey;

export type SessionLastError = SessionError | StorageError | UiErrorCode;

export interface SessionProviderValue {
  capabilityReport: CapabilityReport;
  mode: { mode: Mode; reason: ModeReason; key: ModeKey };
  permissionState: PermissionState;
  session: VaultSession | null;
  /** Bumped after every session operation, so consumers re-read the mutable session. */
  revision: number;
  lastError: SessionLastError | null;
  /** Display name (never a path) of the remembered folder, or null (Req 7.6). */
  rememberedName: string | null;
  clock: Clock;
  nextId: () => string;
  /** Resolves true when the demo session opened. */
  openDemo(): Promise<boolean>;
  /** Call from a click, key or drop handler only. */
  openFolder(gesture: true): Promise<void>;
  /** Call from a click, key or drop handler only. */
  reconnect(gesture: true): Promise<void>;
  forgetFolder(): Promise<void>;
  /** Preferences live in the Handle_Store only (Req 19.1). Null when unavailable. */
  getPreference(key: string): Promise<string | null>;
  /** Resolves false when the browser keeps no preferences (no IndexedDB). */
  setPreference(key: string, value: string): Promise<boolean>;
  save(next: Vault): Promise<SessionResult<void>>;
  reload(): Promise<SessionResult<void>>;
  resolveConflict(choice: 'reload' | 'keep-copy'): Promise<SessionResult<void>>;
  /** Saves again the vault of the last failed save (or the session's in-memory vault). */
  retrySave(): Promise<SessionResult<void>>;
  /** Hides the current error banner. Edits stay in memory. */
  dismissError(): void;
  /** True after a save in a mode that delivers by download (Req 8.5). */
  downloadedNotice: boolean;
  createFolders(paths: RelPath[]): Promise<SessionResult<void>>;
  addDocuments(
    files: readonly FileLike[],
    opts: AddOptions,
  ): Promise<SessionResult<{ documentIds: string[] }>>;
}

/** Everything the provider reads from the browser. Tests inject a fake. */
export interface SessionEnv {
  capabilityEnv: CapabilityEnv;
  showDirectoryPicker?: (o: { id: string; mode: 'readwrite' }) => Promise<DirHandleLike>;
  indexedDB?: IDBFactoryLike;
  fetch?: FetchLike;
  baseUrl?: string;
  document?: Document;
  storage?: { persist?: () => Promise<boolean> };
  clock: Clock;
  randomId: () => string;
}

export function browserEnv(): SessionEnv {
  const w = globalThis as unknown as Window & typeof globalThis;
  const picker = (w as { showDirectoryPicker?: (o: unknown) => Promise<unknown> }).showDirectoryPicker;
  const bound = typeof picker === 'function' ? picker.bind(w) : undefined;
  const env: SessionEnv = {
    capabilityEnv: {
      showDirectoryPicker: bound,
      isSecureContext: w.isSecureContext,
      document: w.document,
      self: w,
      top: w.top,
      storage: w.navigator?.storage,
    },
    clock: createClock(),
    randomId: () => w.crypto.randomUUID(),
  };
  if (bound) env.showDirectoryPicker = bound as unknown as NonNullable<SessionEnv['showDirectoryPicker']>;
  if (w.indexedDB) env.indexedDB = w.indexedDB as unknown as IDBFactoryLike;
  if (typeof w.fetch === 'function') env.fetch = ((u: string) => w.fetch(u)) as FetchLike;
  if (w.location) env.baseUrl = w.location.href;
  if (w.document) env.document = w.document;
  if (w.navigator?.storage) env.storage = w.navigator.storage;
  return env;
}

const Ctx = createContext<SessionProviderValue | null>(null);

export function useSession(): SessionProviderValue {
  const v = useContext(Ctx);
  if (v === null) throw new Error('SESSION_PROVIDER_MISSING');
  return v;
}

const isPermissionCode = (c: string): c is 'PERMISSION_DENIED' | 'PERMISSION_PROMPT_NEEDED' =>
  c === 'PERMISSION_DENIED' || c === 'PERMISSION_PROMPT_NEEDED';

function downloadText(doc: Document, name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  try {
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Opens a `webkitdirectory` input. Must be called inside a user-gesture handler. */
function pickDirectoryInput(
  doc: Document,
  deps: AdapterDeps & { download: (n: string, t: string) => void },
): Promise<Result<VaultAdapter, StorageError>> {
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.setAttribute('webkitdirectory', '');
    input.multiple = true;
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      if (files.length === 0) {
        resolve(err('ABORTED'));
        return;
      }
      resolve(FileInputAdapter.fromFileList(files as never, deps));
    });
    input.addEventListener('cancel', () => resolve(err('ABORTED')));
    input.click();
  });
}

export interface SessionProviderProps {
  config: AppConfig;
  children: ReactNode;
  env?: SessionEnv;
}

export function SessionProvider({ config, children, env: envProp }: SessionProviderProps): ReactNode {
  const env = useMemo(() => envProp ?? browserEnv(), [envProp]);
  const capabilityReport = useMemo(() => detectCapabilities(env.capabilityEnv), [env]);
  const mode = useMemo(() => chooseMode(capabilityReport), [capabilityReport]);
  const { clock } = env;

  const [permissionState, setPermissionState] = useState<PermissionState>('idle');
  const [session, setSession] = useState<VaultSession | null>(null);
  const [revision, setRevision] = useState(0);
  const [lastError, setLastError] = useState<SessionLastError | null>(null);
  const [rememberedName, setRememberedName] = useState<string | null>(null);

  const sessionRef = useRef<VaultSession | null>(null);
  const controllerRef = useRef<PermissionController | null>(null);
  const unsubRef = useRef<(() => void) | null>(null);
  const handleRef = useRef<DirHandleLike | null>(null);
  const pickedHandleRef = useRef<DirHandleLike | null>(null);
  const pickErrorRef = useRef<StorageError | null>(null);
  const generation = useRef(0);
  const attemptRef = useRef<Vault | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const store = useMemo<HandleStore | null>(
    () => (env.indexedDB ? createHandleStore({ indexedDB: env.indexedDB, now: clock.now }) : null),
    [env, clock],
  );

  const adapterDeps = useMemo<AdapterDeps>(
    () => ({ dataDir: config.dataDir, sha256: subtleSha256, now: clock.now }),
    [config.dataDir, clock],
  );

  const ctx = useMemo(
    () => ({ today: clock.today(), now: clock.now, nextId: env.randomId }),
    [clock, env],
  );

  const attach = useCallback((c: PermissionController): void => {
    unsubRef.current?.();
    controllerRef.current = c;
    unsubRef.current = c.subscribe(setPermissionState);
    setPermissionState(c.state);
  }, []);

  const makeController = useCallback(
    (initial: PermissionState): PermissionController =>
      createPermissionController(initial, {
        pickFolder: async (gesture) => {
          pickErrorRef.current = null;
          if (!gesture) return err('PERMISSION_PROMPT_NEEDED');
          let r: Result<VaultAdapter, StorageError>;
          if (mode.mode === 'read-write') {
            const showPicker = env.showDirectoryPicker;
            r = await FsAccessAdapter.pick(config.id, {
              ...adapterDeps,
              ...(showPicker
                ? {
                    showDirectoryPicker: async (o: { id: string; mode: 'readwrite' }) => {
                      const h = await showPicker(o);
                      pickedHandleRef.current = h;
                      return h;
                    },
                  }
                : {}),
            });
          } else if (mode.mode === 'read-only' && env.document) {
            const doc = env.document;
            r = await pickDirectoryInput(doc, { ...adapterDeps, download: (n, t) => downloadText(doc, n, t) });
          } else {
            r = err('UNSUPPORTED');
          }
          if (!r.ok) pickErrorRef.current = r.error;
          return r;
        },
        queryPermission: async (): Promise<PermissionAnswer> =>
          handleRef.current ? handleRef.current.queryPermission({ mode: 'readwrite' }) : 'prompt',
        requestPermission: async (gesture): Promise<PermissionAnswer> =>
          gesture && handleRef.current ? handleRef.current.requestPermission({ mode: 'readwrite' }) : 'prompt',
        clearStore: async () => {
          if (store) await store.forget(config.id);
        },
      }),
    [mode.mode, env, config.id, adapterDeps, store],
  );

  /** Opens a session on `adapter` and replaces the current one on success. */
  const openOn = useCallback(
    async (adapter: VaultAdapter): Promise<boolean> => {
      const gen = ++generation.current;
      const res = await openSession(adapter, config, ctx);
      if (gen !== generation.current) {
        if (res.ok) res.value.close();
        return false;
      }
      if (!res.ok) {
        setLastError(res.error);
        return false;
      }
      sessionRef.current?.close();
      sessionRef.current = res.value;
      setSession(res.value);
      setLastError(null);
      setRevision((n) => n + 1);
      return true;
    },
    [config, ctx],
  );

  /** After a real folder opened: remember it and ask for persistent storage once (Req 6.4, 6.11). */
  const remember = useCallback(
    async (adapter: VaultAdapter): Promise<void> => {
      const handle = pickedHandleRef.current;
      if (handle && store && mode.mode === 'read-write') {
        const saved = await store.saveHandle(config.id, { handle, displayName: adapter.displayName });
        if (!saved.ok) setLastError(saved.error);
        handleRef.current = handle;
        if (saved.ok) setRememberedName(adapter.displayName);
      }
      if (capabilityReport.persistentStorage && env.storage) await persistOnce({ storage: env.storage });
    },
    [store, mode.mode, config.id, capabilityReport.persistentStorage, env],
  );

  // Load: query the remembered handle's permission. Never request it (Req 6.3).
  useEffect(() => {
    const c = makeController('idle');
    attach(c);
    let cancelled = false;
    if (!capabilityReport.fsAccess || !store) return () => undefined;
    void (async () => {
      const loaded = await store.loadHandle(config.id);
      if (cancelled) return;
      if (!loaded.ok) {
        setLastError(loaded.error);
        return;
      }
      if (loaded.value === null) return;
      handleRef.current = loaded.value.handle as DirHandleLike;
      setRememberedName(loaded.value.displayName);
      await c.handleFound();
      if (cancelled || controllerRef.current !== c) return;
      if (c.state === 'open') {
        await openOn(FsAccessAdapter.fromHandle(handleRef.current, adapterDeps));
      }
    })();
    return () => {
      cancelled = true;
    };
    // Runs once per provider mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      generation.current++;
      unsubRef.current?.();
      sessionRef.current?.close();
    },
    [],
  );

  const openDemo = useCallback(async (): Promise<boolean> => {
    if (!env.fetch) {
      setLastError('UNSUPPORTED');
      return false;
    }
    const demo = await MemoryAdapter.fromManifest(config.demoVault, env.fetch, {
      ...adapterDeps,
      ...(env.baseUrl === undefined ? {} : { baseUrl: env.baseUrl }),
    });
    if (!demo.ok) {
      setLastError(demo.error);
      return false;
    }
    return openOn(demo.value);
  }, [env, config.demoVault, adapterDeps, openOn]);

  const openFolder = useCallback(
    async (): Promise<void> => {
      const prev = controllerRef.current;
      const fresh = prev !== null && prev.state === 'idle' ? prev : makeController('idle');
      if (fresh !== prev) attach(fresh);
      pickedHandleRef.current = null;
      await fresh.pick();
      const adapter = fresh.adapter;
      if (fresh.state !== 'open' || adapter === null) {
        // Back to the state before the click. ABORTED shows nothing (Req 6.13).
        if (prev !== null && fresh !== prev) attach(prev);
        const e = pickErrorRef.current;
        if (e !== null && e !== 'ABORTED') setLastError(e);
        return;
      }
      if (await openOn(adapter)) await remember(adapter);
    },
    [makeController, attach, openOn, remember],
  );

  const reconnect = useCallback(
    async (): Promise<void> => {
      const c = controllerRef.current;
      if (c === null) return;
      await c.reconnect();
      // A live session keeps its in-memory edits: only the permission came back (Req 8.16).
      if (c.state === 'open' && handleRef.current && sessionRef.current === null) {
        await openOn(FsAccessAdapter.fromHandle(handleRef.current, adapterDeps));
      }
    },
    [openOn, adapterDeps],
  );

  const forgetFolder = useCallback(async (): Promise<void> => {
    generation.current++;
    sessionRef.current?.close();
    sessionRef.current = null;
    handleRef.current = null;
    pickedHandleRef.current = null;
    setSession(null);
    setLastError(null);
    setRememberedName(null);
    const old = controllerRef.current;
    if (old) await old.forget();
    if (store) {
      const r = await store.forget(config.id);
      if (!r.ok) setLastError(r.error);
    }
    // A fresh controller, so the user can pick again (a forgotten reducer state accepts nothing).
    attach(makeController('idle'));
    setRevision((n) => n + 1);
  }, [store, config.id, attach, makeController]);

  const getPreference = useCallback(
    async (key: string): Promise<string | null> => {
      if (!store) return null;
      const r = await store.getPreference(config.id, key);
      return r.ok && typeof r.value === 'string' ? r.value : null;
    },
    [store, config.id],
  );
  const setPreference = useCallback(
    async (key: string, value: string): Promise<boolean> => {
      if (!store) return false;
      const r = await store.setPreference(config.id, key, value);
      return r.ok;
    },
    [store, config.id],
  );

  /** Records the outcome and forwards PERMISSION_* to the reducer. The session is kept (Req 6.8). */
  const settle = useCallback(async <T,>(p: Promise<SessionResult<T>>): Promise<SessionResult<T>> => {
    const res = await p;
    if (res.ok) {
      setLastError(null);
    } else {
      setLastError(res.error);
      const code = errorCode(res.error);
      if (isPermissionCode(code)) controllerRef.current?.reportFailure(code);
      if (code === 'SESSION_CLOSED') {
        // The session is gone: drop it so the shell returns to welcome (Req 8.17).
        sessionRef.current = null;
        setSession(null);
      }
    }
    setRevision((n) => n + 1);
    return res;
  }, []);

  const noSession = <T,>(): SessionResult<T> => err('NOT_FOUND');

  const noteSaved = useCallback((res: SessionResult<unknown>): void => {
    setDownloadedNotice(res.ok && sessionRef.current?.capabilities.write === 'download');
  }, []);
  const save = useCallback(
    async (next: Vault): Promise<SessionResult<void>> => {
      if (!sessionRef.current) return noSession<void>();
      attemptRef.current = next;
      const res = await settle(sessionRef.current.save(next));
      if (res.ok) attemptRef.current = null;
      noteSaved(res);
      return res;
    },
    [settle, noteSaved],
  );
  const retrySave = useCallback(async (): Promise<SessionResult<void>> => {
    const s = sessionRef.current;
    if (!s) return noSession<void>();
    return save(s.pendingVault ?? attemptRef.current ?? s.vault);
  }, [save]);
  const dismissError = useCallback((): void => setLastError(null), []);
  const reload = useCallback(
    () => (sessionRef.current ? settle(sessionRef.current.reload()) : Promise.resolve(noSession<void>())),
    [settle],
  );
  const resolveConflict = useCallback(
    (choice: 'reload' | 'keep-copy') =>
      sessionRef.current ? settle(sessionRef.current.resolveConflict(choice)) : Promise.resolve(noSession<void>()),
    [settle],
  );
  const createFolders = useCallback(
    (paths: RelPath[]) =>
      sessionRef.current ? settle(sessionRef.current.createFolders(paths)) : Promise.resolve(noSession<void>()),
    [settle],
  );
  const addDocuments = useCallback(
    async (files: readonly FileLike[], opts: AddOptions) => {
      if (!sessionRef.current) return noSession<{ documentIds: string[] }>();
      const res = await settle(sessionRef.current.addDocuments(files, opts));
      noteSaved(res);
      return res;
    },
    [settle, noteSaved],
  );

  const value = useMemo<SessionProviderValue>(
    () => ({
      capabilityReport,
      mode,
      permissionState,
      session,
      revision,
      lastError,
      rememberedName,
      clock,
      nextId: env.randomId,
      openDemo,
      openFolder,
      reconnect,
      forgetFolder,
      getPreference,
      setPreference,
      save,
      reload,
      resolveConflict,
      retrySave,
      dismissError,
      downloadedNotice,
      createFolders,
      addDocuments,
    }),
    [
      capabilityReport, mode, permissionState, session, revision, lastError, rememberedName, clock, env,
      openDemo, openFolder, reconnect, forgetFolder, getPreference, setPreference, save, reload, resolveConflict, retrySave, dismissError,
      downloadedNotice, createFolders, addDocuments,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

