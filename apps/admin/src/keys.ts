// The logic of the pages for schemas, signing keys and API keys. No React here, thus
// the unit tests can examine it.
import type { ApiKeyCreate, ApiKeyRole, SigningKey, SigningKeyState } from './api/types';
import { formatValue } from './format';
import { t } from './i18n';
import { ALL_TENANTS } from './permissions';

/** The pattern of a schema ID (admin.yaml, IdentitySchemaCreate). */
export const SCHEMA_ID = /^sch_[0-9A-Za-z_]+$/;

/** The start text of the JSON field of the create schema form. */
export const SCHEMA_TEMPLATE = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "properties": {
    "email": {
      "type": "string",
      "format": "email",
      "x-oathid": { "identifier": "email" }
    }
  },
  "required": ["email"]
}
`;

export type SchemaJson = { ok: true; value: Record<string, unknown> } | { ok: false; error: 'empty' | 'syntax' | 'notObject' };

/** Read the JSON text of a schema. The schema must be a JSON object. */
export function parseSchemaJson(text: string): SchemaJson {
  if (text.trim() === '') return { ok: false, error: 'empty' };
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: 'syntax' };
  }
  if (!isObject(value)) return { ok: false, error: 'notObject' };
  return { ok: true, value };
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One trait of a schema: one member of the top-level "properties". */
export interface Trait {
  name: string;
  type: string;
  format: string;
  required: boolean;
  /** The identifier type of `"x-oathid": {"identifier": ...}`, else an empty text. */
  identifier: string;
}

/** List the traits of a schema, in the sequence of the document. */
export function schemaTraits(schema: unknown): Trait[] {
  if (!isObject(schema) || !isObject(schema.properties)) return [];
  const required = Array.isArray(schema.required) ? schema.required.filter((r): r is string => typeof r === 'string') : [];
  return Object.entries(schema.properties).map(([name, property]) => {
    const p = isObject(property) ? property : {};
    const extension = isObject(p['x-oathid']) ? p['x-oathid'] : {};
    return {
      name,
      type: p.type === undefined ? '' : formatValue(p.type),
      format: typeof p.format === 'string' ? p.format : '',
      required: required.includes(name),
      identifier: typeof extension.identifier === 'string' ? extension.identifier : '',
    };
  });
}

const STATE_ORDER: Record<string, number> = { current: 0, next: 1, previous: 2, retired: 3 };

/** Sort the signing keys: current, next, previous and retired, then by algorithm. */
export function sortSigningKeys(keys: SigningKey[]): SigningKey[] {
  return [...keys].sort(
    (a, b) => (STATE_ORDER[a.state] ?? 9) - (STATE_ORDER[b.state] ?? 9) || String(a.alg).localeCompare(String(b.alg)),
  );
}

export function keyStateLabel(state: SigningKeyState | string): string {
  switch (state) {
    case 'current':
      return t('keyState.current');
    case 'next':
      return t('keyState.next');
    case 'previous':
      return t('keyState.previous');
    case 'retired':
      return t('keyState.retired');
    default:
      return formatValue(state);
  }
}

export const ROLES: readonly ApiKeyRole[] = ['owner', 'tenant_admin', 'support_agent', 'auditor'];

export function roleLabel(role: ApiKeyRole | string): string {
  switch (role) {
    case 'owner':
      return t('role.owner');
    case 'tenant_admin':
      return t('role.tenantAdmin');
    case 'support_agent':
      return t('role.supportAgent');
    case 'auditor':
      return t('role.auditor');
    default:
      return formatValue(role);
  }
}

export function roleHint(role: ApiKeyRole): string {
  switch (role) {
    case 'owner':
      return t('role.owner.hint');
    case 'tenant_admin':
      return t('role.tenantAdmin.hint');
    case 'support_agent':
      return t('role.supportAgent.hint');
    case 'auditor':
      return t('role.auditor.hint');
  }
}

export interface ApiKeyValues {
  name: string;
  role: ApiKeyRole;
  /** "all": `tenant_ids` = `["*"]`. "selected": the tenants in tenant_ids. */
  access: 'all' | 'selected';
  tenant_ids: string[];
}

/**
 * Make the create request (admin.yaml, ApiKeyCreate). An owner key gets no tenants: it has all
 * tenants because of its role, and the API refuses a list. A key of a different role gets
 * `["*"]` for all tenants, or the selected tenants.
 */
export function toApiKeyRequest(values: ApiKeyValues): ApiKeyCreate {
  const body: ApiKeyCreate = { name: values.name.trim(), role: values.role };
  if (values.role !== 'owner') body.tenant_ids = values.access === 'all' ? [ALL_TENANTS] : [...values.tenant_ids];
  return body;
}

/**
 * The field that shows an error of the API on `tenant_ids`. It is the checkboxes of the selected
 * tenants, else the tenant access, else the role of an owner key. Thus each error shows.
 */
export function tenantErrorField(values: ApiKeyValues): 'role' | 'access' | 'tenant_ids' {
  if (values.role === 'owner') return 'role';
  return values.access === 'all' ? 'access' : 'tenant_ids';
}

/** The texts of the field error codes of the API on `tenant_ids` (admin.yaml, ApiKeyCreate). */
export function tenantErrorTexts(): Record<string, string> {
  return {
    required: t('apiKeyNew.error.tenantsMissing'),
    not_permitted: t('apiKeyNew.error.tenantsNotPermitted'),
  };
}

/**
 * The ID of the "Revoke" button of an API key. Each character that is not a letter, a digit
 * or "_" becomes "-", its code in hexadecimal and "-". Thus two keys never get the same ID.
 */
export function revokeButtonId(keyId: string): string {
  return `revoke-${keyId.replace(/[^A-Za-z0-9_]/g, (c) => `-${(c.codePointAt(0) ?? 0).toString(16)}-`)}`;
}
