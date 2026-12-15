// The form of a connection (oathid/sdk-node#15): the values, the checks, the create
// request and the update patch. The page never shows a client secret or a private key
// after the save: a read gives `client_secret_set` and `apple.private_key_set` only.
// An update sends a new secret only when the person types one.

import { mergePatchOf } from './api/merge-patch';
import {
  CONNECTION_PRESETS,
  type Connection,
  type ConnectionCreate,
  type ConnectionPatch,
  type ConnectionType,
  type ConnectionWrite,
} from './api/types';
import { t } from './i18n';

export type PresetName = (typeof CONNECTION_PRESETS)[number];

/**
 * The type of the connection of each preset. A preset gives the endpoints of its provider,
 * thus the form does not ask for them.
 */
export const PRESET_TYPES: Record<PresetName, Exclude<ConnectionType, 'saml'>> = {
  google: 'oidc',
  apple: 'oidc',
  microsoft: 'oidc',
  facebook: 'oauth2',
  github: 'oauth2',
};

/**
 * The presets with the default `true` for `trust_email_verified` (record 0032, item 12).
 * Each other connection has the default `false`.
 */
const TRUSTED_EMAIL_PRESETS: readonly PresetName[] = ['google', 'apple'];

/** The values of the connection form. The secret fields hold a new value only. */
export interface ConnectionValues {
  /** The preset, or "" for a generic connection. */
  preset: PresetName | '';
  /** The type of a generic connection. A preset sets the type. */
  type: ConnectionType;
  name: string;
  enabled: boolean;
  /** Show a button for the connection in the step `identifier`. */
  button: boolean;
  /** The email domains, one on each line. */
  domains: string;
  trust_email_verified: boolean;
  client_id: string;
  /** A new client secret. Empty: no secret (create), or keep the stored secret (update). */
  client_secret: string;
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  /** The scopes, with spaces between them. */
  scopes: string;
  /** One pair `trait=claim` on each line. */
  mapping: string;
  /** The source of the metadata of a SAML identity provider: a URL or an XML document. */
  saml_metadata_source: 'url' | 'xml';
  saml_idp_metadata_url: string;
  saml_idp_metadata_xml: string;
  saml_entity_id: string;
  apple_team_id: string;
  apple_key_id: string;
  /** A new private key. Empty: no key (create), or keep the stored key (update). */
  apple_private_key: string;
}

export type ConnectionField = keyof ConnectionValues & string;

/** All fields of the form, in the order of the form. */
export const CONNECTION_FIELDS: readonly ConnectionField[] = [
  'preset',
  'type',
  'name',
  'enabled',
  'button',
  'trust_email_verified',
  'client_id',
  'client_secret',
  'apple_team_id',
  'apple_key_id',
  'apple_private_key',
  'issuer',
  'authorization_endpoint',
  'token_endpoint',
  'userinfo_endpoint',
  'scopes',
  'saml_metadata_source',
  'saml_idp_metadata_url',
  'saml_idp_metadata_xml',
  'saml_entity_id',
  'mapping',
  'domains',
];

export const EMPTY_CONNECTION_VALUES: ConnectionValues = {
  preset: '',
  type: 'oidc',
  name: '',
  // A new connection is not enabled: first give the callback URL to the provider.
  enabled: false,
  button: true,
  domains: '',
  trust_email_verified: false,
  client_id: '',
  client_secret: '',
  issuer: '',
  authorization_endpoint: '',
  token_endpoint: '',
  userinfo_endpoint: '',
  scopes: '',
  mapping: '',
  saml_metadata_source: 'url',
  saml_idp_metadata_url: '',
  saml_idp_metadata_xml: '',
  saml_entity_id: '',
  apple_team_id: '',
  apple_key_id: '',
  apple_private_key: '',
};

export function isPreset(value: unknown): value is PresetName {
  return typeof value === 'string' && (CONNECTION_PRESETS as readonly string[]).includes(value);
}

/** The type of the connection of the values: the type of the preset, else the selected type. */
export function typeOf(values: ConnectionValues): ConnectionType {
  return values.preset ? PRESET_TYPES[values.preset] : values.type;
}

/** The default of `trust_email_verified` for a preset (record 0032, item 12). */
export function trustsEmailByDefault(preset: PresetName | ''): boolean {
  return preset !== '' && TRUSTED_EMAIL_PRESETS.includes(preset);
}

/** The name of the preset of a connection: a known preset, "Other provider" for null, else the value of the server. */
export function connectionPresetText(preset: unknown): string {
  if (isPreset(preset)) return presetLabel(preset);
  return preset === null || preset === undefined || preset === '' ? presetLabel('') : String(preset);
}

