import type { ApiKey } from '../api/types';
import { t } from '../i18n';
import { hasAllTenants } from '../permissions';

/**
 * The tenants of an API key (oathid/sdk-node#120). An owner key and a key with `["*"]` show
 * "All tenants", never the value "*". A key of a different role with an empty list shows "No tenants".
 */
export function KeyTenants({ apiKey }: { apiKey: Pick<ApiKey, 'role' | 'tenant_ids'> }) {
  if (hasAllTenants(apiKey)) return <>{t('apiKeys.allTenants')}</>;
  const ids = Array.isArray(apiKey.tenant_ids) ? apiKey.tenant_ids : [];
  if (ids.length === 0) return <>{t('apiKeys.noTenants')}</>;
  return (
    <ul className="plain-list">
      {ids.map((id) => (
        <li key={id}>
          <code>{id}</code>
        </li>
      ))}
    </ul>
  );
}
