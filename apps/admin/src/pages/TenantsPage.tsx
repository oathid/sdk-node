import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Tenant } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink, usePermissions } from '../components/Permitted';
import { formatValue } from '../format';
import { t } from '../i18n';
import { tenantHome, type Permissions } from '../permissions';

/**
 * The columns of the list. The name links to the first page of the tenant that the role can
 * open. A role that sees only the summary fields of a tenant gets the name, the issuer and the ID.
 */
function columns(permissions: Permissions): Column<Tenant>[] {
  const name: Column<Tenant> = {
    header: t('col.name'),
    cell: (item) => {
      const text = item.name || item.id;
      const home = tenantHome(permissions, item.id);
      return home ? (
        <RouteLink to={home} translate="no">
          {text}
        </RouteLink>
      ) : (
        <Data>{text}</Data>
      );
    },
  };
  const issuer: Column<Tenant> = { header: t('col.issuer'), cell: (item) => <Data className="break">{formatValue(item.issuer)}</Data> };
  const id: Column<Tenant> = { header: t('col.id'), cell: (item) => <code>{item.id}</code> };
  if (!permissions.fullTenant) return [name, issuer, id];
  return [
    name,
    { header: t('col.slug'), cell: (item) => <Data>{formatValue(item.slug)}</Data> },
    issuer,
    id,
    { header: t('col.created'), cell: (item) => <Time value={item.created_at} /> },
  ];
}

/**
 * The start page: the tenants that the API key can use. A key without assigned tenants gets
 * all tenants. The button to make a tenant is for the owner only.
 */
export function TenantsPage() {
  usePageTitle(t('tenants.title'));
  const permissions = usePermissions();
  const list = usePagedList<Tenant>((cursor, signal) => api.listTenants({ limit: PAGE_SIZE, cursor }, signal), []);
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('tenants.title')}</PageHeading>
        <ButtonLink to={{ name: 'tenant-new' }}>{t('tenants.create')}</ButtonLink>
      </div>
      <p className="lead">{t('tenants.lead')}</p>
      <PagedTable list={list} caption={t('tenants.caption')} columns={columns(permissions)} rowKey={(item) => item.id} texts="tenants" />
    </>
  );
}