/** The name of a preset in the UI locale, for example "Google". */
export function presetLabel(preset: PresetName | ''): string {
  return preset ? t(`connectionPreset.${preset}`) : t('connectionPreset.none');
}

/**
 * Change the preset of the create form. `typeOf` gives the type of the preset, and the form
 * keeps the type of a generic connection for the change back to "Other provider".
 * `trust_email_verified` gets the default of the preset. An empty name, or the name of the
 * last preset, becomes the name of the new preset.
 */
export function withPreset(values: ConnectionValues, preset: PresetName | ''): ConnectionValues {
  const name = values.name.trim() === '' || (values.preset !== '' && values.name === presetLabel(values.preset)) ? (preset ? presetLabel(preset) : '') : values.name;
  return {
    ...values,
    preset,
    name,
    trust_email_verified: trustsEmailByDefault(preset),
  };
}

/** Tell if the connection uses a client ID and a client secret: OIDC and OAuth 2. */
export function usesClient(values: ConnectionValues): boolean {
  return typeOf(values) !== 'saml';
}

/** Tell if the form shows the client secret. The preset `apple` makes the secret from its private key. */
export function usesClientSecret(values: ConnectionValues): boolean {
  return usesClient(values) && values.preset !== 'apple';
}

/**
 * The fields that the form shows, in the order of the form. The create form shows the preset
 * and the type. The update form does not: they do not change after the creation.
 */
export function visibleFields(values: ConnectionValues, mode: 'create' | 'update'): ConnectionField[] {
  const type = typeOf(values);
  return CONNECTION_FIELDS.filter((field) => {
    switch (field) {
      case 'preset':
        return mode === 'create';
      case 'type':
        return mode === 'create' && values.preset === '';
      case 'client_id':
      case 'scopes':
      case 'authorization_endpoint':
      case 'token_endpoint':
      case 'userinfo_endpoint':
        return type !== 'saml';
      case 'client_secret':
        return usesClientSecret(values);
      case 'issuer':
        return type === 'oidc';
      case 'apple_team_id':
      case 'apple_key_id':
      case 'apple_private_key':
        return values.preset === 'apple';
      case 'saml_metadata_source':
      case 'saml_entity_id':
        return type === 'saml';
      case 'saml_idp_metadata_url':
        return type === 'saml' && values.saml_metadata_source === 'url';
      case 'saml_idp_metadata_xml':
        return type === 'saml' && values.saml_metadata_source === 'xml';
      default:
        return true;
    }
  });
}

/** The field of each JSON Pointer of the Admin API (without the first slash). */
const POINTERS: Record<string, ConnectionField> = {
  preset: 'preset',
  type: 'type',
  name: 'name',
  enabled: 'enabled',
  button: 'button',
  domains: 'domains',
  trust_email_verified: 'trust_email_verified',
  client_id: 'client_id',
  client_secret: 'client_secret',
  issuer: 'issuer',
  authorization_endpoint: 'authorization_endpoint',
  token_endpoint: 'token_endpoint',
  userinfo_endpoint: 'userinfo_endpoint',
  scopes: 'scopes',
  mapping: 'mapping',
  saml: 'saml_metadata_source',
  'saml/idp_metadata_url': 'saml_idp_metadata_url',
  'saml/idp_metadata_xml': 'saml_idp_metadata_xml',
  'saml/entity_id': 'saml_entity_id',
  apple: 'apple_team_id',
  'apple/team_id': 'apple_team_id',
  'apple/key_id': 'apple_key_id',
  'apple/private_key': 'apple_private_key',
};

/**
 * The pointers of the fields that the form shows. An error of a field that the form does not
 * show goes to the list of the problem, thus the person sees it.
 */
export function connectionPointers(visible: readonly ConnectionField[]): Record<string, ConnectionField> {
  return Object.fromEntries(Object.entries(POINTERS).filter(([, field]) => visible.includes(field)));
}

/**
 * The problem codes without a pointer. A domain of a different connection of the tenant gets
 * `409` with the problem `conflict`.
 */
export function connectionProblemFields(): Record<string, { field: ConnectionField; text: string }> {
  return { conflict: { field: 'domains', text: t('connectionForm.error.domainTaken') } };
}

export type DomainsResult = { ok: true; domains: string[] } | { ok: false; error: string };

/** A domain has no space, no "@" and no "/", and has a dot between two labels. */
const DOMAIN = /^[^\s@/.]+(\.[^\s@/.]+)+$/u;

/**
 * Read the email domains, one on each line. Empty lines are ignored. The Admin API stores each
 * domain in lowercase, thus the form sends lowercase domains.
 */
