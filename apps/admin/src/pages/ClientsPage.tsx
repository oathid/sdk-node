import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Client } from '../api/types';
import { ButtonLink, PageHeading, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { authMethodLabel, formatBoolean, formatTime, formatValue } from '../format';
import { routeHref } from '../router';

export function ClientsPage({ tenantId }: { tenantId: string }) {
  usePageTitle('Clients');
  const list = usePagedList<Client>(
    (cursor, signal) => api.listClients(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<Client>[] = [
    {
      header: 'Name',
      cell: (c) => <a href={routeHref({ name: 'client', tenantId, clientId: c.id })}>{c.name || c.id}</a>,
    },
    { header: 'Type', cell: (c) => formatValue(c.type) },
    { header: 'Authentication', cell: (c) => authMethodLabel(c.token_endpoint_auth_method) },
    { header: 'First party', cell: (c) => formatBoolean(c.first_party) },
    { header: 'ID', cell: (c) => <code>{c.id}</code> },
    { header: 'Created', cell: (c) => <time dateTime={c.created_at}>{formatTime(c.created_at)}</time> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>Clients</PageHeading>
        <ButtonLink to={{ name: 'client-new', tenantId }}>Create client</ButtonLink>
      </div>
      <p className="lead">Clients are the applications that use this tenant to sign in users.</p>
      <PagedTable list={list} caption="Clients" columns={columns} rowKey={(c) => c.id} noun="clients" />
    </>
  );
}
