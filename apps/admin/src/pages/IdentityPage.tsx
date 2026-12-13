import { AdminApiError, api } from '../api/client';
import { useLoad, type LoadState } from '../api/hooks';
import type { Credential, Identifier, Identity, ListResponse, Session } from '../api/types';
import { ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { formatBoolean, formatTime, formatValue, identityLabel, unknownFields } from '../format';

const KNOWN = ['id', 'schema_id', 'state', 'traits', 'identifiers', 'lock', 'created_at', 'updated_at'] as const;

// A 404 means that the API does not have this list. Then the page shows nothing.
async function optionalList<T>(load: () => Promise<ListResponse<T>>): Promise<T[] | null> {
  try {
    const page = await load();
    return Array.isArray(page?.data) ? page.data : [];
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
}

const Time = ({ value }: { value: string | null | undefined }) => (
  <time dateTime={value ?? undefined}>{formatTime(value)}</time>
);

const identifierColumns: Column<Identifier>[] = [
  { header: 'Type', cell: (i) => formatValue(i.type) },
  { header: 'Value', cell: (i) => <span className="break">{formatValue(i.value)}</span> },
  { header: 'Verified', cell: (i) => formatBoolean(i.verified) },
  { header: 'Verified at', cell: (i) => <Time value={i.verified_at} /> },
];

const credentialColumns: Column<Credential>[] = [
  { header: 'Name', cell: (c) => formatValue(c.name) },
  { header: 'Type', cell: (c) => formatValue(c.type) },
  { header: 'Transports', cell: (c) => formatValue(c.transports) },
  { header: 'Backed up', cell: (c) => formatBoolean(c.backed_up) },
  { header: 'Created', cell: (c) => <Time value={c.created_at} /> },
  { header: 'Last used', cell: (c) => <Time value={c.last_used_at} /> },
];

function sessionStatus(s: Session): string {
  if (s.revoked_at) return s.revoke_cause ? `Revoked (${s.revoke_cause})` : 'Revoked';
  const expires = Date.parse(s.expires_at);
  if (!Number.isNaN(expires) && expires < Date.now()) return 'Expired';
  return 'Active';
}

const sessionColumns: Column<Session>[] = [
  { header: 'ID', cell: (s) => <code>{s.id}</code> },
  { header: 'Status', cell: sessionStatus },
  { header: 'Methods (AMR)', cell: (s) => formatValue(s.amr) },
  { header: 'ACR', cell: (s) => formatValue(s.acr) },
  { header: 'Authenticated', cell: (s) => <Time value={s.authenticated_at} /> },
  { header: 'Expires', cell: (s) => <Time value={s.expires_at} /> },
  { header: 'IP address', cell: (s) => formatValue(s.ip_address) },
  { header: 'User agent', cell: (s) => <span className="break">{formatValue(s.user_agent)}</span> },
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

function lockText(identity: Identity): string {
  const lock = identity.lock;
  if (!lock) return 'Not locked';
  return `Locked until ${formatTime(lock.until)}. Cause: ${formatValue(lock.cause)}.`;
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
  const identifiers = identity && Array.isArray(identity.identifiers) ? identity.identifiers : [];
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
              ['Lock', lockText(identity)],
              ['Schema', <code key="schema">{formatValue(identity.schema_id)}</code>],
              ['Created', <Time key="created" value={identity.created_at} />],
              ['Updated', <Time key="updated" value={identity.updated_at} />],
            ]}
          />
          <section aria-labelledby="identifiers-heading">
            <h2 id="identifiers-heading">Identifiers</h2>
            {identifiers.length === 0 ? (
              <p className="empty">No identifiers found.</p>
            ) : (
              <DataTable
                caption="Identifiers"
                columns={identifierColumns}
                items={identifiers}
                rowKey={(i, index) => `${i.type}:${i.value}:${index}`}
              />
            )}
          </section>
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
