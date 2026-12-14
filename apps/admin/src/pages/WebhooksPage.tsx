import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import type { Webhook } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { RouteLink } from '../components/Permitted';
import { PagedTable, type Column } from '../components/DataTable';
import { formatBoolean, formatNumber } from '../format';
import { t } from '../i18n';

export function WebhooksPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('webhooks.title'));
  const list = usePagedList<Webhook>(
    (cursor, signal) => api.listWebhooks(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<Webhook>[] = [
    {
      header: t('col.url'),
      cell: (hook) => (
        <RouteLink
          to={{ name: 'webhook', tenantId, webhookId: hook.id }}
          translate="no"
          className="break"
          fallback={<Data className="break">{hook.url || hook.id}</Data>}
        >
          {hook.url || hook.id}
        </RouteLink>
      ),
    },
    { header: t('col.description'), cell: (hook) => <Data>{hook.description || '—'}</Data> },
    {
      header: t('col.eventTypes'),
      cell: (hook) => t('webhooks.eventCount', { count: formatNumber(Array.isArray(hook.event_types) ? hook.event_types.length : 0) }),
    },
    { header: t('col.enabled'), cell: (hook) => formatBoolean(hook.enabled) },
    { header: t('col.created'), cell: (hook) => <Time value={hook.created_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('webhooks.title')}</PageHeading>
        <ButtonLink to={{ name: 'webhook-new', tenantId }}>{t('webhooks.create')}</ButtonLink>
      </div>
      <p className="lead">{t('webhooks.lead')}</p>
      <PagedTable list={list} caption={t('webhooks.caption')} columns={columns} rowKey={(hook) => hook.id} texts="webhooks" scrollable />
    </>
  );
}
