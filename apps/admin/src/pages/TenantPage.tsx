import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { Data, ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { formatValue, unknownFields } from '../format';
import { t } from '../i18n';
import { routeHref } from '../router';

const KNOWN = ['id', 'slug', 'name', 'domain', 'issuer', 'ui_url', 'settings', 'created_at', 'updated_at'] as const;

export function TenantPage({ tenantId }: { tenantId: string }) {
  const state = useLoad((signal) => api.getTenant(tenantId, signal), [tenantId]);
  const tenant = state.status === 'ok' ? state.data : null;
  usePageTitle(tenant ? t('tenant.pageTitle', { name: tenant.name || tenant.id }) : t('tenant.title'));
  return (
    <>
      <PageHeading>{tenant ? <Data>{tenant.name || tenant.id}</Data> : t('tenant.title')}</PageHeading>
      {state.status === 'loading' && <Loading>{t('tenant.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('tenant.error')} />}
      {tenant && (
        <>
          <p className="lead">{t('tenant.lead')}</p>
          <Properties
            items={[
              [t('col.id'), <code key="id">{tenant.id}</code>],
              [t('col.name'), <Data key="name">{formatValue(tenant.name)}</Data>],
              [t('col.slug'), <Data key="slug">{formatValue(tenant.slug)}</Data>],
              [t('col.domain'), <Data key="domain">{formatValue(tenant.domain)}</Data>],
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
          <section aria-labelledby="tenant-sections-heading">
            <h2 id="tenant-sections-heading">{t('tenant.manage')}</h2>
            <ul className="link-list">
              <li>
                <a href={routeHref({ name: 'clients', tenantId })}>{t('nav.clients')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'identities', tenantId })}>{t('nav.identities')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'audit-events', tenantId })}>{t('nav.auditEvents')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'schemas', tenantId })}>{t('nav.schemas')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'signing-keys', tenantId })}>{t('nav.signingKeys')}</a>
              </li>
              {/* The configuration resources (oathid/sdk-node#14, part A). */}
              <li>
                <a href={routeHref({ name: 'themes', tenantId })}>{t('nav.themes')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'risk-policy', tenantId })}>{t('nav.riskPolicy')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'flow-definitions', tenantId })}>{t('nav.flowDefinitions')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'webhooks', tenantId })}>{t('nav.webhooks')}</a>
              </li>
              {/* Connections and identity imports (oathid/sdk-node#15). */}
              <li>
                <a href={routeHref({ name: 'connections', tenantId })}>{t('nav.connections')}</a>
              </li>
              <li>
                <a href={routeHref({ name: 'identity-imports', tenantId })}>{t('nav.identityImports')}</a>
              </li>
            </ul>
          </section>
          <OtherFields fields={unknownFields(tenant, KNOWN)} />
        </>
      )}
    </>
  );
}