export function parseDomains(text: string): DomainsResult {
  const domains: string[] = [];
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const domain = lines[index]!.trim().toLowerCase();
    if (domain === '') continue;
    if (!DOMAIN.test(domain)) return { ok: false, error: t('connectionForm.error.domainLine', { line: index + 1 }) };
    if (domains.includes(domain)) return { ok: false, error: t('connectionForm.error.domainDuplicate', { line: index + 1, domain }) };
    domains.push(domain);
  }
  return { ok: true, domains };
}

/** Split the scopes at spaces. */
export function parseScopes(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

export type MappingResult = { ok: true; mapping: Record<string, string> } | { ok: false; error: string };

/** Read the map from the lines `trait=claim`. Empty lines are ignored. */
export function parseMapping(text: string): MappingResult {
  const mapping: Record<string, string> = {};
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!.trim();
    if (line === '') continue;
    const equals = line.indexOf('=');
    const trait = equals > 0 ? line.slice(0, equals).trim() : '';
    const claim = equals > 0 ? line.slice(equals + 1).trim() : '';
    if (!trait || !claim) return { ok: false, error: t('connectionForm.error.mappingLine', { line: index + 1 }) };
    if (Object.hasOwn(mapping, trait)) return { ok: false, error: t('connectionForm.error.mappingDuplicate', { line: index + 1, trait }) };
    mapping[trait] = claim;
  }
  return { ok: true, mapping };
}

/** Write the map as lines `trait=claim`. */
export function formatMapping(mapping: Record<string, string> | undefined): string {
  if (!mapping || typeof mapping !== 'object') return '';
  return Object.entries(mapping)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([trait, claim]) => `${trait}=${claim}`)
    .join('\n');
}

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && value.startsWith('https://') && !value.includes('#');
  } catch {
    return false;
  }
}

const URL_FIELDS = ['issuer', 'authorization_endpoint', 'token_endpoint', 'userinfo_endpoint', 'saml_idp_metadata_url'] as const;

/**
 * Do a check of the values of the fields that the form shows, before a request. The Admin API
 * does the other checks, and the form shows its field errors.
 */
export function validateConnection(values: ConnectionValues, mode: 'create' | 'update'): Partial<Record<ConnectionField, string>> {
  const visible = visibleFields(values, mode);
  const errors: Partial<Record<ConnectionField, string>> = {};
  if (!values.name.trim()) errors.name = t('connectionForm.error.name');
  for (const field of URL_FIELDS) {
    const value = values[field].trim();
    if (visible.includes(field) && value && !isHttpsUrl(value)) errors[field] = t('connectionForm.error.url');
  }
  if (visible.includes('saml_idp_metadata_url') && !values.saml_idp_metadata_url.trim()) {
    errors.saml_idp_metadata_url = t('connectionForm.error.metadataUrl');
  }
  if (visible.includes('saml_idp_metadata_xml') && !values.saml_idp_metadata_xml.trim()) {
    errors.saml_idp_metadata_xml = t('connectionForm.error.metadataXml');
  }
  const mapping = parseMapping(values.mapping);
  if (!mapping.ok) errors.mapping = mapping.error;
  const domains = parseDomains(values.domains);
  if (!domains.ok) errors.domains = domains.error;
  else if (!values.button && domains.domains.length === 0) errors.button = t('connectionForm.error.buttonOrDomain');
  return errors;
}

/** A trimmed value, or undefined for an empty value. Thus the request does not send it. */
function optional(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function withoutUndefined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, member]) => member !== undefined)) as T;
}

/**
 * The members that the form sends, without the secrets. An empty field gives no member. Thus
 * the create uses the value of the preset or the default of the server. The update patch
 * removes the member (null).
 */
export function connectionMembers(values: ConnectionValues): ConnectionWrite {
  const type = typeOf(values);
  const members: ConnectionWrite = {
    name: values.name.trim(),
    enabled: values.enabled,
    button: values.button,
    trust_email_verified: values.trust_email_verified,
  };
  const domains = parseDomains(values.domains);
  if (domains.ok && domains.domains.length) members.domains = domains.domains;
  if (type !== 'saml') {
    const scopes = parseScopes(values.scopes);
    Object.assign(
      members,
      withoutUndefined({
        client_id: optional(values.client_id),
        issuer: type === 'oidc' ? optional(values.issuer) : undefined,
        authorization_endpoint: optional(values.authorization_endpoint),
        token_endpoint: optional(values.token_endpoint),
        userinfo_endpoint: optional(values.userinfo_endpoint),
        scopes: scopes.length ? scopes : undefined,
      }),
    );
  }
  if (values.preset === 'apple') {
    const apple = withoutUndefined({ team_id: optional(values.apple_team_id), key_id: optional(values.apple_key_id) });
    if (Object.keys(apple).length) members.apple = apple;
  }
  if (type === 'saml') {
    const saml = withoutUndefined({
      idp_metadata_url: values.saml_metadata_source === 'url' ? optional(values.saml_idp_metadata_url) : undefined,
      idp_metadata_xml: values.saml_metadata_source === 'xml' ? optional(values.saml_idp_metadata_xml) : undefined,
      entity_id: optional(values.saml_entity_id),
    });
    if (Object.keys(saml).length) members.saml = saml;
  }
  const mapping = parseMapping(values.mapping);
  if (mapping.ok && Object.keys(mapping.mapping).length) members.mapping = mapping.mapping;
  return members;
}

