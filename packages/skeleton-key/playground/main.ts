/// <reference types="vite/client" />
// Dev-only storage playground (Req 17). Exercises adapters, the permission controller and a session
// in a real browser. It shows result codes and counts only: no names, paths or vault values, and no console output.
import { fixtureConfig as testConfig } from '../test/fixtures/config';
import type { IsoDate } from '../src/core';
import {
  FileInputAdapter,
  FsAccessAdapter,
  MemoryAdapter,
  errorCode,
  openSession,
  subtleSha256,
} from '../src/storage';
import type { AdapterDeps, DirHandleLike, SessionError, VaultAdapter, VaultSession } from '../src/storage';
import {
  chooseMode,
  createHandleStore,
  createPermissionController,
  detectCapabilities,
} from '../src/platform';
import type { PermissionAnswer } from '../src/platform';

interface PermissionHandle {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionAnswer>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionAnswer>;
}

const appId = testConfig.id;
const deps: AdapterDeps = { dataDir: testConfig.dataDir, sha256: subtleSha256, now: () => Date.now() };
const handleStore = createHandleStore({ indexedDB: window.indexedDB as never, now: () => Date.now() });

let counter = 0;
const nextId = (): string => `p${++counter}`;
const today = (): IsoDate => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as IsoDate;
};

let rememberedHandle: unknown = null;
let adapter: VaultAdapter | null = null;
let memory: MemoryAdapter | null = null;
let session: VaultSession | null = null;
let lastResult = '-';
const counts = { ok: 0, failed: 0 };

const controller = createPermissionController('idle', {
  pickFolder: async (gesture) => {
    if (!gesture) return { ok: false, error: 'PERMISSION_PROMPT_NEEDED' };
    return FsAccessAdapter.pick(appId, {
      ...deps,
      showDirectoryPicker: async (o) => {
        const h = await (window as unknown as {
          showDirectoryPicker: (o: unknown) => Promise<unknown>;
        }).showDirectoryPicker(o);
        rememberedHandle = h;
        return h as DirHandleLike;
      },
    });
  },
  queryPermission: async () =>
    rememberedHandle ? (rememberedHandle as PermissionHandle).queryPermission({ mode: 'readwrite' }) : 'prompt',
  requestPermission: async (gesture) =>
    gesture && rememberedHandle
      ? (rememberedHandle as PermissionHandle).requestPermission({ mode: 'readwrite' })
      : 'prompt',
  clearStore: async () => {
    await handleStore.forget(appId);
  },
});

const capabilityReport = detectCapabilities(window as never);
const mode = chooseMode(capabilityReport);

const statusEl = document.getElementById('status') as HTMLElement;
const actionsEl = document.getElementById('actions') as HTMLElement;

function record(code: string): void {
  lastResult = code;
  if (code === 'OK') counts.ok++;
  else counts.failed++;
  render();
}
const recordError = (e: SessionError): void => record(errorCode(e));

function render(): void {
  const caps = adapter?.capabilities;
  const lines = [
    `capability report: ${JSON.stringify(capabilityReport)}`,
    `mode: ${mode.mode} (${mode.reason})`,
    `permission state: ${controller.state}`,
    `adapter capabilities: ${caps ? JSON.stringify(caps) : 'none'}`,
    `session: ${session ? 'open' : 'none'}`,
    session
      ? `counts: documents=${session.vault.documents.length} members=${session.vault.members.length} added=${session.report.added.length} newlyMissing=${session.report.newlyMissing.length} unsaved=${session.hasUnsavedChanges}`
      : 'counts: -',
    `last result: ${lastResult}`,
    `results: ok=${counts.ok} failed=${counts.failed}`,
  ];
  statusEl.textContent = lines.join('\n');
  for (const [id, enabled] of Object.entries(enabledFor())) {
    const b = document.getElementById(id) as HTMLButtonElement | null;
    if (b) b.disabled = !enabled;
  }
}

function enabledFor(): Record<string, boolean> {
  return {
    pick: capabilityReport.fsAccess,
    'open-ro': capabilityReport.directoryInput,
    demo: true,
    reconnect: controller.state === 'needs-permission',
    save: session !== null,
    'external-edit': memory !== null && session !== null,
    'add-file': session?.capabilities.addFiles === true,
    forget: true,
  };
}

