import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import { isFullTenant, type TenantRead } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink } from '../components/Permitted';
import { formatValue } from '../format';
import { t } from '../i18n';

/**
 * The columns of the list. A TenantSummary (role support_agent, oathid/sdk-node#114) has no
 * times, thus the list shows the column of the creation time only if each tenant is a full Tenant.
 */
function columns(full: boolean): Column<TenantRead>[] {
  const summary: Column<TenantRead>[] = [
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
  ];
  if (!full) return summary;
  return [
    ...summary,
    { header: t('col.created'), cell: (item) => (isFullTenant(item) ? <Time value={item.created_at} /> : null) },
  ];
}

/**
 * The start page: the tenants that the API key can use. A key without assigned tenants gets
 * all tenants. The button to make a tenant is for the owner only.
 */
export function TenantsPage() {
  usePageTitle(t('tenants.title'));
  const list = usePagedList<TenantRead>((cursor, signal) => api.listTenants({ limit: PAGE_SIZE, cursor }, signal), []);
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('tenants.title')}</PageHeading>
        <ButtonLink to={{ name: 'tenant-new' }}>{t('tenants.create')}</ButtonLink>
      </div>
      <p className="lead">{t('tenants.lead')}</p>
      <PagedTable
        list={list}
        caption={t('tenants.caption')}
        columns={columns(list.items.every(isFullTenant))}
        rowKey={(item) => item.id}
        texts="tenants"
        scrollable
      />
    </>
  );
}
