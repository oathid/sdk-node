import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { isFullTenant, type Tenant, type TenantSummary } from '../api/types';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { formatValue, unknownFields } from '../format';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';
// The warnings of the tenant (oathid/sdk-node#79).
import { WarningsNotice } from '../components/TenantWarnings';
import { tenantWarnings } from '../module-config';

const KNOWN = ['id', 'slug', 'name', 'domain', 'issuer', 'ui_url', 'settings', 'created_at', 'updated_at', 'warnings'] as const;

export function TenantPage({ tenantId }: { tenantId: string }) {
  const state = useLoad((signal) => api.getTenant(tenantId, signal), [tenantId]);
  const tenant = state.status === 'ok' ? state.data : null;
  usePageTitle(tenant ? t('tenant.pageTitle', { name: tenant.name || tenant.id }) : t('tenant.title'));
  return (
    <>
      <PageHeading>{tenant ? <Data>{tenant.name || tenant.id}</Data> : t('tenant.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('tenant.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('tenant.error')} />}
      {/* The role support_agent gets a TenantSummary (oathid/sdk-node#114). The page shows only its fields. */}
      {tenant && (isFullTenant(tenant) ? <FullTenant tenantId={tenantId} tenant={tenant} /> : <Summary tenantId={tenantId} tenant={tenant} />)}
    </>
  );
}

/** The full tenant: its fields, its warnings, its `settings` and the fields that the app does not know. */
function FullTenant({ tenantId, tenant }: { tenantId: string; tenant: Tenant }) {
  return (
    <>
      <p className="lead">{t('tenant.lead')}</p>
      <WarningsNotice codes={tenantWarnings(tenant)} />
      <Properties
        items={[
          [t('col.id'), <code key="id">{tenant.id}</code>],
          [t('col.name'), <Data key="name" className="break">{formatValue(tenant.name)}</Data>],
          [t('col.slug'), <Data key="slug" className="break">{formatValue(tenant.slug)}</Data>],
          [t('col.domain'), <Data key="domain" className="break">{formatValue(tenant.domain)}</Data>],
          [t('col.issuer'), <Data key="issuer" className="break">{formatValue(tenant.issuer)}</Data>],
          [t('col.uiUrl'), <Data key="ui" className="break">{formatValue(tenant.ui_url)}</Data>],
          [t('col.created'), <Time key="created" value={tenant.created_at} />],
          [t('col.updated'), <Time key="updated" value={tenant.updated_at} />],
        ]}
      />
      <section aria-labelledby="settings-heading">
        <h2 id="settings-heading">{t('tenant.settings')}</h2>
        <JsonView value={tenant.settings ?? {}} />
      </section>
      <ManageLinks tenantId={tenantId} />
      <OtherFields fields={unknownFields(tenant, KNOWN)} />
    </>
  );
}

/** The summary of a tenant: only the ID, the slug, the name, the issuer and the UI URL. No action changes the tenant. */
function Summary({ tenantId, tenant }: { tenantId: string; tenant: TenantSummary }) {
  return (
    <>
      <p className="lead">{t('tenant.summaryLead')}</p>
      <Properties
        items={[
          [t('col.id'), <code key="id">{tenant.id}</code>],
          [t('col.name'), <Data key="name" className="break">{formatValue(tenant.name)}</Data>],
          [t('col.slug'), <Data key="slug" className="break">{formatValue(tenant.slug)}</Data>],
          [t('col.issuer'), <Data key="issuer" className="break">{formatValue(tenant.issuer)}</Data>],
          [t('col.uiUrl'), <Data key="ui" className="break">{formatValue(tenant.ui_url)}</Data>],
        ]}
      />
      <ManageLinks tenantId={tenantId} />
    </>
  );
}

/** The links to the pages of the tenant of the route. A link to a page that the role cannot open renders nothing. */
function ManageLinks({ tenantId }: { tenantId: string }) {
  return (
    <section aria-labelledby="tenant-sections-heading">
      <h2 id="tenant-sections-heading">{t('tenant.manage')}</h2>
      <ul className="link-list">
        <li>
          <RouteLink to={{ name: 'clients', tenantId }}>{t('nav.clients')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'identities', tenantId }}>{t('nav.identities')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'audit-events', tenantId }}>{t('nav.auditEvents')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'schemas', tenantId }}>{t('nav.schemas')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'signing-keys', tenantId }}>{t('nav.signingKeys')}</RouteLink>
        </li>
        {/* The configuration resources (oathid/sdk-node#14, part A). */}
        <li>
          <RouteLink to={{ name: 'themes', tenantId }}>{t('nav.themes')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'risk-policy', tenantId }}>{t('nav.riskPolicy')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'flow-definitions', tenantId }}>{t('nav.flowDefinitions')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'webhooks', tenantId }}>{t('nav.webhooks')}</RouteLink>
        </li>
        {/* Connections and identity imports (oathid/sdk-node#15). */}
        <li>
          <RouteLink to={{ name: 'connections', tenantId }}>{t('nav.connections')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'identity-imports', tenantId }}>{t('nav.identityImports')}</RouteLink>
        </li>
        {/* Module configuration and tenant secrets (oathid/sdk-node#79). */}
        <li>
          <RouteLink to={{ name: 'modules', tenantId }}>{t('nav.modules')}</RouteLink>
        </li>
        <li>
          <RouteLink to={{ name: 'secrets', tenantId }}>{t('nav.secrets')}</RouteLink>
        </li>
        {/* The hook migrate_credential (oathid/sdk-node#107). */}
        <li>
          <RouteLink to={{ name: 'migrate-hook', tenantId }}>{t('nav.migrateHook')}</RouteLink>
        </li>
      </ul>
    </section>
  );
}