async function start(next: VaultAdapter): Promise<void> {
  session?.close();
  adapter = next;
  const opened = await openSession(next, testConfig, { today: today(), now: () => Date.now(), nextId });
  if (opened.ok) {
    session = opened.value;
    record('OK');
  } else {
    session = null;
    recordError(opened.error);
  }
}

const input = document.createElement('input');
input.type = 'file';
(input as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
input.hidden = true;
input.addEventListener('change', () => {
  const made = FileInputAdapter.fromFileList(Array.from(input.files ?? []) as never, {
    ...deps,
    download: () => {
      record('OK');
    },
  });
  memory = null;
  if (made.ok) void start(made.value);
  else record(made.error);
  input.value = '';
});
document.body.append(input);

const handlers: Record<string, () => Promise<void> | void> = {
  // Each of these runs inside the button's click handler, which is the user gesture.
  pick: async () => {
    memory = null;
    await controller.pick();
    if (controller.state === 'open' && controller.adapter) {
      if (rememberedHandle) {
        await handleStore.saveHandle(appId, { handle: rememberedHandle, displayName: controller.adapter.displayName });
      }
      await start(controller.adapter);
    } else record(`STATE_${controller.state}`);
  },
  'open-ro': () => {
    input.click();
  },
  demo: async () => {
    memory = MemoryAdapter.fromFiles({ '01 Identity/sample.txt': { bytes: 'x' } }, { ...deps, displayName: 'Demo' });
    await start(memory);
  },
  reconnect: async () => {
    await controller.reconnect();
    if (controller.state === 'open' && rememberedHandle) {
      memory = null;
      await start(FsAccessAdapter.fromHandle(rememberedHandle as DirHandleLike, deps));
    } else record(`STATE_${controller.state}`);
  },
  save: async () => {
    if (!session) return;
    const v = session.vault;
    const next = { ...v, settings: { ...v.settings, discreetCalendarTitles: !(v.settings.discreetCalendarTitles ?? true) } };
    const r = await session.save(next);
    if (r.ok) record('OK');
    else {
      recordError(r.error);
      if (typeof r.error === 'string') controller.reportFailure(r.error as never);
    }
  },
  'external-edit': () => {
    memory?.simulateExternalEdit(`{"external":${++counter}}`);
    record('OK');
  },
  'add-file': async () => {
    const category = testConfig.categories[0]?.id;
    if (!session || category === undefined) return;
    const file = new File([`test ${++counter}`], `test-${counter}.txt`, { type: 'text/plain' });
    const r = await session.addDocuments([file], { memberIds: [], category, title: 'Test', mode: 'one-document' });
    if (r.ok) record('OK');
    else recordError(r.error);
  },
  forget: async () => {
    session?.close();
    session = null;
    adapter = null;
    memory = null;
    rememberedHandle = null;
    await controller.forget();
    record('OK');
  },
};

if (import.meta.env.DEV) {
  const labels: Record<string, string> = {
    pick: 'Pick folder (read-write)',
    'open-ro': 'Open folder (read-only)',
    demo: 'Memory demo',
    reconnect: 'Reconnect',
    save: 'Save',
    'external-edit': 'Simulate external edit (memory only)',
    'add-file': 'Add test file',
    forget: 'Forget folder',
  };
  for (const [id, label] of Object.entries(labels)) {
    const b = document.createElement('button');
    b.id = id;
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', () => {
      void Promise.resolve(handlers[id]?.()).then(render);
    });
    actionsEl.append(b);
  }
  controller.subscribe(render);
  render();
  // On load only query a remembered handle's permission. Never request it or open the picker here.
  void handleStore.loadHandle(appId).then(async (r) => {
    if (r.ok && r.value) {
      rememberedHandle = r.value.handle;
      await controller.handleFound();
      if (controller.state === 'open') await start(FsAccessAdapter.fromHandle(rememberedHandle as DirHandleLike, deps));
    }
    render();
  });
}
