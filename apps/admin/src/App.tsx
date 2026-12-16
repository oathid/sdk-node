import { useCallback, useEffect, useRef, useState } from 'react';
import { setUnauthorizedHandler } from './api/client';
import type { Principal } from './api/principal';
import { clearApiKey, getApiKey, getSignInMessage, setApiKey } from './auth';
import { Layout } from './components/Layout';
import { PermissionsProvider, usePermissions } from './components/Permitted';
import { t } from './i18n';
import { AuditEventsPage } from './pages/AuditEventsPage';
import { ClientNewPage } from './pages/ClientNewPage';
import { ClientPage } from './pages/ClientPage';
import { ClientsPage } from './pages/ClientsPage';
import { IdentitiesPage } from './pages/IdentitiesPage';
import { IdentityNewPage } from './pages/IdentityNewPage';
import { IdentityPage } from './pages/IdentityPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { NotPermittedPage } from './pages/NotPermittedPage';
import { PrincipalStatusPage } from './pages/PrincipalStatusPage';
import { SignInPage } from './pages/SignInPage';
import { TenantNewPage } from './pages/TenantNewPage';
import { TenantPage } from './pages/TenantPage';
import { TenantsPage } from './pages/TenantsPage';
import { ApiKeyNewPage } from './pages/ApiKeyNewPage';
import { ApiKeysPage } from './pages/ApiKeysPage';
import { SchemaNewPage } from './pages/SchemaNewPage';
import { SchemaPage } from './pages/SchemaPage';
import { SchemasPage } from './pages/SchemasPage';
import { SigningKeysPage } from './pages/SigningKeysPage';
import { navigate, parseHash, replaceUrl, routeHref, tenantIdOf, useHash, type Route } from './router';
import { usePrincipal } from './usePrincipal';
// The configuration resources (oathid/sdk-node#14, part A).
import { FlowDefinitionPage } from './pages/FlowDefinitionPage';
import { FlowDefinitionsPage } from './pages/FlowDefinitionsPage';
import { RiskPolicyPage } from './pages/RiskPolicyPage';
import { ThemeNewPage } from './pages/ThemeNewPage';
import { ThemePage } from './pages/ThemePage';
import { ThemesPage } from './pages/ThemesPage';
import { WebhookNewPage } from './pages/WebhookNewPage';
import { WebhookPage } from './pages/WebhookPage';
import { WebhooksPage } from './pages/WebhooksPage';
// Connections and identity imports (oathid/sdk-node#15).
import { ConnectionNewPage } from './pages/ConnectionNewPage';
import { ConnectionPage } from './pages/ConnectionPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { IdentityImportNewPage } from './pages/IdentityImportNewPage';
import { IdentityImportPage } from './pages/IdentityImportPage';
import { IdentityImportsPage } from './pages/IdentityImportsPage';
// Module configuration and tenant secrets (oathid/sdk-node#79).
import { ModulesPage } from './pages/ModulesPage';
import { SecretsPage } from './pages/SecretsPage';
// The hook migrate_credential of a tenant (oathid/sdk-node#107).
import { MigrateHookPage } from './pages/MigrateHookPage';


