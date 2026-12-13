import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { ErrorAlert, Loading, OtherFields, PageHeading, Properties, usePageTitle } from '../components/common';
import { formatBoolean, formatTime, formatValue, unknownFields } from '../format';

const KNOWN = ['id', 'name', 'type', 'redirect_uris', 'grant_types', 'first_party', 'created_at'] as const;

function UriList({ uris }: { uris: unknown }) {
  if (!Array.isArray(uris) || uris.length === 0) return <>—</>;
  return (
    <ul className="plain-list">
      {uris.map((uri, index) => (
        <li key={index}>
          <code className="break">{String(uri)}</code>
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
              ['First party', formatBoolean(client.first_party)],
              ['Redirect URIs', <UriList key="uris" uris={client.redirect_uris} />],
              ['Grant types', formatValue(client.grant_types)],
              ['Created', <time key="created" dateTime={client.created_at}>{formatTime(client.created_at)}</time>],
            ]}
          />
          <OtherFields fields={unknownFields(client, KNOWN)} />
        </>
      )}
    </>
  );
}
