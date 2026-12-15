import { CONNECTION_PRESETS, CONNECTION_TYPES, type ConnectionType } from '../api/types';
import {
  isPreset,
  presetLabel,
  typeOf,
  visibleFields,
  withPreset,
  type ConnectionField,
  type ConnectionValues,
} from '../connection-form';
import { t } from '../i18n';
import { CheckboxField, describedBy, TextAreaField, TextField } from './fields';

/** The name of a connection type in the UI locale, for example "OpenID Connect". */
export function connectionTypeLabel(type: unknown): string {
  const key = `connectionType.${String(type)}`;
  const text = t(key);
  return text === key ? String(type) : text;
}

/** The state of the stored secrets for the update form. The create form has none. */
export interface StoredSecrets {
  clientSecretSet: boolean;
  privateKeySet: boolean;
}

interface ConnectionFieldsProps {
  values: ConnectionValues;
  set: <K extends keyof ConnectionValues>(name: K) => (value: ConnectionValues[K]) => void;
  errors: Partial<Record<ConnectionField, string>>;
  mode: 'create' | 'update';
  /** The update form only: tells if the connection has a client secret and a private key. */
  stored?: StoredSecrets;
}

interface RadioGroupProps {
  /** The id of the fieldset. It gets the focus when the group has an error. */
  id: string;
  legend: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
  hint?: string | undefined;
  error?: string | undefined;
}

/**
 * A group of radio buttons in a fieldset. The arrow keys select a different button, thus a
 * keyboard user changes the value without a list box.
 */
