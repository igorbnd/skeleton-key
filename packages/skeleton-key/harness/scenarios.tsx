// Dev-only: ways to reach each session state through the real app, with a FakeDirectoryHandle behind
// the folder picker. `?scenario=<name>` then "Open folder". Controls fire the storage events.
import { IDBFactory } from 'fake-indexeddb';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { serializeVault } from '../src/core';
import type { IsoDate } from '../src/core';
import type { IDBFactoryLike } from '../src/platform';
import { I18nProvider } from '../src/ui/app/i18n-provider';
import { LiveRegionProvider } from '../src/ui/app/live-region';
import { SessionProvider, browserEnv, useSession } from '../src/ui/app/session-provider';
import type { SessionEnv } from '../src/ui/app/session-provider';
import { Shell } from '../src/ui/app/shell';
import { FakeDirectoryHandle } from '../test/support/fake-directory-handle';
import { buildVault, harnessConfig } from './fixture';

export const SCENARIOS = ['ok', 'wrong-app', 'too-large', 'blocked', 'invalid'] as const;
export type Scenario = (typeof SCENARIOS)[number];

const today = (): IsoDate => {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as IsoDate;
};

function folderFor(s: Scenario): FakeDirectoryHandle {
  const h = new FakeDirectoryHandle({ name: 'Harness folder', permission: 'granted', requestResult: 'granted' });
  const vault = buildVault(today());
  h.seedFile('01 Identity/item-front.txt', 'front page\n');
  if (s === 'wrong-app') h.seedFile('_harness/vault.json', serializeVault({ ...vault, app: 'another-app' }));
  else if (s === 'invalid') h.seedFile('_harness/vault.json', 'not json {');
  else h.seedFile('_harness/vault.json', serializeVault(vault));
  if (s === 'too-large') for (let i = 0; i < 5001; i++) h.seedFile(`bulk/f${i}.txt`, 'x');
  return h;
}

export function scenarioEnv(s: Scenario): { env: SessionEnv; handle: FakeDirectoryHandle } {
  const base = browserEnv();
  const handle = folderFor(s);
  const env: SessionEnv = {
    ...base,
    capabilityEnv: { ...base.capabilityEnv, showDirectoryPicker: () => Promise.resolve({}), isSecureContext: true },
    showDirectoryPicker: () =>
      s === 'blocked'
        ? Promise.reject(Object.assign(new Error('blocked'), { name: 'SecurityError' }))
        : Promise.resolve(handle),
    indexedDB: new IDBFactory() as unknown as IDBFactoryLike,
  };
  return { env, handle };
}

function Controls({ handle }: { handle: FakeDirectoryHandle }): ReactNode {
  const { session, save } = useSession();
  const [n, setN] = useState(0);
  const edit = (): Promise<unknown> => {
    if (session === null) return Promise.resolve();
    setN((x) => x + 1);
    return save({ ...session.vault, vault: { ...session.vault.vault, name: `Edit ${n + 1}` } });
  };
  return (
    <div className="harness-controls" role="group" aria-label="Harness controls">
      <button type="button" onClick={() => void edit()}>Save edit</button>
      <button type="button" onClick={() => handle.seedFile('_harness/vault.json', serializeVault({ ...buildVault(today()), settings: { discreetCalendarTitles: false, locale: 'en' } }))}>
        External edit
      </button>
      <button type="button" onClick={() => handle.failNext('write', 'QuotaExceededError')}>Fail next write</button>
      <button type="button" onClick={() => handle.failNext('close', 'UnknownError')}>Fail next close</button>
      <button type="button" onClick={() => handle.setPermission('prompt')}>Revoke permission</button>
      <button type="button" onClick={() => session?.close()}>Close session</button>
    </div>
  );
}

export function ScenarioApp({ scenario }: { scenario: Scenario }): ReactNode {
  const [{ env, handle }] = useState(() => scenarioEnv(scenario));
  return (
    <I18nProvider config={harnessConfig}>
      <LiveRegionProvider>
        <SessionProvider config={harnessConfig} env={env}>
          <Shell config={harnessConfig} />
          <Controls handle={handle} />
        </SessionProvider>
      </LiveRegionProvider>
    </I18nProvider>
  );
}
