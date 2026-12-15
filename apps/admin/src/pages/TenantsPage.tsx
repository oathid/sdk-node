import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Tenant } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink, usePermissions } from '../components/Permitted';
import { formatValue } from '../format';
import { t } from '../i18n';
import { TenantPicker } from './TenantPicker';

const columns = (): Column<Tenant>[] => [
  {
    header: t('col.name'),
    cell: (item) => (
      <RouteLink to={{ name: 'tenant', tenantId: item.id }} translate="no" fallback={<Data>{item.name || item.id}</Data>}>
        {item.name || item.id}
      </RouteLink>
    ),
  },
  { header: t('col.slug'), cell: (item) => <Data>{formatValue(item.slug)}</Data> },
  { header: t('col.issuer'), cell: (item) => <Data className="break">{formatValue(item.issuer)}</Data> },
  { header: t('col.id'), cell: (item) => <code>{item.id}</code> },
  { header: t('col.created'), cell: (item) => <Time value={item.created_at} /> },
];

/** The start page. A role that cannot list the tenants gets a choice of the tenant. */
export function TenantsPage() {
  return usePermissions().can('listTenants') ? <TenantList /> : <TenantPicker />;
}

function TenantList() {
  usePageTitle(t('tenants.title'));
  const list = usePagedList<Tenant>((cursor, signal) => api.listTenants({ limit: PAGE_SIZE, cursor }, signal), []);
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('tenants.title')}</PageHeading>
        <ButtonLink to={{ name: 'tenant-new' }}>{t('tenants.create')}</ButtonLink>
      </div>
      <p className="lead">{t('tenants.lead')}</p>
      <PagedTable list={list} caption={t('tenants.caption')} columns={columns()} rowKey={(item) => item.id} texts="tenants" />
    </>
  );
}
