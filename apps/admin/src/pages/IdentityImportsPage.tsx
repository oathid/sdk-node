import { PAGE_SIZE } from '../api/client';
import { connectionsApi } from '../api/connections';
import { usePagedList } from '../api/hooks';
import type { IdentityImport } from '../api/types';
import { ButtonLink, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink } from '../components/Permitted';
import { formatNumber } from '../format';
import { importStateLabel } from '../identity-imports';
import { t } from '../i18n';

const count = (value: unknown) => (typeof value === 'number' ? formatNumber(value) : '—');

export function IdentityImportsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('identityImports.title'));
  const list = usePagedList<IdentityImport>(
    (cursor, signal) => connectionsApi.listIdentityImports(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<IdentityImport>[] = [
    {
      header: t('col.id'),
      cell: (job) => (
        <RouteLink to={{ name: 'identity-import', tenantId, importId: job.id }} translate="no" fallback={<code translate="no">{job.id}</code>}>
          {job.id}
        </RouteLink>
      ),
    },
    { header: t('col.state'), cell: (job) => importStateLabel(job.state) },
    { header: t('col.lines'), cell: (job) => count(job.total) },
    { header: t('col.passed'), cell: (job) => count(job.passed) },
    { header: t('col.failed'), cell: (job) => count(job.failed) },
    { header: t('col.skipped'), cell: (job) => count(job.skipped) },
    { header: t('col.created'), cell: (job) => <Time value={job.created_at} /> },
    { header: t('col.completed'), cell: (job) => <Time value={job.completed_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('identityImports.title')}</PageHeading>
        <ButtonLink to={{ name: 'identity-import-new', tenantId }}>{t('identityImports.start')}</ButtonLink>
      </div>
      <p className="lead">{t('identityImports.lead')}</p>
      <PagedTable
        list={list}
        caption={t('identityImports.caption')}
        columns={columns}
        rowKey={(job) => job.id}
        texts="identityImports"
        scrollable
      />
    </>
  );
}
