import { api, type Tagged } from '../api/client';
import { useTaggedResource, type TaggedResource } from '../api/hooks';
import type { RiskPolicy, RiskPolicyWrite } from '../api/types';
import { ErrorAlert, Loading, OtherFields, PageHeading, Properties, Time, usePageTitle } from '../components/common';
import { SaveActions } from '../components/editing';
import { Permitted } from '../components/Permitted';
import { ReadOnlyValues } from '../components/ReadOnlyValues';
import { TextField } from '../components/fields';
import { useEditForm } from '../components/useEditForm';
import { unknownFields } from '../format';
import { t } from '../i18n';

const KNOWN = ['ip_velocity', 'identifier_velocity', 'ip_identifiers', 'code_guessing', 'delay_ms', 'updated_at'] as const;

const VELOCITY_RULES = ['ip_velocity', 'identifier_velocity', 'ip_identifiers'] as const;
type VelocityRuleName = (typeof VELOCITY_RULES)[number];
const VELOCITY_FIELDS = ['window_seconds', 'delay_threshold', 'block_threshold'] as const;
type VelocityField = (typeof VELOCITY_FIELDS)[number];

/** A number field of the form: its id, its member in the policy, its limits and its label. */
interface NumberSpec {
  id: string;
  min: number;
  max?: number;
  /** An optional field can be empty. Then the Admin API uses its default. */
  optional?: boolean;
}

const ruleField = (rule: VelocityRuleName, field: VelocityField) => `${rule}-${field}`;

const CODE_FIELDS: NumberSpec[] = [
  { id: 'code_guessing-max_failures', min: 1 },
  { id: 'code_guessing-lock_seconds', min: 1 },
  { id: 'code_guessing-free_codes', min: 0, max: 1_000_000, optional: true },
  { id: 'code_guessing-max_code_wait_seconds', min: 0, max: 86_400, optional: true },
];

const SPECS: NumberSpec[] = [
  ...VELOCITY_RULES.flatMap((rule) => VELOCITY_FIELDS.map((field) => ({ id: ruleField(rule, field), min: 1 }))),
  ...CODE_FIELDS,
  { id: 'delay_ms', min: 0, max: 10_000 },
];

/** The form values: the text of each number field, by field id. */
export interface RiskValues {
  [field: string]: string;
}

const FIELDS = SPECS.map((spec) => spec.id);

// The pointers of the Admin API, without the first slash: "ip_velocity/window_seconds" is the field "ip_velocity-window_seconds".
const POINTERS: Record<string, string> = {
  ...Object.fromEntries(SPECS.map((spec) => [spec.id.replace('-', '/'), spec.id])),
  ...Object.fromEntries(VELOCITY_RULES.map((rule) => [rule, ruleField(rule, 'window_seconds')])),
  code_guessing: 'code_guessing-max_failures',
};

const text = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? String(value) : '');

export function toValues(policy: RiskPolicy): RiskValues {
  const values: RiskValues = {};
  for (const rule of VELOCITY_RULES) {
    for (const field of VELOCITY_FIELDS) values[ruleField(rule, field)] = text(policy[rule]?.[field]);
  }
  const code = policy.code_guessing ?? {};
  values['code_guessing-max_failures'] = text(code.max_failures);
  values['code_guessing-lock_seconds'] = text(code.lock_seconds);
  values['code_guessing-free_codes'] = text(code.free_codes);
  values['code_guessing-max_code_wait_seconds'] = text(code.max_code_wait_seconds);
  values.delay_ms = text(policy.delay_ms);
  return values;
}

function validate(values: RiskValues): Partial<Record<string, string>> {
  const errors: Partial<Record<string, string>> = {};
  for (const spec of SPECS) {
    const value = (values[spec.id] ?? '').trim();
    if (!value) {
      if (!spec.optional) errors[spec.id] = t('riskPolicy.error.missing');
      continue;
    }
    const number = /^\d+$/.test(value) ? Number(value) : Number.NaN;
    if (!Number.isSafeInteger(number) || number < spec.min || (spec.max !== undefined && number > spec.max)) {
      errors[spec.id] =
        spec.max === undefined
          ? t('riskPolicy.error.min', { min: spec.min })
          : t('riskPolicy.error.range', { min: spec.min, max: spec.max });
    }
  }
  return errors;
}

/**
 * The PUT request: the policy of the read with the values of the form. The PUT replaces the
 * policy, thus the request keeps the members that the form does not show. An empty optional
 * field is not sent, thus the Admin API uses its default.
 */
