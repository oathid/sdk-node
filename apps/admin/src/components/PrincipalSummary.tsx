import type { Role } from '../api/generated/admin-api';
import { t } from '../i18n';
import { usePermissions } from './Permitted';

const ROLE_TEXTS: Record<Role, string> = {
  owner: 'principal.role.owner',
  tenant_admin: 'principal.role.tenantAdmin',
  support_agent: 'principal.role.supportAgent',
  auditor: 'principal.role.auditor',
};

/** The name of a role in the UI locale. An unknown role shows its value from the API. */
export function roleLabel(role: string): string {
  return Object.hasOwn(ROLE_TEXTS, role) ? t(ROLE_TEXTS[role as Role]) : role || '—';
}

/** The name and the role of the API key of the session, for the header. */
export function PrincipalSummary() {
  const { principal } = usePermissions();
  if (!principal) return null;
  const known = Object.hasOwn(ROLE_TEXTS, principal.role);
  return (
    <dl className="principal">
      <div>
        <dt>{t('principal.key')}</dt>
        <dd translate="no">{principal.name || principal.id}</dd>
      </div>
      <div>
        <dt>{t('principal.roleLabel')}</dt>
        <dd translate={known ? undefined : 'no'}>{roleLabel(principal.role)}</dd>
      </div>
    </dl>
  );
}
