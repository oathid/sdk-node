/** The routes of the account app. The Flow API sends the browser to these paths. */
export type Route =
  | {
      kind: 'flow';
      tag:
        | 'oathid-sign-in'
        | 'oathid-registration'
        | 'oathid-verification'
        | 'oathid-recovery'
        | 'oathid-step-up'
        | 'oathid-account'
        | 'oathid-logout'
        | 'oathid-link';
      titleKey: string;
    }
  | { kind: 'error' }
  | { kind: 'redirect'; to: string };

const FLOW_ROUTES: Record<string, Route> = {
  '/sign-in': { kind: 'flow', tag: 'oathid-sign-in', titleKey: 'title.sign_in' },
  '/registration': { kind: 'flow', tag: 'oathid-registration', titleKey: 'title.registration' },
  '/verification': { kind: 'flow', tag: 'oathid-verification', titleKey: 'title.verification' },
  '/recovery': { kind: 'flow', tag: 'oathid-recovery', titleKey: 'title.recovery' },
  '/step-up': { kind: 'flow', tag: 'oathid-step-up', titleKey: 'title.step_up' },
  '/account': { kind: 'flow', tag: 'oathid-account', titleKey: 'title.account' },
  '/logout': { kind: 'flow', tag: 'oathid-logout', titleKey: 'title.logout' },
  /* The page of a magic link: `/link#token=...`. The token stays in the fragment. */
  '/link': { kind: 'flow', tag: 'oathid-link', titleKey: 'title.sign_in' },
  '/error': { kind: 'error' },
};

/** Find the route of a path. The path `/` goes to `/sign-in`. An unknown path shows the error screen. */
export function resolveRoute(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '').replace(/\/index\.html$/, '') || '/';
  if (path === '/') {
    return { kind: 'redirect', to: '/sign-in' };
  }
  return FLOW_ROUTES[path] ?? { kind: 'error' };
}
