import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, usePageTitle } from '../components/common';
import { authMethodLabel, formatBoolean, formatTime, formatValue, unknownFields } from '../format';

const KNOWN = [
  'id',
  'name',
  'type',
  'first_party',
  'redirect_uris',
  'post_logout_redirect_uris',
  'allowed_origins',
  'grant_types',
  'scopes',
  'token_endpoint_auth_method',
  'jwks',
  'id_token_signed_response_alg',
  'theme_id',
  'created_at',
  'updated_at',
] as const;

function CodeList({ items }: { items: unknown }) {
  if (!Array.isArray(items) || items.length === 0) return <>—</>;
  return (
    <ul className="plain-list">
      {items.map((item, index) => (
        <li key={index}>
          <code className="break">{String(item)}</code>
        </li>
      ))}
    </ul>
  );
}

export function ClientPage({ tenantId, clientId }: { tenantId: string; clientId: string }) {
  const state = useLoad((signal) => api.getClient(tenantId, clientId, signal), [tenantId, clientId]);
  const client = state.status === 'ok' ? state.data : null;
  usePageTitle(client ? `Client ${client.name || client.id}` : 'Client');
  return (
    <>
      <PageHeading>{client ? client.name || client.id : 'Client'}</PageHeading>
      {state.status === 'loading' && <Loading>Loading the client.</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading="Cannot load the client." />}
      {client && (
        <>
          <p className="lead">Client details.</p>
          <Properties
            items={[
              ['ID', <code key="id">{client.id}</code>],
              ['Name', formatValue(client.name)],
              ['Type', formatValue(client.type)],
              ['Client authentication', authMethodLabel(client.token_endpoint_auth_method)],
              ['First party', formatBoolean(client.first_party)],
              ['Redirect URIs', <CodeList key="redirect" items={client.redirect_uris} />],
              ['Post-logout redirect URIs', <CodeList key="logout" items={client.post_logout_redirect_uris} />],
              ['Allowed origins', <CodeList key="origins" items={client.allowed_origins} />],
              ['Grant types', <CodeList key="grants" items={client.grant_types} />],
              ['Scopes', <CodeList key="scopes" items={client.scopes} />],
              ['ID token algorithm', formatValue(client.id_token_signed_response_alg)],
              ['Theme', formatValue(client.theme_id)],
              ['Created', <time key="created" dateTime={client.created_at}>{formatTime(client.created_at)}</time>],
              ['Updated', <time key="updated" dateTime={client.updated_at}>{formatTime(client.updated_at)}</time>],
            ]}
          />
          {client.jwks && (
            <section aria-labelledby="jwks-heading">
              <h2 id="jwks-heading">Public keys (JWKS)</h2>
              <JsonView value={client.jwks} />
            </section>
          )}
          <OtherFields fields={unknownFields(client, KNOWN)} />
        </>
      )}
    </>
  );
}