export function riskPolicyRequest(values: RiskValues, base: RiskPolicy): RiskPolicyWrite {
  const { updated_at: _readOnly, ...policy } = base;
  const number = (id: string) => Number((values[id] ?? '').trim());
  const rule = (name: VelocityRuleName) => ({
    ...base[name],
    window_seconds: number(ruleField(name, 'window_seconds')),
    delay_threshold: number(ruleField(name, 'delay_threshold')),
    block_threshold: number(ruleField(name, 'block_threshold')),
  });
  const code: RiskPolicyWrite['code_guessing'] = {
    ...base.code_guessing,
    max_failures: number('code_guessing-max_failures'),
    lock_seconds: number('code_guessing-lock_seconds'),
  };
  for (const [field, id] of [
    ['free_codes', 'code_guessing-free_codes'],
    ['max_code_wait_seconds', 'code_guessing-max_code_wait_seconds'],
  ] as const) {
    if ((values[id] ?? '').trim()) code[field] = number(id);
    else delete code[field];
  }
  return {
    ...policy,
    ip_velocity: rule('ip_velocity'),
    identifier_velocity: rule('identifier_velocity'),
    ip_identifiers: rule('ip_identifiers'),
    code_guessing: code,
    delay_ms: number('delay_ms'),
  };
}

function RiskPolicyEditor({ tenantId, resource, initial }: { tenantId: string; resource: TaggedResource<RiskPolicy>; initial: Tagged<RiskPolicy> }) {
  const form = useEditForm<RiskValues, RiskPolicy>({
    initial,
    toValues,
    fields: FIELDS,
    validate,
    pointers: POINTERS,
    submit: (values, base) => api.updateRiskPolicy(tenantId, riskPolicyRequest(values, base.data), base.etag),
    reload: resource.reload,
    onVersion: resource.replace,
  });
  const field = (id: string, label: string, hint?: string) => (
    <TextField
      id={id}
      label={label}
      value={form.values[id] ?? ''}
      onChange={form.set(id)}
      required={!SPECS.find((spec) => spec.id === id)?.optional}
      {...(hint ? { hint } : {})}
      error={form.errors[id]}
      autoComplete="off"
      inputMode="numeric"
    />
  );
  return (
    <form onSubmit={form.onSubmit} noValidate className="form" aria-labelledby="risk-edit-heading">
      <h2 id="risk-edit-heading">{t('riskPolicy.edit')}</h2>
      {VELOCITY_RULES.map((rule) => (
        <fieldset key={rule} className="field-group" aria-describedby={`${rule}-hint`}>
          <legend>{t(`riskPolicy.${rule}.legend`)}</legend>
          <p id={`${rule}-hint`} className="hint">
            {t(`riskPolicy.${rule}.hint`)}
          </p>
          {field(ruleField(rule, 'window_seconds'), t('riskPolicy.windowSeconds'))}
          {field(ruleField(rule, 'delay_threshold'), t('riskPolicy.delayThreshold'), t('riskPolicy.delayThresholdHint'))}
          {field(ruleField(rule, 'block_threshold'), t('riskPolicy.blockThreshold'), t('riskPolicy.blockThresholdHint'))}
        </fieldset>
      ))}
      <fieldset className="field-group" aria-describedby="code_guessing-hint">
        <legend>{t('riskPolicy.code_guessing.legend')}</legend>
        <p id="code_guessing-hint" className="hint">
          {t('riskPolicy.code_guessing.hint')}
        </p>
        {field('code_guessing-max_failures', t('riskPolicy.maxFailures'), t('riskPolicy.maxFailuresHint'))}
        {field('code_guessing-lock_seconds', t('riskPolicy.lockSeconds'), t('riskPolicy.lockSecondsHint'))}
        {field('code_guessing-free_codes', t('riskPolicy.freeCodes'), t('riskPolicy.freeCodesHint'))}
        {field('code_guessing-max_code_wait_seconds', t('riskPolicy.maxCodeWait'), t('riskPolicy.maxCodeWaitHint'))}
      </fieldset>
      {field('delay_ms', t('riskPolicy.delayMs'), t('riskPolicy.delayMsHint'))}
      <SaveActions form={form} label={t('edit.save')} />
    </form>
  );
}

export function RiskPolicyPage({ tenantId }: { tenantId: string }) {
  usePageTitle(t('riskPolicy.title'));
  const resource = useTaggedResource((signal) => api.getRiskPolicy(tenantId, signal), [tenantId]);
  const { state } = resource;
  const policy = state.status === 'ok' ? state.data.data : null;
  return (
    <>
      <PageHeading>{t('riskPolicy.title')}</PageHeading>
      <p className="lead">{t('riskPolicy.lead')}</p>
      {state.status === 'loading' && <Loading>{t('riskPolicy.loading')}</Loading>}
      {state.status === 'error' && <ErrorAlert error={state.error} heading={t('riskPolicy.error')} />}
      {state.status === 'ok' && policy && (
        <>
          <Properties items={[[t('col.updated'), <Time key="updated" value={policy.updated_at} />]]} />
          <Permitted operation="updateRiskPolicy" tenantId={tenantId} fallback={<ReadOnlyValues id="risk-values" value={policy} />}>
            <RiskPolicyEditor tenantId={tenantId} resource={resource} initial={state.data} />
          </Permitted>
          <OtherFields fields={unknownFields(policy, KNOWN)} />
        </>
      )}
    </>
  );
}
