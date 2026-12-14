import { AdminApiError, api } from '../api/client';
import { useLoad, type LoadState } from '../api/hooks';
import type { Credential, Identifier, Identity, ListResponse, Session } from '../api/types';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { usePermissions } from '../components/Permitted';
import { formatBoolean, formatTime, formatValue, identityLabel, unknownFields } from '../format';
import { t } from '../i18n';

const KNOWN = ['id', 'schema_id', 'state', 'traits', 'identifiers', 'lock', 'created_at', 'updated_at'] as const;

// A 404 means that the API does not have this list. Then the page shows nothing.
// The page also shows nothing if the role cannot read the list (permitted is false).
async function optionalList<T>(permitted: boolean, load: () => Promise<ListResponse<T>>): Promise<T[] | null> {
  if (!permitted) return null;
  try {
    const page = await load();
    return Array.isArray(page?.data) ? page.data : [];
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
}

const identifierColumns = (): Column<Identifier>[] => [
  { header: t('col.type'), cell: (i) => <Data>{formatValue(i.type)}</Data> },
  { header: t('col.value'), cell: (i) => <Data className="break">{formatValue(i.value)}</Data> },
  { header: t('col.verified'), cell: (i) => formatBoolean(i.verified) },
  { header: t('col.verifiedAt'), cell: (i) => <Time value={i.verified_at} /> },
];

const credentialColumns = (): Column<Credential>[] => [
  { header: t('col.name'), cell: (c) => <Data>{formatValue(c.name)}</Data> },
  { header: t('col.type'), cell: (c) => <Data>{formatValue(c.type)}</Data> },
  { header: t('col.transports'), cell: (c) => <Data>{formatValue(c.transports)}</Data> },
  { header: t('col.backedUp'), cell: (c) => formatBoolean(c.backed_up) },
  { header: t('col.created'), cell: (c) => <Time value={c.created_at} /> },
  { header: t('col.lastUsed'), cell: (c) => <Time value={c.last_used_at} /> },
];

function sessionStatus(s: Session): string {
  if (s.revoked_at) return s.revoke_cause ? t('session.revokedCause', { cause: s.revoke_cause }) : t('session.revoked');
  const expires = Date.parse(s.expires_at);
  if (!Number.isNaN(expires) && expires < Date.now()) return t('session.expired');
  return t('session.active');
}

const sessionColumns = (): Column<Session>[] => [
  { header: t('col.id'), cell: (s) => <code>{s.id}</code> },
  { header: t('col.status'), cell: sessionStatus },
  { header: t('col.amr'), cell: (s) => <Data>{formatValue(s.amr)}</Data> },
  { header: t('col.acr'), cell: (s) => <Data>{formatValue(s.acr)}</Data> },
  { header: t('col.authenticated'), cell: (s) => <Time value={s.authenticated_at} /> },
  { header: t('col.expires'), cell: (s) => <Time value={s.expires_at} /> },
  { header: t('col.ipAddress'), cell: (s) => <Data>{formatValue(s.ip_address)}</Data> },
  { header: t('col.userAgent'), cell: (s) => <Data className="break">{formatValue(s.user_agent)}</Data> },
];

interface SubListProps<T> {
  id: string;
  title: string;
  /** The key group of the texts, for example "identity.credentials". */
  texts: string;
  state: LoadState<T[] | null>;
  columns: Column<T>[];
}

function SubList<T>({ id, title, texts, state, columns }: SubListProps<T>) {
  if (state.status === 'ok' && state.data === null) return null;
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>{title}</h2>
      {state.status === 'loading' && <Loading>{t(`${texts}.loading`)}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t(`${texts}.error`)} />}
      {state.status === 'ok' && state.data && state.data.length === 0 && <p className="empty">{t(`${texts}.empty`)}</p>}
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
  if (!lock) return t('identity.notLocked');
  return t('identity.lockedUntilCause', { time: formatTime(lock.until), cause: formatValue(lock.cause) });
}

export function IdentityPage({ tenantId, identityId }: { tenantId: string; identityId: string }) {
  const { can } = usePermissions();
  const state = useLoad((signal) => api.getIdentity(tenantId, identityId, signal), [tenantId, identityId]);
  const credentials = useLoad(
    (signal) => optionalList(can('listCredentials', tenantId), () => api.listCredentials(tenantId, identityId, signal)),
    [tenantId, identityId],
  );
  const sessions = useLoad(
    (signal) => optionalList(can('listIdentitySessions', tenantId), () => api.listSessions(tenantId, identityId, signal)),
    [tenantId, identityId],
  );
  const identity = state.status === 'ok' ? state.data : null;
  usePageTitle(identity ? t('identity.pageTitle', { name: identityLabel(identity) }) : t('identity.title'));
  const identifiers = identity && Array.isArray(identity.identifiers) ? identity.identifiers : [];
  return (
    <>
      <PageHeading>{identity ? <Data>{identityLabel(identity)}</Data> : t('identity.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('identity.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('identity.error')} />}
      {identity && (
        <>
          <p className="lead">{t('identity.lead')}</p>
          <Properties
            items={[
              [t('col.id'), <code key="id">{identity.id}</code>],
              [t('col.state'), <Data key="state">{formatValue(identity.state)}</Data>],
              [t('col.lock'), lockText(identity)],
              [t('col.schema'), <code key="schema">{formatValue(identity.schema_id)}</code>],
              [t('col.created'), <Time key="created" value={identity.created_at} />],
              [t('col.updated'), <Time key="updated" value={identity.updated_at} />],
            ]}
          />
          <section aria-labelledby="identifiers-heading">
            <h2 id="identifiers-heading">{t('identity.identifiers')}</h2>
            {identifiers.length === 0 ? (
              <p className="empty">{t('identity.noIdentifiers')}</p>
            ) : (
              <DataTable
                caption={t('identity.identifiers')}
                columns={identifierColumns()}
                items={identifiers}
                rowKey={(i, index) => `${i.type}:${i.value}:${index}`}
              />
            )}
          </section>
          <section aria-labelledby="traits-heading">
            <h2 id="traits-heading">{t('identity.traits')}</h2>
            <JsonView value={identity.traits ?? {}} />
          </section>
          <SubList
            id="credentials"
            title={t('identity.credentials')}
            texts="identity.credentials"
            state={credentials}
            columns={credentialColumns()}
          />
          <SubList
            id="sessions"
            title={t('identity.sessions')}
            texts="identity.sessions"
            state={sessions}
            columns={sessionColumns()}
          />
          <OtherFields fields={unknownFields(identity, KNOWN)} />
        </>
      )}
    </>
  );
}
