import { PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import { keysApi } from '../api/keys';
import type { IdentitySchema } from '../api/types';
import { ButtonLink, Data, PageHeading, Time, usePageTitle } from '../components/common';
import { PagedTable, type Column } from '../components/DataTable';
import { RouteLink } from '../components/Permitted';
import { formatValue } from '../format';
import { t } from '../i18n';
import { schemaTraits } from '../keys';

export function SchemasPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('schemas.title'));
  const list = usePagedList<IdentitySchema>(
    (cursor, signal) => keysApi.listSchemas(tenantId, { limit: PAGE_SIZE, cursor }, signal),
    [tenantId],
  );
  const columns: Column<IdentitySchema>[] = [
    {
      header: t('col.name'),
      cell: (s) => (
        <RouteLink to={{ name: 'schema', tenantId, schemaId: s.id }} translate="no" fallback={<Data>{s.name || s.id}</Data>}>
          {s.name || s.id}
        </RouteLink>
      ),
    },
    { header: t('col.id'), cell: (s) => <code>{s.id}</code> },
    { header: t('col.traits'), cell: (s) => <Data>{formatValue(schemaTraits(s.schema).map((trait) => trait.name))}</Data> },
    { header: t('col.created'), cell: (s) => <Time value={s.created_at} /> },
  ];
  return (
    <>
      <div className="page-head">
        <PageHeading>{t('schemas.title')}</PageHeading>
        <ButtonLink to={{ name: 'schema-new', tenantId }}>{t('schemas.create')}</ButtonLink>
      </div>
      <p className="lead">{t('schemas.lead')}</p>
      <PagedTable list={list} caption={t('schemas.caption')} columns={columns} rowKey={(s) => s.id} texts="schemas" scrollable />
    </>
  );
}
