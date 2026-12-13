import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { authMethodLabel, formatBoolean, formatValue, unknownFields } from '../format';
import { t } from '../i18n';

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
  usePageTitle(client ? t('client.pageTitle', { name: client.name || client.id }) : t('client.title'));
  return (
    <>
      <PageHeading>{client ? <Data>{client.name || client.id}</Data> : t('client.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('client.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('client.error')} />}
      {client && (
        <>
          <p className="lead">{t('client.lead')}</p>
          <Properties
            items={[
              [t('col.id'), <code key="id">{client.id}</code>],
              [t('col.name'), <Data key="name">{formatValue(client.name)}</Data>],
              [t('col.type'), <Data key="type">{formatValue(client.type)}</Data>],
              [t('col.clientAuthentication'), authMethodLabel(client.token_endpoint_auth_method)],
              [t('col.firstParty'), formatBoolean(client.first_party)],
              [t('col.redirectUris'), <CodeList key="redirect" items={client.redirect_uris} />],
              [t('col.postLogoutRedirectUris'), <CodeList key="logout" items={client.post_logout_redirect_uris} />],
              [t('col.allowedOrigins'), <CodeList key="origins" items={client.allowed_origins} />],
              [t('col.grantTypes'), <CodeList key="grants" items={client.grant_types} />],
              [t('col.scopes'), <CodeList key="scopes" items={client.scopes} />],
              [t('col.idTokenAlg'), <Data key="alg">{formatValue(client.id_token_signed_response_alg)}</Data>],
              [t('col.theme'), <Data key="theme">{formatValue(client.theme_id)}</Data>],
              [t('col.created'), <Time key="created" value={client.created_at} />],
              [t('col.updated'), <Time key="updated" value={client.updated_at} />],
            ]}
          />
          {client.jwks && (
            <section aria-labelledby="jwks-heading">
              <h2 id="jwks-heading">{t('client.jwks')}</h2>
              <JsonView value={client.jwks} />
            </section>
          )}
          <OtherFields fields={unknownFields(client, KNOWN)} />
        </>
      )}
    </>
  );
}
