// Settings screen (Req 19.1 to 19.7, 19.16, 2.15): language, colour scheme, lead times, discreet titles
// and the calendar export. Pure logic is in `forms/settings.ts`.
import { Download } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { AppConfig, IcsWarning, Vault } from '../../../core';
import type { MessageKey } from '../../../i18n';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { useSession } from '../../app/session-provider';
import { formatIsoDate } from '../../format/date';
import {
  applyColorScheme,
  buildCalendar,
  COLOR_SCHEME_PREF,
  COLOR_SCHEMES,
  exportableDates,
  isDiscreet,
  leadDaysFor,
  LOCALE_PREF,
  parseColorScheme,
  parseLeadDays,
  withDiscreet,
  withLeadDays,
  withLocale,
} from '../../forms/settings';
import type { ColorScheme, ExportScope } from '../../forms/settings';
import type { UiErrorCode } from '../../errors';
import { NewsSection } from './news-section';
import { ForgetFolder, VaultData } from './vault-data';
import './settings.css';

/** Downloads text as a file through a Blob URL that is revoked at once (Req 19.5). */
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

function languageName(code: string): string {
  try {
    return new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}

interface LeadRowProps {
  kindId: string;
  label: string;
  vault: Vault;
  config: AppConfig;
  onSave: (kindId: string, days: number) => Promise<void>;
}

function LeadRow({ kindId, label, vault, config, onSave }: LeadRowProps): ReactNode {
  const { t } = useI18n();
  const id = useId();
  const stored = String(leadDaysFor(vault, config, kindId));
  const [text, setText] = useState(stored);
  const [error, setError] = useState<UiErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  // A reload or an import changes the stored value: show it.
  useEffect(() => setText(stored), [stored]);

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const r = parseLeadDays(text);
    if (!r.ok) {
      setError(r.code);
      return;
    }
    setError(null);
    setBusy(true);
    await onSave(kindId, r.value);
    setBusy(false);
  };

  return (
    <form className="sk-set-lead" onSubmit={(e) => void submit(e)} noValidate>
      <label htmlFor={id}>{t('ui.settings.leadDays.label', { kind: t(label as MessageKey) })}</label>
      <div className="sk-set-lead-controls">
        <input
          id={id}
          className="sk-input sk-set-number"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          aria-invalid={error !== null}
          {...(error !== null ? { 'aria-describedby': `${id}-err` } : {})}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
        />
        <button type="submit" className="sk-button" disabled={busy} aria-busy={busy}>
          {t('ui.action.save')}
        </button>
      </div>
      {error !== null ? (
        <p id={`${id}-err`} role="alert" className="sk-set-error">
          {t(errorMessageKey(error))}
        </p>
      ) : null}
    </form>
  );
}

