import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { FLOW_TYPES, type FlowDefinition, type FlowType } from '../api/types';
import { ErrorAlert, Loading, PageHeading, Time, usePageTitle } from '../components/common';
import { DataTable, type Column } from '../components/DataTable';
import { flowTypeLabel, methodLabel } from '../flow-definitions';
import { formatBoolean } from '../format';
import { RouteLink } from '../components/Permitted';
import { TenantWarnings } from '../components/TenantWarnings';
import { t } from '../i18n';

interface Row {
  type: FlowType;
  definition: FlowDefinition | null;
}

/** Load the definition of each flow type. A flow type that the server does not have shows no values. */
async function loadAll(tenantId: string, signal: AbortSignal): Promise<Row[]> {
  const results = await Promise.allSettled(FLOW_TYPES.map((type) => api.getFlowDefinition(tenantId, type, signal)));
  const rejected = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
  // If no read is successful, show the first error. Else show the rows that the server has.
  if (rejected && results.every((r) => r.status === 'rejected')) throw rejected.reason;
  return FLOW_TYPES.map((type, i) => {
    const result = results[i]!;
    return { type, definition: result.status === 'fulfilled' ? result.value.data : null };
  });
}

export function FlowDefinitionsPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('flowDefinitions.title'));
  const state = useLoad((signal) => loadAll(tenantId, signal), [tenantId]);
  const columns: Column<Row>[] = [
    {
      header: t('col.flowType'),
      cell: (row) => (
        <RouteLink to={{ name: 'flow-definition', tenantId, flowType: row.type }} fallback={flowTypeLabel(row.type)}>
          {flowTypeLabel(row.type)}
        </RouteLink>
      ),
    },
    { header: t('col.enabled'), cell: (row) => (row.definition ? formatBoolean(row.definition.enabled) : t('flowDefinitions.notLoaded')) },
    {
      header: t('col.methods'),
      cell: (row) => (row.definition?.methods?.length ? row.definition.methods.map(methodLabel).join(', ') : '—'),
    },
    { header: t('col.updated'), cell: (row) => <Time value={row.definition?.updated_at} /> },
  ];
  return (
    <>
      <PageHeading>{t('flowDefinitions.title')}</PageHeading>
      <p className="lead">{t('flowDefinitions.lead')}</p>
      {/* The warnings of the tenant (oathid/sdk-node#79). */}
      <TenantWarnings tenantId={tenantId} />
      {state.status === 'loading' && <Loading>{t('flowDefinitions.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('flowDefinitions.error')} />}
      {state.status === 'ok' && (
        <DataTable caption={t('flowDefinitions.caption')} columns={columns} items={state.data} rowKey={(row) => row.type} scrollable />
      )}
    </>
  );
}