function Page({ route }: { route: Route }) {
  const permissions = usePermissions();
  // A tenant that the API key cannot use (oathid/sdk-node#114). The Admin API gives 404
  // not_found for each of its paths, as for a tenant that does not exist. Thus the app shows
  // the page "not found", and sends no request.
  if (!permissions.hasTenant(tenantIdOf(route))) return <NotFoundPage />;
  // A page that the role cannot open (oathid/sdk-node#16). The app shows no link to it.
  if (!permissions.canOpen(route)) return <NotPermittedPage />;
  switch (route.name) {
    case 'tenants':
      return <TenantsPage />;
    case 'tenant-new':
      return <TenantNewPage />;
    case 'tenant':
      return <TenantPage tenantId={route.tenantId} />;
    case 'clients':
      return <ClientsPage tenantId={route.tenantId} />;
    case 'client-new':
      return <ClientNewPage tenantId={route.tenantId} />;
    case 'client':
      return <ClientPage tenantId={route.tenantId} clientId={route.clientId} />;
    case 'identities':
      return <IdentitiesPage tenantId={route.tenantId} />;
    case 'identity-new':
      return <IdentityNewPage tenantId={route.tenantId} />;
    case 'identity':
      return <IdentityPage tenantId={route.tenantId} identityId={route.identityId} />;
    case 'audit-events':
      return <AuditEventsPage tenantId={route.tenantId} />;
    case 'schemas':
      return <SchemasPage tenantId={route.tenantId} />;
    case 'schema-new':
      return <SchemaNewPage tenantId={route.tenantId} />;
    case 'schema':
      return <SchemaPage tenantId={route.tenantId} schemaId={route.schemaId} />;
    case 'signing-keys':
      return <SigningKeysPage tenantId={route.tenantId} />;
    case 'api-keys':
      return <ApiKeysPage />;
    case 'api-key-new':
      return <ApiKeyNewPage />;
    // The configuration resources (oathid/sdk-node#14, part A).
    case 'themes':
      return <ThemesPage tenantId={route.tenantId} />;
    case 'theme-new':
      return <ThemeNewPage tenantId={route.tenantId} />;
    case 'theme':
      return <ThemePage tenantId={route.tenantId} themeId={route.themeId} />;
    case 'risk-policy':
      return <RiskPolicyPage tenantId={route.tenantId} />;
    case 'flow-definitions':
      return <FlowDefinitionsPage tenantId={route.tenantId} />;
    case 'flow-definition':
      return <FlowDefinitionPage tenantId={route.tenantId} flowType={route.flowType} />;
    case 'webhooks':
      return <WebhooksPage tenantId={route.tenantId} />;
    case 'webhook-new':
      return <WebhookNewPage tenantId={route.tenantId} />;
    case 'webhook':
      return <WebhookPage tenantId={route.tenantId} webhookId={route.webhookId} />;
    // Connections and identity imports (oathid/sdk-node#15).
    case 'connections':
      return <ConnectionsPage tenantId={route.tenantId} />;
    case 'connection-new':
      return <ConnectionNewPage tenantId={route.tenantId} />;
    case 'connection':
      return <ConnectionPage tenantId={route.tenantId} connectionId={route.connectionId} />;
    case 'identity-imports':
      return <IdentityImportsPage tenantId={route.tenantId} />;
    case 'identity-import-new':
      return <IdentityImportNewPage tenantId={route.tenantId} />;
    case 'identity-import':
      return <IdentityImportPage tenantId={route.tenantId} importId={route.importId} />;
    // Module configuration and tenant secrets (oathid/sdk-node#79).
    case 'modules':
      return <ModulesPage tenantId={route.tenantId} />;
    case 'secrets':
      return <SecretsPage tenantId={route.tenantId} />;
    // The hook migrate_credential of a tenant (oathid/sdk-node#107).
    case 'migrate-hook':
      return <MigrateHookPage tenantId={route.tenantId} />;
    default:
      return <NotFoundPage />;
  }
}

export function App() {
  const hash = useHash();
  const [apiKey, setKey] = useState<string | null>(() => getApiKey());
  const [message, setMessage] = useState<string | null>(() => getSignInMessage());
  // The credential of the key (GET /me), in memory only. The app shows no page until it is known.
  const principal = usePrincipal(apiKey);
  const ready = principal.state.status === 'ok';

  // Without a key, show the sign-in page. With a key, do not show it.
  const requested = parseHash(hash);
  const route: Route =
    !apiKey && requested.name !== 'sign-in'
      ? { name: 'sign-in' }
      : apiKey && requested.name === 'sign-in'
        ? { name: 'tenants' }
        : requested;
  const href = routeHref(route);

  useEffect(() => {
    if (route.name !== 'not-found') replaceUrl(route);
    // The href identifies the route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [href]);

  const signOut = useCallback((text: string) => {
    clearApiKey(text);
    setKey(null);
    principal.clear();
    setMessage(text);
    navigate({ name: 'sign-in' });
  }, [principal.clear]);

  // On 401, go back to the sign-in page with a message.
  useEffect(() => {
    setUnauthorizedHandler(() => signOut(t('app.sessionEnded')));
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  // When the route changes, move the focus to the h1. Then screen readers announce the page.
  // Do not move the focus on the first load. Compare with the last route, so StrictMode does not move it.
  const lastHref = useRef(href);
  useEffect(() => {
    if (lastHref.current === href) return;
    lastHref.current = href;
    const heading = document.querySelector<HTMLElement>('main h1');
    (heading ?? document.getElementById('main'))?.focus();
  }, [href]);

  // "Try again" on the status page of the credential goes away after the click. Then move the
  // focus to the h1 of the page that the app shows now: the status page or the page of the route.
  const retried = useRef(false);
  const status = principal.state.status;
  useEffect(() => {
    if (!retried.current) return;
    if (status === 'ok') retried.current = false;
    document.querySelector<HTMLElement>('main h1')?.focus();
  }, [status]);

  function retry(): void {
    retried.current = true;
    principal.retry();
  }

  function signedIn(key: string, credential: Principal): void {
    setApiKey(key);
    setKey(key);
    principal.set(credential);
    setMessage(null);
    navigate({ name: 'tenants' });
  }

  const layout = (
    <Layout route={route} signedIn={apiKey !== null && ready} onSignOut={() => signOut(t('app.signedOut'))}>
      {route.name === 'sign-in' ? (
        <SignInPage message={message} onSignedIn={signedIn} />
      ) : principal.state.status !== 'ok' ? (
        <PrincipalStatusPage state={principal.state} onRetry={retry} onSignOut={() => signOut(t('app.signedOut'))} />
      ) : (
        <Page key={href} route={route} />
      )}
    </Layout>
  );
  // The pages, the navigation and the header use the permissions of the principal. The app
  // shows them only after it knows the principal. The sign-in and status pages do not use them.
  return principal.state.status === 'ok' ? (
    <PermissionsProvider principal={principal.state.principal}>{layout}</PermissionsProvider>
  ) : (
    layout
  );
}
