import { useMemo } from 'react';
import type { AdminApiError, Tagged } from '../api/client';
import { useLoad, useTaggedResource, type TaggedResource } from '../api/hooks';
import { listSecretNames, modulesApi } from '../api/modules';
import type { Module, Tenant } from '../api/types';
import { ErrorAlert, Loading, PageHeading, usePageTitle } from '../components/common';
import { SaveActions } from '../components/editing';
import { SelectField } from '../components/fields';
import { Permitted, RouteLink, usePermissions } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { SchemaFieldInput } from '../components/SchemaFields';
import { useEditForm, type EditForm } from '../components/useEditForm';
import { t } from '../i18n';
import {
  changeModule,
  configFieldId,
  configGroupId,
  currentModule,
  KEY_DRIVER_SLOT,
  moduleFieldId,
  moduleFieldIds,
  moduleOf,
  modulePointers,
  modulesPatch,
  moduleValues,
  schemaForm,
  slotsOf,
  storedConfig,
  storedModules,
  validateModules,
  type ModuleValues,
  type Slot,
} from '../module-config';

// The modules page of a tenant (oathid/sdk-node#79). It shows the module of each slot of the
// interface catalog. It makes a form for the configuration of the module from its JSON Schema.
// The save is one JSON Merge Patch of the tenant with If-Match.

type Form = EditForm<ModuleValues, Tenant>;

/** The text of a module in the select. */
function optionLabel(module: Module): string {
  if (!module.permitted) return t('modules.optionNotPermitted', { name: module.name || module.id, id: module.id });
  if (module.built_in) return t('modules.optionBuiltIn', { name: module.name || module.id, id: module.id });
  return t('modules.option', { name: module.name || module.id, id: module.id });
}

/**
 * The modules that the select offers: the permitted modules, and the module of the tenant. A
 * slot without a built-in module and without a module of the tenant also offers "No module".
 */
function moduleOptions(slot: Slot, current: string): Array<{ value: string; label: string }> {
  const options: Array<{ value: string; label: string }> = [];
  if (current === '') options.push({ value: '', label: t('modules.none') });
  for (const module of slot.modules) {
    if (module.permitted || module.id === current) options.push({ value: module.id, label: optionLabel(module) });
  }
  if (current !== '' && !moduleOf(slot, current)) options.push({ value: current, label: t('modules.optionUnknown', { id: current }) });
  return options;
}

function FieldErrorText({ id, error }: { id: string; error: string | undefined }) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="field-error">
      <span className="visually-hidden">{t('field.errorPrefix')}</span>
      {error}
    </p>
  );
}

/** A text in place of the configuration fields. An error of the full configuration shows below it. */
function ConfigNote({ id, text, error }: { id: string; text: string; error: string | undefined }) {
  return (
    <div className={error ? 'field field-invalid' : 'field'}>
      <p id={id} tabIndex={-1} className="hint" aria-describedby={error ? `${id}-error` : undefined}>
        {text}
      </p>
      <FieldErrorText id={id} error={error} />
    </div>
  );
}

function ConfigFields({ tenantId, slot, form, secretNames }: { tenantId: string; slot: Slot; form: Form; secretNames: readonly string[] }) {
  const selected = String(form.values[moduleFieldId(slot.slot)] ?? '');
  const module = moduleOf(slot, selected);
  const groupId = configGroupId(slot.slot);
  const groupError = form.errors[groupId];
  if (!module) {
    return <ConfigNote id={groupId} text={selected === '' ? t('modules.noModule') : t('modules.configUnknown')} error={groupError} />;
  }
  const { fields, unsupported } = schemaForm(module.config_schema);
  if (fields.length === 0 && unsupported.length === 0) return <ConfigNote id={groupId} text={t('modules.noConfig')} error={groupError} />;
  const secretsLink = (
    <RouteLink to={{ name: 'secrets', tenantId }}>{t('modules.manageSecrets')}</RouteLink>
  );
  return (
    <fieldset
      id={groupId}
      tabIndex={-1}
      className={groupError ? 'field-group field-invalid' : 'field-group'}
      aria-describedby={groupError ? `${groupId}-error` : undefined}
    >
      <legend>{t('modules.config', { name: module.name || module.id })}</legend>
      <FieldErrorText id={groupId} error={groupError} />
      {unsupported.length > 0 && (
        <p className="hint">
          {t('modules.unsupported')}{' '}
          {unsupported.map((name, index) => (
            <span key={name}>
              {index > 0 && ', '}
              <code>{name}</code>
            </span>
          ))}
        </p>
      )}
      {fields.map((field) => {
        const id = configFieldId(slot.slot, field.name);
        return (
          <SchemaFieldInput
            key={id}
            id={id}
            field={field}
            value={form.values[id]}
            onChange={form.set(id)}
            error={form.errors[id]}
            secretNames={secretNames}
            extraHint={field.kind === 'secret' ? secretsLink : undefined}
          />
        );
      })}
    </fieldset>
  );
}

