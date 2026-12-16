import type { MouseEvent, ReactNode } from 'react';
import { t } from '../i18n';
import { tenantHome } from '../permissions';
import { routeHref, tenantIdOf, type Route } from '../router';
import { usePermissions } from './Permitted';
import { PrincipalSummary } from './PrincipalSummary';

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
        {t('app.skipLink')}
      </a>
      <header className="site-header">
        <span className="brand">
          {/*
            The OathID lockup, and the reverse lockup in the dark mode. Its alt text is the
            product name, which is the same in each language.
          */}
          <picture>
            <source srcSet="/oathid-lockup-reverse.svg" media="(prefers-color-scheme: dark)" />
            <img className="brand-logo" src="/oathid-lockup.svg" alt="OathID" width={198} height={64} />
          </picture>{' '}
          <span className="brand-area">{t('app.area')}</span>{' '}
          <span className="version">{t('app.version', { version: import.meta.env.VITE_OATHID_VERSION as string })}</span>
        </span>
        {signedIn && (
          <div className="header-account">
            <PrincipalSummary />
            <button type="button" className="button button-secondary" onClick={onSignOut}>
              {t('app.signOut')}
            </button>
          </div>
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
// The link is not shown if the role cannot open the page. CSS hides the empty list item.
function NavLink({ target, current, section, children }: NavLinkProps) {
  if (!usePermissions().canOpen(target)) return null;
  const exact = routeHref(target) === routeHref(current);
  const inSection = !exact && section.includes(current.name);
  return (
    <a href={routeHref(target)} aria-current={exact ? 'page' : inSection ? 'true' : undefined}>
      {children}
    </a>
  );
}

function MainNav({ route }: { route: Route }) {
  // Show the pages of the tenant only if the role can open one of them (oathid/sdk-node#16).
  const permissions = usePermissions();
  const routeTenant = tenantIdOf(route);
  const tenantId = routeTenant && tenantHome(permissions, routeTenant) ? routeTenant : null;
  return (
    <nav aria-label={t('nav.label')} className="main-nav">
      <ul>
        <li>
          <NavLink target={{ name: 'tenants' }} current={route} section={['tenant-new']}>
            {t('nav.tenants')}
          </NavLink>
        </li>
        <li>
          <NavLink target={{ name: 'api-keys' }} current={route} section={['api-key-new']}>
            {t('nav.apiKeys')}
          </NavLink>
        </li>
      </ul>
      {tenantId && (
        <>
          <p className="nav-tenant">
            {t('nav.tenant')} <code translate="no">{tenantId}</code>
          </p>
          <ul>
            <li>
              <NavLink target={{ name: 'tenant', tenantId }} current={route} section={[]}>
                {t('nav.overview')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'clients', tenantId }} current={route} section={['client', 'client-new']}>
                {t('nav.clients')}
              </NavLink>
            </li>
            <li>
              <NavLink
                target={{ name: 'identities', tenantId }}
                current={route}
                section={['identity', 'identity-new']}
              >
                {t('nav.identities')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'audit-events', tenantId }} current={route} section={[]}>
                {t('nav.auditEvents')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'schemas', tenantId }} current={route} section={['schema', 'schema-new']}>
                {t('nav.schemas')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'signing-keys', tenantId }} current={route} section={[]}>
                {t('nav.signingKeys')}
              </NavLink>
            </li>
            {/* The configuration resources (oathid/sdk-node#14, part A). */}
            <li>
              <NavLink target={{ name: 'themes', tenantId }} current={route} section={['theme', 'theme-new']}>
                {t('nav.themes')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'risk-policy', tenantId }} current={route} section={[]}>
                {t('nav.riskPolicy')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'flow-definitions', tenantId }} current={route} section={['flow-definition']}>
                {t('nav.flowDefinitions')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'webhooks', tenantId }} current={route} section={['webhook', 'webhook-new']}>
                {t('nav.webhooks')}
              </NavLink>
            </li>
            {/* Connections and identity imports (oathid/sdk-node#15). */}
            <li>
              <NavLink target={{ name: 'connections', tenantId }} current={route} section={['connection', 'connection-new']}>
                {t('nav.connections')}
              </NavLink>
            </li>
            <li>
              <NavLink
                target={{ name: 'identity-imports', tenantId }}
                current={route}
                section={['identity-import', 'identity-import-new']}
              >
                {t('nav.identityImports')}
              </NavLink>
            </li>
            {/* Module configuration and tenant secrets (oathid/sdk-node#79). */}
            <li>
              <NavLink target={{ name: 'modules', tenantId }} current={route} section={[]}>
                {t('nav.modules')}
              </NavLink>
            </li>
            <li>
              <NavLink target={{ name: 'secrets', tenantId }} current={route} section={[]}>
                {t('nav.secrets')}
              </NavLink>
            </li>
            {/* The hook migrate_credential (oathid/sdk-node#107). */}
            <li>
              <NavLink target={{ name: 'migrate-hook', tenantId }} current={route} section={[]}>
                {t('nav.migrateHook')}
              </NavLink>
            </li>
          </ul>
        </>
      )}
    </nav>
  );
}