/** A secret field has a value if it has a character that is not a space. The value goes as the person typed it. */
function newSecret(value: string): string | undefined {
  return value.trim() === '' ? undefined : value;
}

/** The create request. It sends a secret only if the person typed one. */
export function connectionCreateRequest(values: ConnectionValues): ConnectionCreate {
  const members = connectionMembers(values);
  const body: ConnectionCreate = {
    type: typeOf(values),
    ...(values.preset ? { preset: values.preset } : {}),
    ...members,
    name: members.name ?? '',
    enabled: values.enabled,
  };
  const secret = usesClientSecret(values) ? newSecret(values.client_secret) : undefined;
  if (secret !== undefined) body.client_secret = secret;
  const key = values.preset === 'apple' ? newSecret(values.apple_private_key) : undefined;
  if (key !== undefined) body.apple = { ...body.apple, private_key: key };
  return body;
}

/** Make the form values of a connection. The secret fields are always empty. */
export function connectionToValues(connection: Connection): ConnectionValues {
  const str = (value: unknown) => (typeof value === 'string' ? value : '');
  const saml = connection.saml && typeof connection.saml === 'object' ? connection.saml : {};
  const apple = connection.apple && typeof connection.apple === 'object' ? connection.apple : {};
  const preset = isPreset(connection.preset) ? connection.preset : '';
  const type: ConnectionType = connection.type === 'oauth2' || connection.type === 'saml' ? connection.type : 'oidc';
  return {
    // The update form keeps the type of the connection, also for a preset that the app does not know.
    preset: preset && PRESET_TYPES[preset] === type ? preset : '',
    type,
    name: str(connection.name),
    enabled: connection.enabled === true,
    // The default of the Admin API is true.
    button: connection.button !== false,
    domains: Array.isArray(connection.domains) ? connection.domains.filter((d) => typeof d === 'string').join('\n') : '',
    trust_email_verified: connection.trust_email_verified === true,
    client_id: str(connection.client_id),
    client_secret: '',
    issuer: str(connection.issuer),
    authorization_endpoint: str(connection.authorization_endpoint),
    token_endpoint: str(connection.token_endpoint),
    userinfo_endpoint: str(connection.userinfo_endpoint),
    scopes: Array.isArray(connection.scopes) ? connection.scopes.filter((s) => typeof s === 'string').join(' ') : '',
    mapping: formatMapping(connection.mapping),
    saml_metadata_source: str(saml.idp_metadata_xml) && !str(saml.idp_metadata_url) ? 'xml' : 'url',
    saml_idp_metadata_url: str(saml.idp_metadata_url),
    saml_idp_metadata_xml: str(saml.idp_metadata_xml),
    saml_entity_id: str(saml.entity_id),
    apple_team_id: str(apple.team_id),
    apple_key_id: str(apple.key_id),
    apple_private_key: '',
  };
}

/**
 * The update request: a JSON Merge Patch with the changed members only. A new client secret
 * or a new private key goes in the patch only if the person typed one. Else the patch has no
 * such member, and the server keeps the stored value.
 */
export function connectionPatch(base: Connection, values: ConnectionValues): ConnectionPatch {
  const patch = mergePatchOf(connectionMembers(connectionToValues(base)), connectionMembers(values)) as ConnectionPatch;
  // The form removed each domain: send an empty list, the default of the Admin API.
  if ((patch as { domains?: unknown }).domains === null) patch.domains = [];
  // A null apple member removes the stored private key. Remove only the members of the form.
  if ((patch as { apple?: unknown }).apple === null) patch.apple = { team_id: null, key_id: null };
  const secret = usesClientSecret(values) ? newSecret(values.client_secret) : undefined;
  if (secret !== undefined) patch.client_secret = secret;
  const key = values.preset === 'apple' ? newSecret(values.apple_private_key) : undefined;
  if (key !== undefined) patch.apple = { ...(patch.apple ?? {}), private_key: key };
  return patch;
}
