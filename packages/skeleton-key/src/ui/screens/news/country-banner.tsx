// "Showing news for <name> · Change" (Req 13.1 to 13.7). A suggested country is only a proposal:
// nothing is stored until the user presses "Use this country" or picks one in the dialog.
// Exported for the news panel's `banner` slot.
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../app/i18n-provider';
import { useAnnounce } from '../../app/live-region';
import { countryDisplayName } from './country-name';
import { FlagIcon, FlagProvider } from '../../primitives/flag-icon-view';
import { CountryPicker } from './country-picker';
import './news.css';

export interface CountryBannerProps {
  country: string;
  source: 'explicit' | 'suggested' | 'default';
  /** Country codes the panel knows about (the kit has no list of its own). */
  countries: readonly string[];
  /** Stores the choice and refetches. Resolves when done. */
  onChoose(code: string): Promise<unknown> | void;
}

export function CountryBanner({ country, source, countries, onChoose }: CountryBannerProps): ReactNode {
  const { t, locale } = useI18n();
  const announce = useAnnounce();
  const [open, setOpen] = useState(false);
  const changeRef = useRef<HTMLButtonElement>(null);
  const name = countryDisplayName(country, locale);

  const choose = (code: string): void => {
    announce(t('ui.news.announce.country', { country: countryDisplayName(code, locale) }));
    void onChoose(code);
  };

  return (
    <FlagProvider codes={[...countries, country]}>
    <div className="sk-news-banner">
      <FlagIcon code={country} size={20} />
      <p className="sk-news-banner-text">
        {source === 'suggested'
          ? t('ui.news.banner.suggested', { country: name })
          : t('ui.news.banner.showing', { country: name })}
      </p>
      <div className="sk-news-banner-actions">
        {source === 'suggested' ? (
          <button type="button" className="sk-button sk-button-primary" onClick={() => choose(country)}>
            {t('ui.news.banner.use')}
          </button>
        ) : null}
        <button type="button" ref={changeRef} className="sk-button" onClick={() => setOpen(true)}>
          {t('ui.news.banner.change')}
        </button>
      </div>
      <CountryPicker
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) queueMicrotask(() => changeRef.current?.focus());
        }}
        current={country}
        countries={countries}
        onChoose={choose}
      />
    </div>
    </FlagProvider>
  );
}
