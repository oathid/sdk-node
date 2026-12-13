import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Tenant } from '../api/types';
import { ButtonLink, PageHeading, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { formatTime, formatValue } from '../format';
import { routeHref } from '../router';

const columns: Column<Tenant>[] = [
  {
    header: 'Name',
    cell: (t) => <a href={routeHref({ name: 'tenant', tenantId: t.id })}>{t.name || t.id}</a>,
  },
  { header: 'Slug', cell: (t) => formatValue(t.slug) },
  { header: 'Issuer', cell: (t) => <span className="break">{formatValue(t.issuer)}</span> },
  { header: 'ID', cell: (t) => <code>{t.id}</code> },
  { header: 'Created', cell: (t) => <time dateTime={t.created_at}>{formatTime(t.created_at)}</time> },
];

export function TenantsPage() {
  usePageTitle('Tenants');
  const list = usePagedList<Tenant>((cursor, signal) => api.listTenants({ limit: PAGE_SIZE, cursor }, signal), []);
  return (
    <>
      <div className="page-head">
        <PageHeading>Tenants</PageHeading>
        <ButtonLink to={{ name: 'tenant-new' }}>Create tenant</ButtonLink>
      </div>
      <p className="lead">A tenant has its own users, clients and settings.</p>
      <PagedTable list={list} caption="Tenants" columns={columns} rowKey={(t) => t.id} noun="tenants" />
    </>
  );
}
