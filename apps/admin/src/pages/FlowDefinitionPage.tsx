import { useEffect, useState } from 'react';
import { api, type Tagged } from '../api/client';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import type { FlowDefinition, FlowDefinitionUpdate, FlowMethod, FlowType, ProfileStep } from '../api/types';
import { ErrorAlert, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { SaveActions } from '../components/editing';
import { Permitted } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { CheckboxField, describedBy, SelectField, TextField } from '../components/fields';
import { useEditForm, type EditForm } from '../components/useEditForm';
import { flowTypeLabel, methodLabel, methodList, moveMethod, toggleMethod } from '../flow-definitions';
import { unknownFields } from '../format';
import { t } from '../i18n';
import { TenantWarnings } from '../components/TenantWarnings';

const KNOWN = ['type', 'enabled', 'methods', 'registration_enabled', 'passkey_enrollment', 'schema_id', 'profile_step', 'updated_at'] as const;

export interface FlowValues {
  enabled: boolean;
  /** The selected methods, in the sequence of the UI. */
  methods: FlowMethod[];
  registration_enabled: boolean;
  passkey_enrollment: '' | 'offer' | 'skip';
  schema_id: string;
  /** The profile step of the `sign_in` and `registration` flows. Empty: the default of the server. */
  profile_step: '' | ProfileStep;
}

const FIELDS = ['enabled', 'methods', 'registration_enabled', 'passkey_enrollment', 'schema_id', 'profile_step'] as const;
const POINTERS: Record<string, (typeof FIELDS)[number]> = {
  enabled: 'enabled',
  methods: 'methods',
  registration_enabled: 'registration_enabled',
  passkey_enrollment: 'passkey_enrollment',
  schema_id: 'schema_id',
  profile_step: 'profile_step',
};

const isProfileStep = (value: unknown): value is ProfileStep => value === 'missing_traits' || value === 'registration';

export function toValues(definition: FlowDefinition): FlowValues {
  return {
    enabled: definition.enabled === true,
    methods: Array.isArray(definition.methods) ? [...definition.methods] : [],
    registration_enabled: definition.registration_enabled === true,
    passkey_enrollment: definition.passkey_enrollment === 'offer' || definition.passkey_enrollment === 'skip' ? definition.passkey_enrollment : '',
    schema_id: definition.schema_id ?? '',
    profile_step: isProfileStep(definition.profile_step) ? definition.profile_step : '',
  };
}

function validate(values: FlowValues): Partial<Record<keyof FlowValues, string>> {
  const errors: Partial<Record<keyof FlowValues, string>> = {};
  if (values.methods.length === 0) errors.methods = t('flowDefinition.error.methodsMissing');
  if (/\s/.test(values.schema_id.trim())) errors.schema_id = t('flowDefinition.error.schemaId');
  return errors;
}

/**
 * The PUT request: the definition of the read with the values of the form. The PUT replaces
 * the definition, thus the request keeps the members that the page does not show. The request
 * sends registration_enabled only if the read has it or the person selects it, because it
 * applies to the sign_in flow only.
 */
export function flowDefinitionRequest(values: FlowValues, base: FlowDefinition): FlowDefinitionUpdate {
  const { type: _type, updated_at: _readOnly, ...definition } = base;
  const body: FlowDefinitionUpdate = { ...definition, enabled: values.enabled, methods: values.methods };
  if (base.registration_enabled !== undefined || values.registration_enabled) body.registration_enabled = values.registration_enabled;
  if (values.passkey_enrollment) body.passkey_enrollment = values.passkey_enrollment;
  else delete body.passkey_enrollment;
  if (values.schema_id.trim()) body.schema_id = values.schema_id.trim();
  else delete body.schema_id;
  if (values.profile_step) body.profile_step = values.profile_step;
  else delete body.profile_step;
  return body;
}

/** The method list: a checkbox for each method, and buttons that change the sequence of the selected methods. */
function MethodsField({ type, form }: { type: FlowType; form: EditForm<FlowValues, FlowDefinition> }) {
  const [focusId, setFocusId] = useState<string | null>(null);
  // A method moves in the list when it changes. Keep the focus on its control.
  useEffect(() => {
    if (focusId) {
      document.getElementById(focusId)?.focus();
      setFocusId(null);
    }
  }, [focusId]);
  const selected = form.values.methods;
  const error = form.errors.methods;
  const change = (methods: FlowMethod[], focus: string) => {
    form.update((values) => ({ ...values, methods }));
    setFocusId(focus);
  };
  return (
    <fieldset
      id="methods"
      tabIndex={-1}
      className={error ? 'field-group field-invalid' : 'field-group'}
      aria-describedby={describedBy('methods', 'hint', error)}
    >
      <legend>{t('flowDefinition.methods')}</legend>
      <p id="methods-hint" className="hint">
        {t('flowDefinition.methodsHint')}
      </p>
      <ol className="method-list">
        {methodList(type, selected).map((method) => {
          const index = selected.indexOf(method as FlowMethod);
          const on = index >= 0;
          const name = methodLabel(method);
          return (
            <li key={method} className="method-item">
              <span className="method-check">
                <input
                  id={`method-${method}`}
                  type="checkbox"
                  checked={on}
                  onChange={(e) => change(toggleMethod(selected, method as FlowMethod, e.target.checked), `method-${method}`)}
                />
                <label htmlFor={`method-${method}`}>
                  {name} <code>{method}</code>
                </label>
              </span>
              {on && selected.length > 1 && (
                <span className="method-move">
                  <button
                    id={`method-${method}-up`}
                    type="button"
                    className="button button-secondary button-small"
                    aria-disabled={index === 0 || undefined}
                    onClick={() => index > 0 && change(moveMethod(selected, method as FlowMethod, -1), `method-${method}-up`)}
                  >
                    {t('flowDefinition.moveUp', { method: name })}
                  </button>
                  <button
                    id={`method-${method}-down`}
                    type="button"
                    className="button button-secondary button-small"
                    aria-disabled={index === selected.length - 1 || undefined}
                    onClick={() =>
                      index < selected.length - 1 && change(moveMethod(selected, method as FlowMethod, 1), `method-${method}-down`)
                    }
                  >
                    {t('flowDefinition.moveDown', { method: name })}
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {error && (
        <p id="methods-error" className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
    </fieldset>
  );
}

function FlowDefinitionEditor({
  tenantId,
  type,
  resource,
  initial,
}: {
  tenantId: string;
  type: FlowType;
  resource: TaggedResource<FlowDefinition>;
  initial: Tagged<FlowDefinition>;
}) {
  const form = useEditForm<FlowValues, FlowDefinition>({
    initial,
    toValues,
    fields: FIELDS,
    validate,
    pointers: POINTERS,
    submit: (values, base) => api.updateFlowDefinition(tenantId, type, flowDefinitionRequest(values, base.data), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  // The registration fields apply to the flows that make an identity.
  const registration = type === 'sign_in' || type === 'registration';
  return (
    <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="flow-edit-heading">
      <h2 id="flow-edit-heading">{t('flowDefinition.edit')}</h2>
      <CheckboxField
        id="enabled"
        label={t('flowDefinition.enabled')}
        checked={form.values.enabled}
        onChange={form.set('enabled')}
        hint={t('flowDefinition.enabledHint')}
        error={form.errors.enabled}
      />
      <MethodsField type={type} form={form} />
      {type === 'sign_in' && (
        <CheckboxField
          id="registration_enabled"
          label={t('flowDefinition.registrationEnabled')}
          checked={form.values.registration_enabled}
          onChange={form.set('registration_enabled')}
          hint={t('flowDefinition.registrationEnabledHint')}
          error={form.errors.registration_enabled}
        />
      )}
      {registration && (
        <>
          <SelectField
            id="passkey_enrollment"
            label={t('flowDefinition.passkeyEnrollment')}
            value={form.values.passkey_enrollment}
            onChange={(value) => form.set('passkey_enrollment')(value === 'offer' || value === 'skip' ? value : '')}
            options={[
              { value: '', label: t('flowDefinition.passkeyEnrollment.unset') },
              { value: 'offer', label: t('flowDefinition.passkeyEnrollment.offer') },
              { value: 'skip', label: t('flowDefinition.passkeyEnrollment.skip') },
            ]}
            error={form.errors.passkey_enrollment}
          />
          <TextField
            id="schema_id"
            label={t('flowDefinition.schemaId')}
            value={form.values.schema_id}
            onChange={form.set('schema_id')}
            hint={t('flowDefinition.schemaIdHint')}
            error={form.errors.schema_id}
            autoComplete="off"
            spellCheck={false}
          />
          <SelectField
            id="profile_step"
            label={t('flowDefinition.profileStep')}
            value={form.values.profile_step}
            onChange={(value) => form.set('profile_step')(isProfileStep(value) ? value : '')}
            options={[
              { value: '', label: t('flowDefinition.profileStep.unset') },
              { value: 'missing_traits', label: t('flowDefinition.profileStep.missing_traits') },
              { value: 'registration', label: t('flowDefinition.profileStep.registration') },
            ]}
            hint={t('flowDefinition.profileStepHint')}
            error={form.errors.profile_step}
          />
        </>
      )}
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function FlowDefinitionPage({ tenantId, flowType }: { tenantId: string; flowType: FlowType }) {
  const name = flowTypeLabel(flowType);
  usePageTitle(t('flowDefinition.pageTitle', { name }));
  const resource = useTaggedResource((signal) => api.getFlowDefinition(tenantId, flowType, signal), [tenantId, flowType]);
  const { state } = resource;
  const definition = state.status === 'ok' ? state.data.data : null;
  return (
    <>
      <PageHeading>{t('flowDefinition.title', { name })}</PageHeading>
      {state.status === 'loading' && <Loading>{t('flowDefinition.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('flowDefinition.error')} />}
      {state.status === 'ok' && definition && (
        <>
          {/* The warnings of the tenant (oathid/sdk-node#79). A save of the definition can change them. */}
          <TenantWarnings tenantId={tenantId} refresh={state.data.etag ?? definition.updated_at} />
          <Properties
            items={[
              [t('col.flowType'), <code key="type">{flowType}</code>],
              [t('col.updated'), <Time key="updated" value={definition.updated_at} />],
            ]}
          />
          <Permitted
            operation="updateFlowDefinition"
            tenantId={tenantId}
            fallback={<ReadOnlyValues id="flow-values" value={definition} />}
          >
            <FlowDefinitionEditor tenantId={tenantId} type={flowType} resource={resource} initial={state.data} />
          </Permitted>
          <OtherFields fields={unknownFields(definition, KNOWN)} />
        </>
      )}
    </>
  );
}
