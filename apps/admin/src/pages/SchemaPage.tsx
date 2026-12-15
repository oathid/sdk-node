import { useLoad } from '../api/hooks';
import { keysApi } from '../api/keys';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { JsonTree } from '../components/JsonTree';
import { Permitted, RouteLink } from '../components/Permitted';
import { formatBoolean, formatValue, unknownFields } from '../format';
import { t } from '../i18n';
import { schemaTraits, type Trait } from '../keys';

const KNOWN = ['id', 'name', 'schema', 'created_at'] as const;

const traitColumns = (): Column<Trait>[] => [
  { header: t('col.trait'), cell: (trait) => <code>{trait.name}</code> },
  { header: t('col.type'), cell: (trait) => <Data>{formatValue(trait.type)}</Data> },
  { header: t('col.format'), cell: (trait) => <Data>{formatValue(trait.format)}</Data> },
  { header: t('col.required'), cell: (trait) => formatBoolean(trait.required) },
  { header: t('col.identifier'), cell: (trait) => <Data>{formatValue(trait.identifier)}</Data> },
];

export function SchemaPage({ tenantId, schemaId }: { tenantId: string; schemaId: string }) {
  const state = useLoad((signal) => keysApi.getSchema(tenantId, schemaId, signal), [tenantId, schemaId]);
  const schema = state.status === 'ok' ? state.data : null;
  usePageTitle(schema ? t('schema.pageTitle', { name: schema.name || schema.id }) : t('schema.title'));
  const traits = schema ? schemaTraits(schema.schema) : [];
  return (
    <>
      <PageHeading>{schema ? <Data>{schema.name || schema.id}</Data> : t('schema.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('schema.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('schema.error')} />}
      {schema && (
        <>
          <p className="lead">{t('schema.lead')}</p>
          <Properties
            items={[
              [t('col.id'), <code key="id">{schema.id}</code>],
              [t('col.name'), <Data key="name">{formatValue(schema.name)}</Data>],
              [t('col.created'), <Time key="created" value={schema.created_at} />],
            ]}
          />
          <section aria-labelledby="traits-heading">
            <h2 id="traits-heading">{t('schema.traits')}</h2>
            {traits.length === 0 ? (
              <p className="empty">{t('schema.noTraits')}</p>
            ) : (
              <DataTable caption={t('schema.traitsCaption')} columns={traitColumns()} items={traits} rowKey={(trait) => trait.name} scrollable />
            )}
          </section>
          <section aria-labelledby="schema-json-heading">
            <h2 id="schema-json-heading">{t('schema.json')}</h2>
            <p className="hint">{t('schema.jsonHint')}</p>
            <JsonTree value={schema.schema ?? {}} labelledBy="schema-json-heading" />
            <details className="json-text">
              <summary>{t('schema.jsonText')}</summary>
              <JsonView value={schema.schema ?? {}} />
            </details>
          </section>
          <Permitted operation="createSchema" tenantId={tenantId}>
            <p>
              <RouteLink to={{ name: 'schema-new', tenantId }}>{t('schema.createNew')}</RouteLink>
            </p>
          </Permitted>
          <OtherFields fields={unknownFields(schema, KNOWN)} />
        </>
      )}
    </>
  );
}
