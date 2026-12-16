import { useRef } from 'react';
import type { Tagged } from '../api/client';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import { modulesApi } from '../api/modules';
import type { Tenant } from '../api/types';
import { ErrorAlert, Loading, PageHeading, usePageTitle } from '../components/common';
import { SaveActions } from '../components/editing';
import { RadioGroup, TextField } from '../components/fields';
import { Permitted, RouteLink } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { TenantWarnings } from '../components/TenantWarnings';
import { useEditForm } from '../components/useEditForm';
import { t } from '../i18n';
import {
  directoryModule,
  HOOK_FAILURE_POLICIES,
  HOOK_MODES,
  hookMode,
  MIGRATE_HOOK_POINTERS,
  migrateHookFields,
  migrateHookPatch,
  migrateHookValues,
  storedHook,
  timeoutLimits,
  validateMigrateHook,
  type HookMode,
  type MigrateHookValues,
} from '../migrate-hook';

// The page of the hook migrate_credential of a tenant (oathid/sdk-node#107). The hook is an
// HTTPS endpoint with a signing secret, or the directory module of the tenant. The save is one
// JSON Merge Patch of the tenant with If-Match. A role without updateTenant sees the stored hook
// without a form.

/** The stored hook as the read gives it, for the view of a role that cannot change it. */
function readHook(tenant: Tenant): unknown {
  const hooks = tenant.settings?.hooks;
  return hooks && typeof hooks === 'object' && 'migrate_credential' in hooks ? hooks.migrate_credential : null;
}

/** The module of the slot directory, or a notice with a link to the modules page. */
function DirectoryNote({ tenantId, tenant }: { tenantId: string; tenant: Tenant }) {
  const id = directoryModule(tenant);
  if (id) {
    return (
      <p id="mode-directory" className="hint">
        {t('migrateHook.directoryModule')} <code>{id}</code>
      </p>
    );
  }
  return (
    <div id="mode-directory" className="notice notice-warning">
      <p>{t('migrateHook.noDirectoryModule')}</p>
      <p>
        <RouteLink to={{ name: 'modules', tenantId }}>{t('migrateHook.openModules')}</RouteLink>
      </p>
    </div>
  );
}

interface EditorProps {
  tenantId: string;
  resource: TaggedResource<Tenant>;
  initial: Tagged<Tenant>;
}

function MigrateHookEditor({ tenantId, resource, initial }: EditorProps) {
  // The check of the values uses the version that the form edits: its stored hook and its module of the slot directory.
  const baseRef = useRef(initial.data);
  const form = useEditForm<MigrateHookValues, Tenant>({
    initial,
    toValues: migrateHookValues,
    fields: migrateHookFields,
    validate: (values) => validateMigrateHook(values, baseRef.current),
    pointers: MIGRATE_HOOK_POINTERS,
    submit: (values, base) => modulesApi.updateTenant(tenantId, migrateHookPatch(base.data, values), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  baseRef.current = form.base.data;
  const { values, errors } = form;
  const storedUrl = hookMode(storedHook(form.base.data)) === 'url';
  const limits = timeoutLimits();
  return (
    <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="migrate-hook-edit-heading">
      <h2 id="migrate-hook-edit-heading">{t('migrateHook.edit')}</h2>
      <RadioGroup
        id="mode"
        legend={t('migrateHook.mode')}
        value={values.mode}
        options={HOOK_MODES.map((mode) => ({ value: mode, label: t(`migrateHook.mode.${mode}`) }))}
        onChange={(value) => form.set('mode')(value as HookMode)}
        hint={t('migrateHook.modeHint')}
        error={errors.mode}
      />
      {values.mode === 'module' && (
        <>
          <p className="hint">{t('migrateHook.moduleText')}</p>
          <DirectoryNote tenantId={tenantId} tenant={form.base.data} />
        </>
      )}
      {values.mode === 'url' && (
        <>
          <TextField
            id="url"
            label={t('migrateHook.url')}
            value={values.url}
            onChange={form.set('url')}
            required
            hint={t('migrateHook.urlHint')}
            error={errors.url}
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
          />
          <TextField
            id="secret"
            type="password"
            label={storedUrl ? t('migrateHook.secretNew') : t('migrateHook.secret')}
            value={values.secret}
            onChange={form.set('secret')}
            required={!storedUrl}
            hint={storedUrl ? t('migrateHook.secretSetHint') : t('migrateHook.secretHint')}
            error={errors.secret}
            autoComplete="off"
            spellCheck={false}
          />
        </>
      )}
      {values.mode !== 'none' && (
        <>
          <TextField
            id="timeout_ms"
            label={t('migrateHook.timeout')}
            value={values.timeout_ms}
            onChange={form.set('timeout_ms')}
            required
            hint={t('migrateHook.timeoutHint', limits)}
            error={errors.timeout_ms}
            autoComplete="off"
            inputMode="numeric"
          />
          <RadioGroup
            id="failure_policy"
            legend={t('migrateHook.failurePolicy')}
            value={values.failure_policy}
            options={HOOK_FAILURE_POLICIES.map((policy) => ({ value: policy, label: t(`migrateHook.policy.${policy}`) }))}
            onChange={form.set('failure_policy')}
            error={errors.failure_policy}
          />
        </>
      )}
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function MigrateHookPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('migrateHook.title'));
  const resource = useTaggedResource((signal) => modulesApi.getTenant(tenantId, signal), [tenantId]);
  const { state } = resource;
  return (
    <>
      <PageHeading>{t('migrateHook.title')}</PageHeading>
      <p className="lead">{t('migrateHook.lead')}</p>
      {state.status === 'loading' && <Loading>{t('migrateHook.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('migrateHook.error')} />}
      {state.status === 'ok' && (
        <>
          {/* The warnings of the tenant, for example migrate_credential_timing. The read after a save gives the new warnings. */}
          <TenantWarnings tenantId={tenantId} refresh={state.data.etag ?? state.data.data.updated_at} />
          <Permitted
            operation="updateTenant"
            tenantId={tenantId}
            fallback={<ReadOnlyValues id="migrate-hook-values" value={{ migrate_credential: readHook(state.data.data) }} />}
          >
            <MigrateHookEditor tenantId={tenantId} resource={resource} initial={state.data} />
          </Permitted>
        </>
      )}
    </>
  );
}
