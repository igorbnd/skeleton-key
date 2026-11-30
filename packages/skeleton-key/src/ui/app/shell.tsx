// App shell (Req 5): skip link, header with the app name, navigation, main region and footer.
import { CalendarDays, FolderOpen, LayoutDashboard, Library, ShieldCheck, Settings, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { AppConfig } from '../../core';
import type { MessageKey } from '../../i18n';
import { DisclaimerFooter } from './disclaimer-footer';
import { useI18n } from './i18n-provider';
import { serializeHash } from './route';
import type { Route } from './route';
import { useSession } from './session-provider';
import { useHashRoute } from './use-hash-route';

type Screen = Route['screen'];

const NAV: readonly { screen: Exclude<Screen, 'welcome' | 'not-found'>; key: MessageKey; Icon: LucideIcon }[] = [
  { screen: 'dashboard', key: 'ui.nav.dashboard', Icon: LayoutDashboard },
  { screen: 'library', key: 'ui.nav.library', Icon: Library },
  { screen: 'timeline', key: 'ui.nav.timeline', Icon: CalendarDays },
  { screen: 'members', key: 'ui.nav.members', Icon: Users },
  { screen: 'settings', key: 'ui.nav.settings', Icon: Settings },
  { screen: 'privacy', key: 'ui.nav.privacy', Icon: ShieldCheck },
];

/** Screens that need no open session (Req 5.5). */
const OPEN_ACCESS: ReadonlySet<Screen> = new Set<Screen>(['welcome', 'privacy', 'settings', 'not-found']);

const HEADING_KEY: Record<Screen, MessageKey> = {
  welcome: 'ui.welcome.title',
  dashboard: 'ui.nav.dashboard',
  library: 'ui.nav.library',
  timeline: 'ui.nav.timeline',
  members: 'ui.nav.members',
  settings: 'ui.nav.settings',
  privacy: 'ui.nav.privacy',
  'not-found': 'ui.notFound.title',
};

export function Shell({ config }: { config: AppConfig }): ReactNode {
  const { t } = useI18n();
  const { session, mode, openDemo, openFolder } = useSession();
  const { route, navigate } = useHashRoute();
  // The demo leaves permissionState at idle, so an open session is what counts as open.
  const isOpen = session !== null;
  const effective: Route = !isOpen && !OPEN_ACCESS.has(route.screen) ? { screen: 'welcome' } : route;
  const screen = effective.screen;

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
    wasOpen.current = isOpen;
  }, [isOpen, screen, navigate]);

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
        <p className="sk-app-name">{config.name}</p>
        {isOpen ? (
          <nav className="sk-nav" aria-label={t('ui.nav.main')}>
            <ul>
              {NAV.map(({ screen: s, key, Icon }) => (
                <li key={s}>
                  <a
                    href={serializeHash({ screen: s })}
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
      </header>
      <main id="sk-main" ref={mainRef} tabIndex={-1} className="sk-main">
        <h1 ref={headingRef} tabIndex={-1} className="sk-heading">
          {t(HEADING_KEY[screen])}
        </h1>
        {screen === 'welcome' ? (
          <section className="sk-stack">
            <p>{t('ui.welcome.promise')}</p>
            <div className="sk-actions">
              {mode.mode === 'demo-only' ? null : (
                <button type="button" className="sk-button sk-button-primary" onClick={() => void openFolder(true)}>
                  <FolderOpen size={16} strokeWidth={1.75} aria-hidden="true" />
                  {t('ui.welcome.openFolder')}
                </button>
              )}
              <button type="button" className="sk-button" onClick={() => void openDemo()}>
                {t('ui.welcome.tryDemo')}
              </button>
            </div>
          </section>
        ) : null}
        {screen === 'not-found' ? (
          <p>
            <a className="sk-link" href={serializeHash({ screen: isOpen ? 'dashboard' : 'welcome' })}>
              {t(isOpen ? 'ui.notFound.link.dashboard' : 'ui.notFound.link.welcome')}
            </a>
          </p>
        ) : null}
      </main>
      <DisclaimerFooter config={config} />
    </div>
  );
}
