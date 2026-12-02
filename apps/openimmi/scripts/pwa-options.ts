import { makePwaOptions } from '../../../scripts/pwa-options';

// Thin wrapper: OpenImmi's name and colours over the shared PWA options.
export { apiMatcher, decoderMatcher, demoVaultMatcher } from '../../../scripts/pwa-options';

export const THEME_COLOR = '#b3430b';
export const BACKGROUND_COLOR = '#eef1f4';

export const pwaOptions = makePwaOptions({
  name: 'OpenImmi',
  shortName: 'OpenImmi',
  themeColor: THEME_COLOR,
  backgroundColor: BACKGROUND_COLOR,
});
