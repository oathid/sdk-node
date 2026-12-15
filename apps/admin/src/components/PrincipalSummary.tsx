import { ROLES } from '../api/generated/admin-roles';
import { t } from '../i18n';
import { roleLabel } from '../keys';
import { usePermissions } from './Permitted';

/** The name and the role of the API key of the session, for the header. */
export function PrincipalSummary() {
  const { principal } = usePermissions();
  if (!principal) return null;
  // An unknown role shows its value from the API: it is not a text of the app.
  const known = (ROLES as readonly string[]).includes(principal.role);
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
