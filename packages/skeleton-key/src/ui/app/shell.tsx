// App shell (Req 5): skip link, header with the app name, navigation, main region and footer.
import { BookOpen, CalendarDays, LayoutDashboard, Library as LibraryIcon, Newspaper, ShieldCheck, Settings, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import type { MessageKey } from '../../i18n';
import { applyColorScheme, COLOR_SCHEME_PREF, LOCALE_PREF, parseColorScheme } from '../forms/settings';
import { Dashboard } from '../screens/dashboard/dashboard';
import { Guide } from '../screens/guide/guide';
import { newsBackTarget } from '../screens/news/news-link-model';
import { NewsScreen } from '../screens/news/news-screen';
import { guideBackTarget } from '../screens/guide/model';
import { Library } from '../screens/library/library';
import { Settings as SettingsScreen } from '../screens/settings/settings';
import { Privacy } from '../screens/privacy/privacy';
import { Members } from '../screens/members/members';
import { Timeline } from '../screens/timeline/timeline';
import { Welcome } from '../screens/welcome/welcome';
import { DisclaimerFooter } from './disclaimer-footer';
import { openTimeError, REMEMBERED_CAPABILITIES } from './error-class';
import { useI18n } from './i18n-provider';
import { serializeHash } from './route';
import type { Route } from './route';
import { useSession } from './session-provider';
import { ConflictDialog, SessionBanners, SessionStateScreen, UnsavedIndicator } from './session-states';
import { toSessionViewState } from './session-view-state';
import { useHashRoute } from './use-hash-route';

type Screen = Route['screen'];

const NAV: readonly { screen: Exclude<Screen, 'welcome' | 'not-found'>; key: MessageKey; Icon: LucideIcon }[] = [
  { screen: 'dashboard', key: 'ui.nav.dashboard', Icon: LayoutDashboard },
  { screen: 'library', key: 'ui.nav.library', Icon: LibraryIcon },
  { screen: 'timeline', key: 'ui.nav.timeline', Icon: CalendarDays },
  { screen: 'members', key: 'ui.nav.members', Icon: Users },
  { screen: 'settings', key: 'ui.nav.settings', Icon: Settings },
  { screen: 'guide', key: 'ui.nav.guide', Icon: BookOpen },
  { screen: 'news', key: 'ui.nav.news', Icon: Newspaper },
  { screen: 'privacy', key: 'ui.nav.privacy', Icon: ShieldCheck },
];

/** Screens that need no open session (Req 5.5). */
const OPEN_ACCESS: ReadonlySet<Screen> = new Set<Screen>(['welcome', 'privacy', 'guide', 'news', 'settings', 'not-found']);

const HEADING_KEY: Record<Screen, MessageKey> = {
  welcome: 'ui.welcome.title',
  dashboard: 'ui.nav.dashboard',
  library: 'ui.nav.library',
  timeline: 'ui.nav.timeline',
  members: 'ui.nav.members',
  settings: 'ui.nav.settings',
  privacy: 'ui.nav.privacy',
  guide: 'ui.guide.title',
  news: 'ui.news.title',
  'not-found': 'ui.notFound.title',
};

export function Shell({ config }: { config: AppConfig }): ReactNode {
  const { t, setLocale, availableLocales } = useI18n();
  const { getPreference, session, permissionState, mode, lastError, rememberedName, capabilityReport } = useSession();
  const { route, navigate } = useHashRoute();
  // The demo leaves permissionState at idle, so an open session is what counts as open.
  const isOpen = session !== null;
  const newsOn = config.news !== null;
  // The news route exists only when the app configures news (news-page Req 2).
  const gated: Route = route.screen === 'news' && !newsOn ? { screen: 'not-found' } : route;
  const effective: Route = !isOpen && !OPEN_ACCESS.has(gated.screen) ? { screen: 'welcome' } : gated;
  const screen = effective.screen;

  // Blocking session state (Req 8.6 to 8.11, 8.16). Open-time errors count only while no session is open.
  const openError = session === null ? openTimeError(lastError) : null;
  const capabilities =
    session?.capabilities ?? (rememberedName !== null && capabilityReport.fsAccess ? REMEMBERED_CAPABILITIES : null);
  const view = toSessionViewState(permissionState, mode.mode, capabilities, openError);
  const blocking = view.screen !== 'open' && view.screen !== 'welcome';
  // With a session open the route stays mounted under the screen, so in-memory edits are kept.
  const replaceRoute = blocking && session === null && (screen === 'welcome' || !OPEN_ACCESS.has(screen));

  const headingRef = useRef<HTMLHeadingElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const shownScreen = useRef<Screen>(screen);
  useEffect(() => {
    // Only a real route change moves focus; mount (and StrictMode's second run) does not.
    if (shownScreen.current === screen) return;
    shownScreen.current = screen;
    headingRef.current?.focus();
  }, [screen]);

  // After a session opens from the welcome screen, go to the dashboard.
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    if (isOpen && !wasOpen.current && screen === 'welcome') navigate({ screen: 'dashboard' });
    // `SESSION_CLOSED` drops the session: return to welcome (Req 8.17).
    if (!isOpen && wasOpen.current && route.screen !== 'welcome') navigate({ screen: 'welcome' });
    wasOpen.current = isOpen;
  }, [isOpen, screen, route.screen, navigate]);

  // Stored preferences: colour scheme and, before a vault opens, the language (Req 19.1).
  useEffect(() => {
    let live = true;
    void getPreference(COLOR_SCHEME_PREF).then((v) => {
      if (live) applyColorScheme(document.documentElement, parseColorScheme(v));
    });
    void getPreference(LOCALE_PREF).then((v) => {
      if (live && v !== null && availableLocales.includes(v)) setLocale(v);
    });
    return () => {
      live = false;
    };
    // Once per mount: later choices are applied by the Settings screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A vault's own language wins while it is open.
  const vaultLocale = session?.vault.settings.locale;
  useEffect(() => {
    if (vaultLocale !== undefined && availableLocales.includes(vaultLocale)) setLocale(vaultLocale);
  }, [session, vaultLocale, availableLocales, setLocale]);

  useEffect(() => {
    document.title = config.name;
  }, [config.name]);

  return (
    <div className="sk-app">
      {/* A real fragment href would replace the route hash, so focus the main region instead. */}
      <a
        className="sk-skip-link"
        href={serializeHash(effective)}
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
      >
        {t('ui.nav.skip')}
      </a>
      <header className="sk-header">
        <div className="sk-header-brand">
          <svg
            className="sk-header-logo"
            viewBox="0 0 24 24"
            width="28"
            height="28"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            role="img"
            aria-label={t('ui.header.logo')}
          >
            <path d="M12 3 5 6v5c0 4.5 2.9 8.3 7 10 4.1-1.7 7-5.5 7-10V6l-7-3z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          <p className="sk-app-name sk-wrap">{config.name}</p>
          {config.tagline !== undefined ? (
            <>
              <span className="sk-header-rule" aria-hidden="true" />
              <p className="sk-header-tagline sk-wrap">{t(config.tagline as MessageKey)}</p>
            </>
          ) : null}
        </div>
        {isOpen ? (
          <nav className="sk-nav sk-nav-group" aria-label={t('ui.nav.main')}>
            <ul>
              {NAV.filter((n) => n.screen !== 'news' || newsOn).map(({ screen: s, key, Icon }) => (
                <li key={s}>
                  <a
                    href={serializeHash({ screen: s })}
                    className={screen === s ? 'sk-nav-pill-active' : undefined}
                    {...(screen === s ? { 'aria-current': 'page' as const } : {})}
                  >
                    <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
                    <span>{t(key)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <UnsavedIndicator />
      </header>
      <SessionBanners />
      <main id="sk-main" ref={mainRef} tabIndex={-1} className="sk-main">
        <h1 ref={headingRef} tabIndex={-1} className="sk-heading">
          {t(HEADING_KEY[screen])}
        </h1>
        {blocking ? <SessionStateScreen view={view} /> : null}
        {screen === 'welcome' && !replaceRoute ? <Welcome config={config} /> : null}
        {screen === 'dashboard' && isOpen && !replaceRoute ? <Dashboard config={config} /> : null}
        {screen === 'library' && isOpen && !replaceRoute ? <Library config={config} /> : null}
        {screen === 'timeline' && isOpen && !replaceRoute ? <Timeline config={config} /> : null}
        {screen === 'members' && isOpen && !replaceRoute ? <Members config={config} /> : null}
        {screen === 'settings' && !replaceRoute ? <SettingsScreen config={config} /> : null}
        {screen === 'privacy' && !replaceRoute ? <Privacy config={config} /> : null}
        {screen === 'guide' && !replaceRoute ? <Guide config={config} backTo={guideBackTarget(isOpen)} /> : null}
        {screen === 'news' && !replaceRoute ? <NewsScreen config={config} backTo={newsBackTarget(isOpen)} /> : null}
        {screen === 'not-found' ? (
          <p>
            <a className="sk-link" href={serializeHash({ screen: isOpen ? 'dashboard' : 'welcome' })}>
              {t(isOpen ? 'ui.notFound.link.dashboard' : 'ui.notFound.link.welcome')}
            </a>
          </p>
        ) : null}
      </main>
      <ConflictDialog />
      <DisclaimerFooter config={config} />
    </div>
  );
}
