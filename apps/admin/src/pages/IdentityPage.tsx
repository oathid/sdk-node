import { AdminApiError, api } from '../api/client';
import { useLoad, type LoadState } from '../api/hooks';
import type { Credential, ListResponse, Session } from '../api/types';
import { ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { formatTime, formatValue, identityLabel, unknownFields } from '../format';

const KNOWN = ['id', 'state', 'traits', 'created_at', 'updated_at'] as const;

function asItems<T>(response: ListResponse<T> | T[] | undefined): T[] {
  if (Array.isArray(response)) return response;
  return Array.isArray(response?.data) ? response.data : [];
}

// A 404 means that the API does not have this list. Then the page shows nothing.
async function optionalList<T>(load: () => Promise<ListResponse<T> | T[]>): Promise<T[] | null> {
  try {
    return asItems(await load());
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
}

const credentialColumns: Column<Credential>[] = [
  { header: 'Type', cell: (c) => formatValue(c.type) },
  { header: 'Identifiers', cell: (c) => formatValue(c.identifiers) },
  { header: 'Created', cell: (c) => <time dateTime={c.created_at}>{formatTime(c.created_at)}</time> },
  { header: 'Updated', cell: (c) => <time dateTime={c.updated_at}>{formatTime(c.updated_at)}</time> },
];

const sessionColumns: Column<Session>[] = [
  { header: 'ID', cell: (s) => <code>{s.id}</code> },
  { header: 'Created', cell: (s) => <time dateTime={s.created_at}>{formatTime(s.created_at)}</time> },
  {
    header: 'Authenticated',
    cell: (s) => <time dateTime={s.authenticated_at}>{formatTime(s.authenticated_at)}</time>,
  },
  { header: 'Expires', cell: (s) => <time dateTime={s.expires_at}>{formatTime(s.expires_at)}</time> },
];

interface SubListProps<T> {
  id: string;
  title: string;
  noun: string;
  state: LoadState<T[] | null>;
  columns: Column<T>[];
}

function SubList<T>({ id, title, noun, state, columns }: SubListProps<T>) {
  if (state.status === 'ok' && state.data === null) return null;
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{title}</h2>
      {state.status === 'loading' && <Loading>Loading the {noun}.</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={`Cannot load the ${noun}.`} />}
      {state.status === 'ok' && state.data && state.data.length === 0 && <p className="empty">No {noun} found.</p>}
      {state.status === 'ok' && state.data && state.data.length > 0 && (
        <DataTable
          caption={title}
          columns={columns}
          items={state.data}
          rowKey={(item, index) => {
            const key = (item as { id?: unknown }).id;
            return typeof key === 'string' ? key : String(index);
          }}
        />
      )}
    </section>
  );
}

export function IdentityPage({ tenantId, identityId }: { tenantId: string; identityId: string }) {
  const state = useLoad((signal) => api.getIdentity(tenantId, identityId, signal), [tenantId, identityId]);
  const credentials = useLoad(
    (signal) => optionalList(() => api.listCredentials(tenantId, identityId, signal)),
    [tenantId, identityId],
  );
  const sessions = useLoad(
    (signal) => optionalList(() => api.listSessions(tenantId, identityId, signal)),
    [tenantId, identityId],
  );
  const identity = state.status === 'ok' ? state.data : null;
  usePageTitle(identity ? `Identity ${identityLabel(identity)}` : 'Identity');
  return (
    <>
      <PageHeading>{identity ? identityLabel(identity) : 'Identity'}</PageHeading>
      {state.status === 'loading' && <Loading>Loading the identity.</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading="Cannot load the identity." />}
      {identity && (
        <>
          <p className="lead">Identity details.</p>
          <Properties
            items={[
              ['ID', <code key="id">{identity.id}</code>],
              ['State', formatValue(identity.state)],
              ['Created', <time key="created" dateTime={identity.created_at}>{formatTime(identity.created_at)}</time>],
              ['Updated', <time key="updated" dateTime={identity.updated_at}>{formatTime(identity.updated_at)}</time>],
            ]}
          />
          <section aria-labelledby="traits-heading">
            <h2 id="traits-heading">Traits</h2>
            <JsonView value={identity.traits ?? {}} />
          </section>
          <SubList id="credentials" title="Credentials" noun="credentials" state={credentials} columns={credentialColumns} />
          <SubList id="sessions" title="Sessions" noun="sessions" state={sessions} columns={sessionColumns} />
          <OtherFields fields={unknownFields(identity, KNOWN)} />
        </>
      )}
    </>
  );
}
