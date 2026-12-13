import type { MouseEvent, ReactNode } from 'react';
import { routeHref, tenantIdOf, type Route } from '../router';

interface LayoutProps {
  route: Route;
  signedIn: boolean;
  onSignOut: () => void;
  children: ReactNode;
}

// The hash router uses the hash. So the skip link moves the focus with code.
function skipToMain(event: MouseEvent<HTMLAnchorElement>): void {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

export function Layout({ route, signedIn, onSignOut, children }: LayoutProps) {
  return (
    <div className={signedIn ? 'app' : 'app app-signed-out'}>
      <a className="skip-link" href="#main" onClick={skipToMain}>
        Skip to main content
      </a>
      <header className="site-header">
        <span className="brand">
          OathId Admin <span className="version">Version {import.meta.env.VITE_OATHID_VERSION as string}</span>
        </span>
        {signedIn && (
          <button type="button" className="button button-secondary" onClick={onSignOut}>
            Sign out
          </button>
        )}
      </header>
      {signedIn && <MainNav route={route} />}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}

interface NavLinkProps {
  target: Route;
  current: Route;
  section: Route['name'][];
  children: ReactNode;
}

// The link of the current page gets aria-current="page".
// A link to the list of the current item gets aria-current="true".
function NavLink({ target, current, section, children }: NavLinkProps) {
  const exact = routeHref(target) === routeHref(current);
  const inSection = !exact && section.includes(current.name);
  return (
    <a href={routeHref(target)} aria-current={exact ? 'page' : inSection ? 'true' : undefined}>
      {children}
    </a>
  );
}

function MainNav({ route }: { route: Route }) {
  const tenantId = tenantIdOf(route);
  return (
    <nav aria-label="Main" className="main-nav">
      <ul>
        <li>
          <NavLink target={{ name: 'tenants' }} current={route} section={['tenant-new']}>
            Tenants
          </NavLink>
        </li>
      </ul>
      {tenantId && (
        <>
          <p className="nav-tenant">
            Tenant <code>{tenantId}</code>
          </p>
          <ul>
            <li>
              <NavLink target={{ name: 'tenant', tenantId }} current={route} section={[]}>
                Overview
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'clients', tenantId }} current={route} section={['client', 'client-new']}>
                Clients
              </NavLink>
            </li>
            <li>
              <NavLink
                target={{ name: 'identities', tenantId }}
                current={route}
                section={['identity', 'identity-new']}
              >
                Identities
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'audit-events', tenantId }} current={route} section={[]}>
                Audit events
              </NavLink>
            </li>
          </ul>
        </>
      )}
    </nav>
  );
}
