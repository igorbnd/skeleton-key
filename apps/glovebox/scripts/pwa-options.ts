import { makePwaOptions } from '../../../scripts/pwa-options';

// Thin wrapper: Glovebox's name and colours over the shared PWA options.
export { apiMatcher, demoVaultMatcher } from '../../../scripts/pwa-options';

export const THEME_COLOR = '#b3430b';
export const BACKGROUND_COLOR = '#eef1f4';

export const pwaOptions = makePwaOptions({
  name: 'Glovebox',
  shortName: 'Glovebox',
  themeColor: THEME_COLOR,
  backgroundColor: BACKGROUND_COLOR,
});
