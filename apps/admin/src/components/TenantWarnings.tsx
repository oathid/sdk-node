import { api } from '../api/client';
import { useLoad } from '../api/hooks';
import { t } from '../i18n';
import { tenantWarnings, warningText } from '../module-config';
import { usePermissions } from './Permitted';

// The warnings of a tenant (oathid/sdk-node#79): the codes of the problems of its
// configuration, for example a password method without a list of breached passwords. Only
// the read of one tenant gives them.

/** A notice with the text and the code of each warning. It shows nothing without warnings. */
export function WarningsNotice({ codes }: { codes: readonly string[] }) {
  if (codes.length === 0) return null;
  return (
    <section aria-labelledby="warnings-heading" className="notice notice-warning">
      <h2 id="warnings-heading">{t('warnings.heading')}</h2>
      <ul>
        {codes.map((code) => (
          <li key={code}>
            {warningText(code)} <code>{code}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Read the tenant, and show its warnings. The notice shows nothing if the role cannot read the
 * tenant or sees only its summary fields. It also shows nothing if the read is not successful:
 * the page of the notice stays usable. A change of `refresh` reads the tenant again, for example
 * after a save.
 */
export function TenantWarnings({ tenantId, refresh }: { tenantId: string; refresh?: string | undefined }) {
  const permissions = usePermissions();
  const allowed = permissions.fullTenant && permissions.can('getTenant', tenantId);
  const state = useLoad((signal) => (allowed ? api.getTenant(tenantId, signal) : Promise.resolve(null)), [tenantId, allowed, refresh]);
  return <WarningsNotice codes={state.status === 'ok' ? tenantWarnings(state.data) : []} />;
}
