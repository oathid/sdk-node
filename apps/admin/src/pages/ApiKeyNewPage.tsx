import { api, PAGE_SIZE } from '../api/client';
import { usePagedList } from '../api/hooks';
import { keysApi } from '../api/keys';
import type { ApiKeyWithSecret, TenantRead } from '../api/types';
import { Data, ErrorAlert, Loading, PageHeading, Properties, usePageTitle } from '../components/common';
import { CopyButton } from '../components/CopyButton';
import { describedBy, SelectField, TextField } from '../components/fields';
import { FormError } from '../components/FormError';
import { KeyTenants } from '../components/KeyTenants';
import { useCreateForm } from '../components/useCreateForm';
import { RouteLink } from '../components/Permitted';
import { t } from '../i18n';
import { roleHint, roleLabel, ROLES, tenantErrorField, tenantErrorTexts, toApiKeyRequest, type ApiKeyValues } from '../keys';

interface TenantChoicesProps {
  selected: string[];
  onChange: (selected: string[]) => void;
  error: string | undefined;
}

/** The checkboxes of the tenants of a key. The first checkbox has the ID "tenant_ids". */
function TenantChoices({ selected, onChange, error }: TenantChoicesProps) {
  const list = usePagedList<TenantRead>((cursor, signal) => api.listTenants({ limit: PAGE_SIZE, cursor }, signal), []);
  const id = 'tenant_ids';
  function toggle(tenantId: string, checked: boolean): void {
    onChange(checked ? [...selected, tenantId] : selected.filter((s) => s !== tenantId));
  }
  return (
    <fieldset className={error ? 'field field-checkboxes field-invalid' : 'field field-checkboxes'} aria-describedby={describedBy(id, undefined, error)}>
      <legend>
        {t('apiKeyNew.tenantsLegend')}
        <span className="required">{t('field.required')}</span>
      </legend>
      {error && (
        <p id={`${id}-error`} className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
      {list.status === 'loading' && <Loading>{t('list.tenants.loading')}</Loading>}
      {list.status === 'error' && list.error && <ErrorAlert error={list.error} heading={t('list.tenants.error')} />}
      {list.status === 'ok' && list.items.length === 0 && <p className="empty">{t('list.tenants.empty')}</p>}
      {list.items.map((tenant, index) => {
        const inputId = index === 0 ? id : `tenant-${index}`;
        return (
          <div className="field-checkbox" key={tenant.id}>
            <input
              id={inputId}
              type="checkbox"
              name="tenant_ids"
              value={tenant.id}
              checked={selected.includes(tenant.id)}
              onChange={(e) => toggle(tenant.id, e.target.checked)}
              aria-invalid={error ? true : undefined}
            />
            <label htmlFor={inputId}>
              <Data>{tenant.name || tenant.id}</Data> <code>{tenant.id}</code>
            </label>
          </div>
        );
      })}
      {list.hasMore && (
        <button type="button" className="button button-secondary" onClick={list.loadMore} disabled={list.loadingMore}>
          {list.loadingMore ? t('common.loadingMore') : t('list.tenants.loadMore')}
        </button>
      )}
      {list.moreError && <ErrorAlert error={list.moreError} heading={t('list.tenants.moreError')} />}
    </fieldset>
  );
}

/**
 * Show the new key one time. The key stays in the memory of this page only. The app
 * never puts it in storage, in the URL or in a log.
 */
function KeyPanel({ secret }: { secret: string }) {
  return (
    <div className="secret">
      <p>
        <strong>{t('apiKeyNew.keyCopyNow')}</strong> {t('apiKeyNew.keyOnce')}
      </p>
      <p className="secret-value">
        <code id="api-key-value" translate="no">
          {secret}
        </code>
      </p>
      <CopyButton
        text={secret}
        label={t('apiKeyNew.keyCopy')}
        copiedText={t('apiKeyNew.keyCopied')}
        notCopiedText={t('apiKeyNew.keyNotCopied')}
      />
    </div>
  );
}

export function ApiKeyNewPage() {
  usePageTitle(t('apiKeyNew.title'));
  const tenantTexts = tenantErrorTexts();
  const form = useCreateForm<ApiKeyValues, ApiKeyWithSecret>({
    // The default role gives the least access.
    initial: { name: '', role: 'auditor', access: 'all', tenant_ids: [] },
    fields: ['name', 'role', 'access', 'tenant_ids'],
    validate: (v) => ({
      ...(v.name.trim() === '' ? { name: t('apiKeyNew.error.nameMissing') } : {}),
      ...(v.role !== 'owner' && v.access === 'selected' && v.tenant_ids.length === 0
        ? { tenant_ids: t('apiKeyNew.error.tenantsMissing') }
        : {}),
    }),
    // An error of the API on tenant_ids goes to a field that the form shows (tenantErrorField).
    pointers: (v) => ({ name: 'name', role: 'role', tenant_ids: tenantErrorField(v) }),
    fieldTexts: { access: tenantTexts, tenant_ids: tenantTexts },
    submit: (v, key) => keysApi.createApiKey(toApiKeyRequest(v), key),
  });
  const created = form.result;
  const showAccess = form.values.role !== 'owner';
  const showTenants = showAccess && form.values.access === 'selected';

  return (
    <>
      <PageHeading>{t('apiKeyNew.title')}</PageHeading>
      {created ? (
        <section aria-labelledby="created-heading" className="panel panel-success">
          <h2 id="created-heading" tabIndex={-1}>
            {t('apiKeyNew.created')}
          </h2>
          <Properties
            items={[
              [t('col.id'), <code key="id">{created.id}</code>],
              [t('col.name'), <Data key="name">{created.name || '—'}</Data>],
              [t('col.role'), roleLabel(created.role)],
              [t('col.tenants'), <KeyTenants key="tenants" apiKey={created} />],
            ]}
          />
          {typeof created.key === 'string' && created.key !== '' && <KeyPanel secret={created.key} />}
          <div className="form-actions">
            <RouteLink className="button button-primary" to={{ name: 'api-keys' }}>
              {t('apiKeyNew.back')}
            </RouteLink>
            <button type="button" className="button button-secondary" onClick={form.reset}>
              {t('apiKeyNew.another')}
            </button>
          </div>
        </section>
      ) : (
        <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="api-key-form-heading">
          <h2 id="api-key-form-heading" className="visually-hidden">
            {t('apiKeyNew.formHeading')}
          </h2>
          <TextField
            id="name"
            label={t('col.name')}
            value={form.values.name}
            onChange={form.set('name')}
            required
            hint={t('apiKeyNew.nameHint')}
            error={form.errors.name}
            autoComplete="off"
          />
          <SelectField
            id="role"
            label={t('col.role')}
            value={form.values.role}
            onChange={(value) => form.set('role')(ROLES.find((role) => role === value) ?? 'auditor')}
            options={ROLES.map((role) => ({ value: role, label: roleLabel(role) }))}
            required
            hint={roleHint(form.values.role)}
            error={form.errors.role}
          />
          {showAccess && (
            <SelectField
              id="access"
              label={t('apiKeyNew.accessLabel')}
              value={form.values.access}
              onChange={(value) => form.set('access')(value === 'selected' ? 'selected' : 'all')}
              options={[
                { value: 'all', label: t('apiKeyNew.accessAll') },
                { value: 'selected', label: t('apiKeyNew.accessSelected') },
              ]}
              hint={t('apiKeyNew.accessHint')}
              error={form.errors.access}
            />
          )}
          {showTenants && (
            <TenantChoices selected={form.values.tenant_ids} onChange={form.set('tenant_ids')} error={form.errors.tenant_ids} />
          )}
          <FormError error={form.apiError} unmatched={form.unmatched} />
          <div className="form-actions">
            <button type="submit" className="button button-primary" disabled={form.busy}>
              {form.busy ? t('apiKeyNew.busy') : t('apiKeyNew.submit')}
            </button>
            <RouteLink className="button button-secondary" to={{ name: 'api-keys' }}>
              {t('common.cancel')}
            </RouteLink>
          </div>
        </form>
      )}
    </>
  );
}
