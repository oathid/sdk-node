import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { ErrorAlert, JsonView, Loading, OtherFields, PageHeading, Properties, usePageTitle } from '../components/common';
import { formatTime, formatValue, unknownFields } from '../format';
import { routeHref } from '../router';

const KNOWN = ['id', 'slug', 'name', 'domain', 'issuer', 'ui_url', 'settings', 'created_at', 'updated_at'] as const;

export function TenantPage({ tenantId }: { tenantId: string }) {
  const state = useLoad((signal) => api.getTenant(tenantId, signal), [tenantId]);
  const tenant = state.status === 'ok' ? state.data : null;
  usePageTitle(tenant ? `Tenant ${tenant.name || tenant.id}` : 'Tenant');
  return (
    <>
      <PageHeading>{tenant ? tenant.name || tenant.id : 'Tenant'}</PageHeading>
      {state.status === 'loading' && <Loading>Loading the tenant.</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading="Cannot load the tenant." />}
      {tenant && (
        <>
          <p className="lead">Tenant details.</p>
          <Properties
            items={[
              ['ID', <code key="id">{tenant.id}</code>],
              ['Name', formatValue(tenant.name)],
              ['Slug', formatValue(tenant.slug)],
              ['Domain', formatValue(tenant.domain)],
              ['Issuer', <span key="issuer" className="break">{formatValue(tenant.issuer)}</span>],
              ['UI URL', <span key="ui" className="break">{formatValue(tenant.ui_url)}</span>],
              ['Created', <time key="created" dateTime={tenant.created_at}>{formatTime(tenant.created_at)}</time>],
              ['Updated', <time key="updated" dateTime={tenant.updated_at}>{formatTime(tenant.updated_at)}</time>],
            ]}
          />
          <section aria-labelledby="settings-heading">
            <h2 id="settings-heading">Settings</h2>
            <JsonView value={tenant.settings ?? {}} />
          </section>
          <section aria-labelledby="tenant-sections-heading">
            <h2 id="tenant-sections-heading">Manage this tenant</h2>
            <ul className="link-list">
              <li>
                <a href={routeHref({ name: 'clients', tenantId })}>Clients</a>
              </li>
              <li>
                <a href={routeHref({ name: 'identities', tenantId })}>Identities</a>
              </li>
              <li>
                <a href={routeHref({ name: 'audit-events', tenantId })}>Audit events</a>
              </li>
            </ul>
          </section>
          <OtherFields fields={unknownFields(tenant, KNOWN)} />
        </>
      )}
    </>
  );
}
