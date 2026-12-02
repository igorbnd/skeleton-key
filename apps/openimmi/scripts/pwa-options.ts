import { makePwaOptions } from '../../../scripts/pwa-options';

// Thin wrapper: OpenImmi's name and colours over the shared PWA options.
export { apiMatcher, decoderMatcher, demoVaultMatcher } from '../../../scripts/pwa-options';

export const THEME_COLOR = '#1d5fa8';
export const BACKGROUND_COLOR = '#fbfaf7';

export const pwaOptions = makePwaOptions({
  name: 'OpenImmi',
  shortName: 'OpenImmi',
  themeColor: THEME_COLOR,
  backgroundColor: BACKGROUND_COLOR,
});
