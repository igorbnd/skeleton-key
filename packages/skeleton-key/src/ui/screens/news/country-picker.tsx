// Country picker (Req 13.2, 13.4, 13.5): a Radix Dialog with a RadioGroup. The kit has no country list,
// so the options are supplied by the caller. Nothing is stored here; the caller's `onChoose` does that.
import * as RadioGroup from '@radix-ui/react-radio-group';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../app/i18n-provider';
import { FlagIcon } from '../../primitives/flag-icon-view';
import { Modal } from '../../primitives/modal';
import { countryDisplayName, pickerCountries } from './country-name';

export interface CountryPickerProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  current: string;
  /** Country codes the caller knows about. The current one is always added. */
  countries: readonly string[];
  /** Called with the chosen code. The caller validates and stores it. */
  onChoose(code: string): void;
}

export function CountryPicker({ open, onOpenChange, current, countries, onChoose }: CountryPickerProps): ReactNode {
  const { t, locale } = useI18n();
  const labelId = useId();
  const options = pickerCountries(countries, current);
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={t('ui.news.picker.title')}
      description={t('ui.news.picker.description')}
      closeLabel={t('ui.news.picker.close')}
    >
      <span id={labelId} className="sk-visually-hidden">
        {t('ui.news.picker.list')}
      </span>
      <RadioGroup.Root
        className="sk-news-picker-list"
        aria-labelledby={labelId}
        value={current}
        onValueChange={(code) => {
          if (code !== current) onChoose(code);
          onOpenChange(false);
        }}
      >
        {options.map((code) => {
          const id = `${labelId}-${code}`;
          return (
            <div key={code} className="sk-news-picker-option">
              <RadioGroup.Item id={id} value={code} className="sk-news-picker-radio">
                <RadioGroup.Indicator className="sk-news-picker-dot" />
              </RadioGroup.Item>
              <FlagIcon code={code} />
              <label htmlFor={id}>
                {countryDisplayName(code, locale)}
                {code === current ? ` (${t('ui.news.picker.current')})` : ''}
              </label>
            </div>
          );
        })}
      </RadioGroup.Root>
    </Modal>
  );
}
