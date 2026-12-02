// Settings > news country (Req 14.1 to 14.4, 15.1 to 15.3, 11.8). Only mounted when `config.news` is not null.
// The Preferences_Store value is kept even when the vault save fails; the storage code is then shown.
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../../core';
import { errorMessageKey } from '../../app/error-message';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { FlagIcon, FlagProvider } from '../../primitives/flag-icon-view';
import { countryDisplayName } from '../news/country-name';
import { CountryPicker } from '../news/country-picker';
import { useNewsCountry } from '../news/use-news-country';
import type { NewsCommit } from '../news/use-news-country';

export function NewsSection({ config }: { config: AppConfig }): ReactNode {
  if (config.news === null) return null;
  return <NewsSectionInner config={config} />;
}

function NewsSectionInner({ config }: { config: AppConfig }): ReactNode {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const { country, suggestionsDisabled, choose, setSuggestionsDisabled } = useNewsCountry(config, { suggest: false });
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null);
  const changeRef = useRef<HTMLButtonElement>(null);

  const report = (r: NewsCommit): void => {
    if (!r.ok) {
      setMessage({ kind: 'error', text: t('ui.settings.news.invalid') });
      return;
    }
    if (r.saveError !== undefined) {
      setMessage({ kind: 'error', text: t(errorMessageKey(r.saveError)) });
      return;
    }
    const text = t('ui.settings.news.saved');
    setMessage({ kind: 'saved', text });
    announce(text);
  };

  if (country === null) return null;
  const known = [config.news?.defaultCountry ?? country, country];
  return (
    <FlagProvider codes={known}>
      <p className="sk-news-current">
        <FlagIcon code={country} />
        <span>{t('ui.settings.news.current', { country: countryDisplayName(country, locale) })}</span>
      </p>
      <div>
        <button type="button" ref={changeRef} className="sk-button" onClick={() => setOpen(true)}>
          {t('ui.settings.news.change')}
        </button>
      </div>
      <CountryPicker
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) queueMicrotask(() => changeRef.current?.focus());
        }}
        current={country}
        countries={known}
        onChoose={(code) => void choose(code).then(report)}
      />
      <label className="sk-set-choice">
        <input
          type="checkbox"
          role="switch"
          checked={suggestionsDisabled}
          onChange={(e) => void setSuggestionsDisabled(e.target.checked).then(report)}
        />
        <span>{t('ui.settings.news.noSuggest')}</span>
      </label>
      <p className="sk-muted">{t('ui.settings.news.noSuggest.help')}</p>
      {message !== null ? (
        <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? 'sk-notice sk-notice-error' : 'sk-muted'}>
          {message.text}
        </p>
      ) : null}
    </FlagProvider>
  );
}