/** The module of a slot and the configuration of the module. */
function SlotFields({ tenantId, slot, form, secretNames }: { tenantId: string; slot: Slot; form: Form; secretNames: readonly string[] }) {
  const base = form.base.data;
  const current = currentModule(slot, base);
  const id = moduleFieldId(slot.slot);
  const selected = String(form.values[id] ?? '');
  const builtIn = slot.builtIn
    ? t('modules.builtIn', { name: slot.builtIn.name || slot.builtIn.id, id: slot.builtIn.id })
    : t('modules.noBuiltIn');
  const fixed = moduleOf(slot, current);
  return (
    <fieldset className="field-group module-slot">
      <legend>
        <code>{slot.slot}</code>
      </legend>
      {slot.slot === KEY_DRIVER_SLOT ? (
        // The key driver of a tenant cannot change after the creation of the tenant.
        <div className={form.errors[id] ? 'field field-invalid' : 'field'}>
          <p id={id} tabIndex={-1} className="module-fixed" aria-describedby={`${id}-hint${form.errors[id] ? ` ${id}-error` : ''}`}>
            <span className="module-fixed-label">{t('modules.module')}</span>{' '}
            {fixed ? optionLabel(fixed) : current === '' ? t('modules.none') : t('modules.optionUnknown', { id: current })}
          </p>
          <p id={`${id}-hint`} className="hint">
            {t('modules.keyDriverFixed')}
          </p>
          <FieldErrorText id={id} error={form.errors[id]} />
        </div>
      ) : (
        <SelectField
          id={id}
          label={t('modules.module')}
          value={selected}
          onChange={(value) => form.update((values) => changeModule(values, slot, value, base))}
          options={moduleOptions(slot, current)}
          hint={builtIn}
          error={form.errors[id]}
        />
      )}
      <ConfigFields tenantId={tenantId} slot={slot} form={form} secretNames={secretNames} />
    </fieldset>
  );
}

interface EditorProps {
  tenantId: string;
  slots: Slot[];
  resource: TaggedResource<Tenant>;
  initial: Tagged<Tenant>;
  secretNames: readonly string[];
  secretsError: AdminApiError | null;
}

function ModulesEditor({ tenantId, slots, resource, initial, secretNames, secretsError }: EditorProps) {
  const fields = useMemo(() => moduleFieldIds(slots), [slots]);
  const pointers = useMemo(() => modulePointers(slots), [slots]);
  const form = useEditForm<ModuleValues, Tenant>({
    initial,
    toValues: (tenant) => moduleValues(slots, tenant),
    fields,
    validate: (values) => validateModules(slots, values),
    pointers,
    submit: (values, base) => modulesApi.updateTenant(tenantId, modulesPatch(slots, base.data, values), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  return (
    <form onSubmit={form.onSubmit} noValidate className="form form-wide" aria-labelledby="modules-edit-heading">
      <h2 id="modules-edit-heading">{t('modules.edit')}</h2>
      {secretsError && <ErrorAlert error={secretsError} heading={t('modules.secretsError')} />}
      {slots.map((slot) => (
        <SlotFields key={slot.slot} tenantId={tenantId} slot={slot} form={form} secretNames={secretNames} />
      ))}
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function ModulesPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('modules.title'));
  const { can } = usePermissions();
  const readSecrets = can('listSecrets', tenantId);
  const catalog = useLoad((signal) => modulesApi.listModules(signal), []);
  const resource = useTaggedResource((signal) => modulesApi.getTenant(tenantId, signal), [tenantId]);
  const secrets = useLoad((signal) => (readSecrets ? listSecretNames(tenantId, signal) : Promise.resolve([])), [tenantId, readSecrets]);
  const slots = useMemo(
    () => (catalog.status === 'ok' ? slotsOf(Array.isArray(catalog.data?.data) ? catalog.data.data : []) : []),
    [catalog],
  );
  const { state } = resource;
  const loading = catalog.status === 'loading' || state.status === 'loading' || secrets.status === 'loading';
  return (
    <>
      <PageHeading>{t('modules.title')}</PageHeading>
      <p className="lead">{t('modules.lead')}</p>
      {loading && <Loading>{t('modules.loading')}</Loading>}
      {catalog.status === 'error' && <ErrorAlert error={catalog.error} heading={t('modules.catalogError')} />}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('modules.tenantError')} />}
      {!loading && catalog.status === 'ok' && state.status === 'ok' && (
        <>
          {slots.length === 0 && <p className="empty">{t('modules.empty')}</p>}
          {slots.length > 0 && (
            <Permitted
              operation="updateTenant"
              tenantId={tenantId}
              fallback={
                <ReadOnlyValues
                  id="modules-values"
                  value={{ modules: storedModules(state.data.data), module_config: storedConfig(state.data.data) }}
                />
              }
            >
              <ModulesEditor
                tenantId={tenantId}
                slots={slots}
                resource={resource}
                initial={state.data}
                secretNames={secrets.status === 'ok' ? secrets.data : []}
                secretsError={secrets.status === 'error' ? secrets.error : null}
              />
            </Permitted>
          )}
        </>
      )}
    </>
  );
}
