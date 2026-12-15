import { useRef, useState, type FormEvent } from 'react';
import { PageHeading, usePageTitle } from '../components/common';
import { TextField } from '../components/fields';
import { usePermissions } from '../components/Permitted';
import { t } from '../i18n';
import { tenantHome } from '../permissions';
import { navigate, routeHref } from '../router';

/**
 * The start page for a role that cannot list the tenants, for example `support_agent`.
 * With assigned tenants, the page shows a link to each tenant. Without assigned tenants,
 * the key has access to all tenants: the page shows a form for the ID of a tenant.
 */
export function TenantPicker() {
  usePageTitle(t('tenants.title'));
  const permissions = usePermissions();
  const assigned = permissions.principal?.tenant_ids ?? [];
  return (
    <>
      <PageHeading>{t('tenants.title')}</PageHeading>
      {assigned.length > 0 ? (
        <>
          <p className="lead">{t('tenantPicker.assigned')}</p>
          <ul className="link-list" aria-label={t('tenantPicker.listLabel')}>
            {assigned.map((tenantId) => {
              const home = tenantHome(permissions, tenantId);
              return (
                <li key={tenantId}>
                  {home ? (
                    <a href={routeHref(home)}>
                      <code>{tenantId}</code>
                    </a>
                  ) : (
                    <code>{tenantId}</code>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <TenantIdForm />
      )}
    </>
  );
}

function TenantIdForm() {
  const permissions = usePermissions();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | undefined>();
  const inputRef = useRef<HTMLInputElement>(null);

  function open(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const tenantId = value.trim();
    const home = tenantId ? tenantHome(permissions, tenantId) : null;
    if (!home) {
      setError(tenantId ? t('tenantPicker.noPage') : t('tenantPicker.idMissing'));
      inputRef.current?.focus();
      return;
    }
    navigate(home);
  }

  return (
    <>
      <p className="lead">{t('tenantPicker.lead')}</p>
      <form className="form" onSubmit={open} noValidate aria-label={t('tenantPicker.formLabel')}>
        <TextField
          id="tenant-id"
          label={t('tenantPicker.idLabel')}
          value={value}
          onChange={setValue}
          required
          hint={t('tenantPicker.idHint')}
          error={error}
          autoComplete="off"
          spellCheck={false}
          inputRef={inputRef}
        />
        <div className="form-actions">
          <button type="submit" className="button button-primary">
            {t('tenantPicker.submit')}
          </button>
        </div>
      </form>
    </>
  );
}
