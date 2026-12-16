import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Client } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink } from '../components/Permitted';
import { authMethodLabel, formatBoolean, formatValue } from '../format';
import { t } from '../i18n';

export function ClientsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('clients.title'));
  const list = usePagedList<Client>(
    (cursor, signal) => api.listClients(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<Client>[] = [
    {
      header: t('col.name'),
      cell: (c) => (
        <RouteLink to={{ name: 'client', tenantId, clientId: c.id }} translate="no" fallback={<Data>{c.name || c.id}</Data>}>
          {c.name || c.id}
        </RouteLink>
      ),
    },
    { header: t('col.type'), cell: (c) => <Data>{formatValue(c.type)}</Data> },
    { header: t('col.authentication'), cell: (c) => authMethodLabel(c.token_endpoint_auth_method) },
    { header: t('col.firstParty'), cell: (c) => formatBoolean(c.first_party) },
    { header: t('col.id'), cell: (c) => <code>{c.id}</code> },
    { header: t('col.created'), cell: (c) => <Time value={c.created_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('clients.title')}</PageHeading>
        <ButtonLink to={{ name: 'client-new', tenantId }}>{t('clients.create')}</ButtonLink>
      </div>
      <p className="lead">{t('clients.lead')}</p>
      <PagedTable list={list} caption={t('clients.caption')} columns={columns} rowKey={(c) => c.id} texts="clients" scrollable />
    </>
  );
}
