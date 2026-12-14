import { useCallback, useEffect, useRef, useState } from 'react';
import { setUnauthorizedHandler } from './api/client';
import { clearApiKey, getApiKey, getSignInMessage, setApiKey } from './auth';
import { Layout } from './components/Layout';
import { t } from './i18n';
import { AuditEventsPage } from './pages/AuditEventsPage';
import { ClientNewPage } from './pages/ClientNewPage';
import { ClientPage } from './pages/ClientPage';
import { ClientsPage } from './pages/ClientsPage';
import { IdentitiesPage } from './pages/IdentitiesPage';
import { IdentityNewPage } from './pages/IdentityNewPage';
import { IdentityPage } from './pages/IdentityPage';
import { NotFoundPage } from './pages/NotFoundPage';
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
import { navigate, parseHash, replaceUrl, routeHref, useHash, type Route } from './router';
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


function Page({ route }: { route: Route }) {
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
    default:
      return <NotFoundPage />;
  }
}

export function App() {
  const hash = useHash();
  const [apiKey, setKey] = useState<string | null>(() => getApiKey());
  const [message, setMessage] = useState<string | null>(() => getSignInMessage());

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
    setMessage(text);
    navigate({ name: 'sign-in' });
  }, []);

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

  function signedIn(key: string): void {
    setApiKey(key);
    setKey(key);
    setMessage(null);
    navigate({ name: 'tenants' });
  }

  return (
    <Layout route={route} signedIn={apiKey !== null} onSignOut={() => signOut(t('app.signedOut'))}>
      {route.name === 'sign-in' ? (
        <SignInPage message={message} onSignedIn={signedIn} />
      ) : (
        <Page key={href} route={route} />
      )}
    </Layout>
  );
}