function RadioGroup({ id, legend, value, options, onChange, hint, error }: RadioGroupProps) {
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      className={error ? 'field-group field-invalid' : 'field-group'}
      aria-describedby={describedBy(id, hint, error)}
    >
      <legend>{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      )}
      <ul className="plain-list check-list">
        {options.map((option) => (
          <li key={option.value || 'none'} className="field-checkbox">
            <input
              id={`${id}-${option.value || 'none'}`}
              type="radio"
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <label htmlFor={`${id}-${option.value || 'none'}`}>{option.label}</label>
          </li>
        ))}
      </ul>
      {error && (
        <p id={`${id}-error`} className="field-error">
          <span className="visually-hidden">{t('field.errorPrefix')}</span>
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The hint of a write-only field: the create hint, or the state of the stored value. */
function secretHint(mode: 'create' | 'update', stored: boolean | undefined, prefix: 'clientSecret' | 'privateKey'): string {
  if (mode === 'create') return t(`connectionForm.${prefix}Hint`);
  return stored ? t(`connectionForm.${prefix}SetHint`) : t(`connectionForm.${prefix}NotSetHint`);
}

/**
 * The fields of a connection, in sections. The form shows only the fields of the type and
 * the preset. The write-only fields (the client secret and the private key) are always empty:
 * the update form tells if a value is stored, and a typed value replaces it.
 */
export function ConnectionFields({ values, set, errors, mode, stored }: ConnectionFieldsProps) {
  const visible = new Set(visibleFields(values, mode));
  const show = (field: ConnectionField) => visible.has(field);
  const type = typeOf(values);

  function changePreset(value: string): void {
    const next = withPreset(values, isPreset(value) ? value : '');
    set('preset')(next.preset);
    set('type')(next.type);
    set('name')(next.name);
    set('trust_email_verified')(next.trust_email_verified);
  }

  const endpointsHint = values.preset
    ? t('connectionForm.endpointsPresetHint')
    : type === 'oidc'
      ? t('connectionForm.endpointsOidcHint')
      : t('connectionForm.endpointsOauth2Hint');

  return (
    <>
      {show('preset') && (
        <RadioGroup
          id="preset"
          legend={t('connectionForm.preset')}
          value={values.preset}
          onChange={changePreset}
          options={[
            { value: '', label: presetLabel('') },
            ...CONNECTION_PRESETS.map((preset) => ({ value: preset, label: presetLabel(preset) })),
          ]}
          hint={values.preset ? t('connectionForm.presetTypeHint', { type: connectionTypeLabel(type) }) : t('connectionForm.presetHint')}
          error={errors.preset}
        />
      )}
      {show('type') && (
        <RadioGroup
          id="type"
          legend={t('connectionForm.type')}
          value={values.type}
          onChange={(value) => set('type')(CONNECTION_TYPES.find((item): item is ConnectionType => item === value) ?? 'oidc')}
          options={CONNECTION_TYPES.map((item) => ({ value: item, label: connectionTypeLabel(item) }))}
          error={errors.type}
        />
      )}

      <fieldset className="field-group">
        <legend>{t('connectionForm.generalLegend')}</legend>
        <TextField
          id="name"
          label={t('connectionForm.name')}
          value={values.name}
          onChange={set('name')}
          required
          hint={t('connectionForm.nameHint')}
          error={errors.name}
          autoComplete="off"
        />
        <CheckboxField
          id="enabled"
          label={t('connectionForm.enabled')}
          checked={values.enabled}
          onChange={set('enabled')}
          hint={t('connectionForm.enabledHint')}
          error={errors.enabled}
        />
        <CheckboxField
          id="button"
          label={t('connectionForm.button')}
          checked={values.button}
          onChange={set('button')}
          hint={t('connectionForm.buttonHint')}
          error={errors.button}
        />
        <CheckboxField
          id="trust_email_verified"
          label={t('connectionForm.trust')}
          checked={values.trust_email_verified}
          onChange={set('trust_email_verified')}
          hint={t('connectionForm.trustHint')}
          error={errors.trust_email_verified}
        />
      </fieldset>

      {show('client_id') && (
        <fieldset className="field-group">
          <legend>{t('connectionForm.clientLegend')}</legend>
          <TextField
            id="client_id"
            label={t('connectionForm.clientId')}
            value={values.client_id}
            onChange={set('client_id')}
            error={errors.client_id}
            autoComplete="off"
            spellCheck={false}
          />
          {show('client_secret') && (
            <TextField
              id="client_secret"
              type="password"
              label={mode === 'create' ? t('connectionForm.clientSecret') : t('connectionForm.clientSecretNew')}
              value={values.client_secret}
              onChange={set('client_secret')}
              hint={secretHint(mode, stored?.clientSecretSet, 'clientSecret')}
              error={errors.client_secret}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          {show('apple_team_id') && (
            <TextField
              id="apple_team_id"
              label={t('connectionForm.appleTeamId')}
              value={values.apple_team_id}
              onChange={set('apple_team_id')}
              error={errors.apple_team_id}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          {show('apple_key_id') && (
            <TextField
              id="apple_key_id"
              label={t('connectionForm.appleKeyId')}
              value={values.apple_key_id}
              onChange={set('apple_key_id')}
              error={errors.apple_key_id}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          {show('apple_private_key') && (
            <TextAreaField
              id="apple_private_key"
              label={mode === 'create' ? t('connectionForm.privateKey') : t('connectionForm.privateKeyNew')}
              value={values.apple_private_key}
              onChange={set('apple_private_key')}
              hint={secretHint(mode, stored?.privateKeySet, 'privateKey')}
              error={errors.apple_private_key}
              rows={5}
            />
          )}
        </fieldset>
      )}

      {show('authorization_endpoint') && (
        <fieldset className="field-group" aria-describedby="endpoints-hint">
          <legend>{t('connectionForm.endpointsLegend')}</legend>
          <p id="endpoints-hint" className="hint">
            {endpointsHint}
          </p>
          {show('issuer') && (
            <TextField
              id="issuer"
              label={t('connectionForm.issuer')}
              value={values.issuer}
              onChange={set('issuer')}
              hint={t('connectionForm.issuerHint')}
              error={errors.issuer}
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
            />
          )}
          <TextField
            id="authorization_endpoint"
            label={t('connectionForm.authorizationEndpoint')}
            value={values.authorization_endpoint}
            onChange={set('authorization_endpoint')}
            error={errors.authorization_endpoint}
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
          />
          <TextField
            id="token_endpoint"
            label={t('connectionForm.tokenEndpoint')}
            value={values.token_endpoint}
            onChange={set('token_endpoint')}
            error={errors.token_endpoint}
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
          />
          <TextField
            id="userinfo_endpoint"
            label={t('connectionForm.userinfoEndpoint')}
            value={values.userinfo_endpoint}
            onChange={set('userinfo_endpoint')}
            error={errors.userinfo_endpoint}
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
          />
          <TextField
            id="scopes"
            label={t('connectionForm.scopes')}
            value={values.scopes}
            onChange={set('scopes')}
            hint={t('connectionForm.scopesHint')}
            error={errors.scopes}
            autoComplete="off"
            spellCheck={false}
          />
        </fieldset>
      )}

      {show('saml_metadata_source') && (
        <fieldset className="field-group">
          <legend>{t('connectionForm.samlLegend')}</legend>
          <fieldset
            id="saml_metadata_source"
            tabIndex={-1}
            className="field radio-row"
            aria-describedby={describedBy('saml_metadata_source', undefined, errors.saml_metadata_source)}
          >
            <legend>{t('connectionForm.metadataSource')}</legend>
            <ul className="plain-list check-list">
              {(['url', 'xml'] as const).map((source) => (
                <li key={source} className="field-checkbox">
                  <input
                    id={`saml_metadata_source-${source}`}
                    type="radio"
                    name="saml_metadata_source"
                    value={source}
                    checked={values.saml_metadata_source === source}
                    onChange={() => set('saml_metadata_source')(source)}
                  />
                  <label htmlFor={`saml_metadata_source-${source}`}>
                    {source === 'url' ? t('connectionForm.metadataUrl') : t('connectionForm.metadataXml')}
                  </label>
                </li>
              ))}
            </ul>
            {errors.saml_metadata_source && (
              <p id="saml_metadata_source-error" className="field-error">
                <span className="visually-hidden">{t('field.errorPrefix')}</span>
                {errors.saml_metadata_source}
              </p>
            )}
          </fieldset>
          {show('saml_idp_metadata_url') && (
            <TextField
              id="saml_idp_metadata_url"
              label={t('connectionForm.metadataUrl')}
              value={values.saml_idp_metadata_url}
              onChange={set('saml_idp_metadata_url')}
              required
              hint={t('connectionForm.metadataUrlHint')}
              error={errors.saml_idp_metadata_url}
              autoComplete="off"
              spellCheck={false}
              inputMode="url"
            />
          )}
          {show('saml_idp_metadata_xml') && (
            <TextAreaField
              id="saml_idp_metadata_xml"
              label={t('connectionForm.metadataXml')}
              value={values.saml_idp_metadata_xml}
              onChange={set('saml_idp_metadata_xml')}
              required
              hint={t('connectionForm.metadataXmlHint')}
              error={errors.saml_idp_metadata_xml}
              rows={6}
            />
          )}
          <TextField
            id="saml_entity_id"
            label={t('connectionForm.entityId')}
            value={values.saml_entity_id}
            onChange={set('saml_entity_id')}
            hint={t('connectionForm.entityIdHint')}
            error={errors.saml_entity_id}
            autoComplete="off"
            spellCheck={false}
          />
        </fieldset>
      )}

      <fieldset className="field-group">
        <legend>{t('connectionForm.mappingLegend')}</legend>
        <TextAreaField
          id="mapping"
          label={t('connectionForm.mapping')}
          value={values.mapping}
          onChange={set('mapping')}
          hint={t('connectionForm.mappingHint')}
          error={errors.mapping}
          rows={4}
        />
      </fieldset>

      <fieldset className="field-group">
        <legend>{t('connectionForm.domainsLegend')}</legend>
        <TextAreaField
          id="domains"
          label={t('connectionForm.domains')}
          value={values.domains}
          onChange={set('domains')}
          hint={t('connectionForm.domainsHint')}
          error={errors.domains}
          rows={3}
        />
      </fieldset>
    </>
  );
}
