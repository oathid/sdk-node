import { PAGE_SIZE } from '../api/client';
import { connectionsApi } from '../api/connections';
import { usePagedList } from '../api/hooks';
import type { Connection } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { connectionTypeLabel } from '../components/ConnectionFields';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink } from '../components/Permitted';
import { isPreset, presetLabel } from '../connection-form';
import { formatBoolean } from '../format';
import { t } from '../i18n';

export function ConnectionsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('connections.title'));
  const list = usePagedList<Connection>(
    (cursor, signal) => connectionsApi.listConnections(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<Connection>[] = [
    {
      header: t('col.name'),
      cell: (connection) => (
        <RouteLink
          to={{ name: 'connection', tenantId, connectionId: connection.id }}
          translate="no"
          fallback={<Data>{connection.name || connection.id}</Data>}
        >
          {connection.name || connection.id}
        </RouteLink>
      ),
    },
    { header: t('col.provider'), cell: (connection) => (isPreset(connection.preset) ? presetLabel(connection.preset) : presetLabel('')) },
    { header: t('col.protocol'), cell: (connection) => connectionTypeLabel(connection.type) },
    { header: t('col.enabled'), cell: (connection) => formatBoolean(connection.enabled) },
    { header: t('col.created'), cell: (connection) => <Time value={connection.created_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('connections.title')}</PageHeading>
        <ButtonLink to={{ name: 'connection-new', tenantId }}>{t('connections.create')}</ButtonLink>
      </div>
      <p className="lead">{t('connections.lead')}</p>
      <PagedTable
        list={list}
        caption={t('connections.caption')}
        columns={columns}
        rowKey={(connection) => connection.id}
        texts="connections"
        scrollable
      />
    </>
  );
}
