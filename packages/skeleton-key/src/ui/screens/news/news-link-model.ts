// Pure helpers for the News screen and its link cards (news-page).
import type { Route } from '../../app/route';

/** Where the News screen's back link goes: the dashboard with a session, the welcome page without. */
export function newsBackTarget(isOpen: boolean): Route {
  return isOpen ? { screen: 'dashboard' } : { screen: 'welcome' };
}
