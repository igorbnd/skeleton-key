// Settings: vault data export, import and "Forget this folder" (Req 19.8, 19.9, 19.11 to 19.14).
// Pure logic is in `forms/vault-io.ts`. Nothing here logs or shows a value from the file.
import { Download, FolderX, Upload } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { useSession } from '../../app/session-provider';
import { Modal } from '../../primitives/modal';
import { exportVaultText, importVaultText } from '../../forms/vault-io';
import type { ImportedVault } from '../../forms/vault-io';

function downloadBlob(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function VaultData({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const announce = useAnnounce();
  const { session, revision, save } = useSession();
  void revision;
  const vault = session?.vault ?? null;
  const fileId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<ImportedVault | null>(null);
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string; cause?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (vault === null) return null;

  const doExport = (): void => {
    downloadBlob(`${config.id}-vault.json`, exportVaultText(vault), 'application/json');
    setMessage({ kind: 'ok', text: t('ui.settings.export.done') });
    announce(t('ui.settings.export.done'));
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    let text: string;
    try {
      text = await file.text();
    } catch {
      setMessage({ kind: 'error', text: t('ui.settings.import.unreadable') });
      return;
    }
    const r = importVaultText(text, config);
    if (!r.ok) {
      setMessage(
        r.error.code === 'WRONG_APP'
          ? { kind: 'error', text: t('ui.settings.import.wrongApp') }
          : { kind: 'error', text: t('ui.settings.import.invalid'), cause: r.error.cause },
      );
      return;
    }
    setMessage(null);
    setPending(r.value);
  };

  const confirmImport = async (): Promise<void> => {
    if (pending === null) return;
    setBusy(true);
    const res = await save(pending.vault);
    setBusy(false);
    setPending(null);
    if (!res.ok) {
      setMessage({ kind: 'error', text: t(errorMessageKey(res.error)) });
      return;
    }
    setMessage({ kind: 'ok', text: t('ui.settings.import.done') });
    announce(t('ui.settings.import.done'));
  };

  return (
    <section className="sk-card sk-set-section" aria-labelledby="sk-set-data">
      <h2 id="sk-set-data" className="sk-subheading">
        {t('ui.settings.data.heading')}
      </h2>
      <p className="sk-muted">{t('ui.settings.data.help')}</p>
      <div className="sk-set-choices">
        <button type="button" className="sk-button" onClick={doExport}>
          <Download size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('ui.settings.export.download')}
        </button>
        <button type="button" className="sk-button" onClick={() => fileRef.current?.click()}>
          <Upload size={16} strokeWidth={1.75} aria-hidden="true" />
          {t('ui.settings.import.choose')}
        </button>
        <input
          ref={fileRef}
          id={fileId}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label={t('ui.settings.import.choose')}
          onChange={(e) => void onFile(e)}
        />
      </div>
      {message !== null ? (
        <div role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? 'sk-notice sk-notice-error' : 'sk-muted'}>
          <p>{message.text}</p>
          {message.cause !== undefined ? <p>{t('ui.session.invalidVault.cause', { code: message.cause })}</p> : null}
        </div>
      ) : null}

      <Modal
        open={pending !== null}
        onOpenChange={(o) => {
          if (!o && !busy) setPending(null);
        }}
        title={t('ui.settings.import.title')}
        description={t('ui.settings.import.body')}
        closeLabel={t('ui.action.close')}
      >
        {pending !== null ? (
          <ul className="sk-set-counts">
            <li>{t('ui.settings.import.members', { n: pending.summary.members })}</li>
            <li>{t('ui.settings.import.documents', { n: pending.summary.documents })}</li>
            <li>{t('ui.settings.import.dates', { n: pending.summary.dates })}</li>
          </ul>
        ) : null}
        <div className="sk-set-choices">
          <button type="button" className="sk-button sk-button-primary" disabled={busy} aria-busy={busy} onClick={() => void confirmImport()}>
            {t('ui.settings.import.confirm')}
          </button>
          <button type="button" className="sk-button" disabled={busy} onClick={() => setPending(null)}>
            {t('ui.action.cancel')}
          </button>
        </div>
      </Modal>
    </section>
  );
}

export function ForgetFolder(): ReactNode {
  const { t } = useI18n();
  const { forgetFolder, mode } = useSession();
  const [open, setOpen] = useState(false);
  // The demo has no remembered folder to forget.
  if (mode.mode === 'demo-only') return null;
  return (
    <section className="sk-card sk-set-section" aria-labelledby="sk-set-forget">
      <h2 id="sk-set-forget" className="sk-subheading">
        {t('ui.settings.forget.heading')}
      </h2>
      <p className="sk-muted">{t('ui.settings.forget.help')}</p>
      <button type="button" className="sk-button" onClick={() => setOpen(true)}>
        <FolderX size={16} strokeWidth={1.75} aria-hidden="true" />
        {t('ui.settings.forget.button')}
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t('ui.settings.forget.title')}
        description={t('ui.settings.forget.body')}
        closeLabel={t('ui.action.close')}
      >
        <div className="sk-set-choices">
          <button
            type="button"
            className="sk-button sk-button-primary"
            onClick={() => {
              setOpen(false);
              void forgetFolder();
            }}
          >
            {t('ui.settings.forget.confirm')}
          </button>
          <button type="button" className="sk-button" onClick={() => setOpen(false)}>
            {t('ui.action.cancel')}
          </button>
        </div>
      </Modal>
    </section>
  );
}