export function Settings({ config }: { config: AppConfig }): ReactNode {
  const { t, tPlural, locale, availableLocales, setLocale } = useI18n();
  const announce = useAnnounce();
  const { session, revision, save, clock, getPreference, setPreference } = useSession();
  void revision;
  const vault = session?.vault ?? null;
  const [scheme, setScheme] = useState<ColorScheme>('system');
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [scope, setScope] = useState<ExportScope>('all');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [result, setResult] = useState<{ count: number; warnings: IcsWarning[] } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void getPreference(COLOR_SCHEME_PREF).then((v) => {
      if (live) setScheme(parseColorScheme(v));
    });
    return () => {
      live = false;
    };
  }, [getPreference]);

  const storedLocale = vault?.settings.locale;
  const localeUnsupported = storedLocale !== undefined && !availableLocales.includes(storedLocale);

  const commit = async (next: Vault): Promise<boolean> => {
    const res = await save(next);
    if (!res.ok) {
      setSaveError(t(errorMessageKey(res.error)));
      return false;
    }
    setSaveError(null);
    setNotice('ui.settings.saved');
    announce(t('ui.settings.saved'));
    return true;
  };

  const chooseLocale = async (code: string): Promise<void> => {
    setLocale(code);
    if (vault) await commit(withLocale(vault, code));
    else await setPreference(LOCALE_PREF, code);
  };

  const chooseScheme = async (next: ColorScheme): Promise<void> => {
    setScheme(next);
    applyColorScheme(document.documentElement, next);
    await setPreference(COLOR_SCHEME_PREF, next);
  };

  const exportable = vault ? exportableDates(vault) : [];
  const write = session?.capabilities.write ?? null;
  const persistKey: MessageKey =
    write === null
      ? 'ui.settings.persist.none'
      : (`ui.settings.persist.${write}` as MessageKey);

  const doExport = (): void => {
    if (!vault) return;
    const out = buildCalendar({
      vault,
      config,
      scope,
      selectedIds: selected,
      today: clock.today(),
      nowMs: clock.now(),
      genericTitle: t('ui.ics.genericTitle'),
    });
    downloadBlob(out.fileName, out.text, 'text/calendar');
    setResult({ count: out.count, warnings: out.warnings });
  };

  const titleOf = (id: string): string => exportable.find((e) => e.id === id)?.title ?? id;
  const canExport = scope === 'all' ? exportable.length > 0 : selected.size > 0;

  return (
    <div className="sk-set">
      <p role="status" className="sk-muted sk-set-notice">
        {notice === null ? '' : t(notice)}
      </p>
      {saveError !== null ? (
        <p role="alert" className="sk-notice sk-notice-error">
          {saveError}
        </p>
      ) : null}

      <section className="sk-card sk-set-section" aria-labelledby="sk-set-lang">
        <h2 id="sk-set-lang" className="sk-subheading">
          {t('ui.settings.language')}
        </h2>
        <select
          className="sk-input sk-set-select"
          aria-label={t('ui.settings.language')}
          value={availableLocales.includes(locale) ? locale : 'en'}
          onChange={(e) => void chooseLocale(e.target.value)}
        >
          {availableLocales.map((code) => (
            <option key={code} value={code} lang={code}>
              {languageName(code)}
            </option>
          ))}
        </select>
        <p className="sk-muted">{t('ui.settings.language.help')}</p>
        {localeUnsupported ? (
          <p role="alert" className="sk-notice sk-notice-error">
            {t(errorMessageKey('LOCALE_UNSUPPORTED'))}
          </p>
        ) : null}
      </section>

      <section className="sk-card sk-set-section" aria-labelledby="sk-set-scheme">
        <h2 id="sk-set-scheme" className="sk-subheading">
          {t('ui.settings.scheme.heading')}
        </h2>
        <div role="radiogroup" aria-labelledby="sk-set-scheme" className="sk-set-choices">
          {COLOR_SCHEMES.map((s) => (
            <label key={s} className="sk-set-choice">
              <input
                type="radio"
                name="sk-scheme"
                checked={scheme === s}
                onChange={() => void chooseScheme(s)}
              />
              <span>{t(`ui.settings.scheme.${s}` as MessageKey)}</span>
            </label>
          ))}
        </div>
      </section>

      {vault === null ? (
        <p className="sk-notice">{t('ui.settings.needsSession')}</p>
      ) : (
        <>
          <section className="sk-card sk-set-section" aria-labelledby="sk-set-rem">
            <h2 id="sk-set-rem" className="sk-subheading">
              {t('ui.settings.reminders.heading')}
            </h2>
            <p className="sk-muted">{t('ui.settings.leadDays.help')}</p>
            <div className="sk-set-leads">
              {config.dateKinds.map((k) => (
                <LeadRow
                  key={k.id}
                  kindId={k.id}
                  label={k.label}
                  vault={vault}
                  config={config}
                  onSave={async (kindId, days) => {
                    await commit(withLeadDays(vault, kindId, days));
                  }}
                />
              ))}
            </div>
            <label className="sk-set-choice">
              <input
                type="checkbox"
                checked={isDiscreet(vault)}
                onChange={(e) => void commit(withDiscreet(vault, e.target.checked))}
              />
              <span>{t('ui.settings.discreet')}</span>
            </label>
            <p className="sk-muted">{t('ui.settings.discreet.help')}</p>
          </section>

          <section className="sk-card sk-set-section" aria-labelledby="sk-set-cal">
            <h2 id="sk-set-cal" className="sk-subheading">
              {t('ui.settings.calendar.heading')}
            </h2>
            {exportable.length === 0 ? (
              <p className="sk-muted">{t('ui.settings.calendar.none')}</p>
            ) : (
              <>
                <fieldset className="sk-set-fieldset">
                  <legend>{t('ui.settings.calendar.scope')}</legend>
                  {(['all', 'selected'] as const).map((s) => (
                    <label key={s} className="sk-set-choice">
                      <input type="radio" name="sk-scope" checked={scope === s} onChange={() => setScope(s)} />
                      <span>{t(`ui.settings.calendar.scope.${s}` as MessageKey)}</span>
                    </label>
                  ))}
                </fieldset>
                {scope === 'selected' ? (
                  <ul className="sk-set-dates" aria-label={t('ui.settings.calendar.scope.selected')}>
                    {exportable.map((e) => (
                      <li key={e.id}>
                        <label className="sk-set-choice">
                          <input
                            type="checkbox"
                            checked={selected.has(e.id)}
                            onChange={(ev) => {
                              const next = new Set(selected);
                              if (ev.target.checked) next.add(e.id);
                              else next.delete(e.id);
                              setSelected(next);
                            }}
                          />
                          <span>
                            {e.title} <span className="sk-muted">{formatIsoDate(e.date, locale)}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div>
                  <button type="button" className="sk-button sk-button-primary" disabled={!canExport} onClick={doExport}>
                    <Download size={16} strokeWidth={1.75} aria-hidden="true" />
                    {t('ui.settings.calendar.download')}
                  </button>
                </div>
              </>
            )}
            {result !== null ? (
              <div role="status" className="sk-set-result">
                <p>{tPlural('ui.settings.calendar.done', result.count, { n: result.count })}</p>
                {result.warnings.length > 0 ? (
                  <>
                    <p>{t('ui.settings.calendar.warnings')}</p>
                    <ul>
                      {result.warnings.map((w) => (
                        <li key={w.id}>
                          {titleOf(w.id)}: {t(`ui.settings.calendar.warning.${w.code}` as MessageKey)}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
          <VaultData config={config} />
        </>
      )}

      {config.news !== null ? (
        <section className="sk-card sk-set-section" aria-labelledby="sk-set-news" data-slot="news">
          <h2 id="sk-set-news" className="sk-subheading">
            {t('ui.settings.news.heading')}
          </h2>
          <NewsSection config={config} />
        </section>
      ) : null}

      <section className="sk-card sk-set-section" aria-labelledby="sk-set-persist">
        <h2 id="sk-set-persist" className="sk-subheading">
          {t('ui.settings.persist.heading')}
        </h2>
        <p>{t(persistKey)}</p>
      </section>
      <ForgetFolder />
    </div>
  );
}
