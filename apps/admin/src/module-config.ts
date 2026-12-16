// The module configuration of a tenant (oathid/sdk-node#79). The modules page makes a form
// for the configuration of each module from the JSON Schema of the module (config_schema of
// `GET /modules`). The form supports these keywords: type (string, integer, number, boolean),
// enum, format (uri, email), minimum, maximum, minLength, maxLength, pattern, default, title,
// description and required, with one level of properties. A member with
// "x-oathid-secret": true holds the name of a tenant secret, never a value. A member with
// "x-oathid-host": true holds the endpoint of the module: the core lets the module connect only to its host.
// No React here, thus the unit tests can examine it.
import { mergePatchOf } from './api/merge-patch';
import { isFullTenant, type Module, type Tenant, type TenantPatch, type TenantRead } from './api/types';
import { formatNumber } from './format';
import { t } from './i18n';

/** The value of a form field: text for an input or a select, true or false for a checkbox. */
export type FieldValue = string | boolean;

/** The values of the modules form, by field ID. */
export type ModuleValues = Record<string, FieldValue>;

export type SchemaFieldKind = 'string' | 'integer' | 'number' | 'boolean' | 'enum' | 'secret';

/** A member of a configuration schema that the form shows. */
export interface SchemaField {
  /** The name of the member in the configuration. */
  name: string;
  kind: SchemaFieldKind;
  /** The English title of the schema, or undefined. The page shows it as it is. */
  title: string | undefined;
  /** The English description of the schema, or undefined. The page shows it as it is. */
  description: string | undefined;
  required: boolean;
  /** The values of an enum. */
  options: Array<string | number | boolean>;
  format: 'uri' | 'email' | undefined;
  minimum: number | undefined;
  maximum: number | undefined;
  minLength: number | undefined;
  maxLength: number | undefined;
  pattern: string | undefined;
  /** True for the endpoint of the module ("x-oathid-host"). The module connects only to its host. */
  host: boolean;
  /** The default value of the schema, if it agrees with the type of the member. */
  default: string | number | boolean | undefined;
}

/** The fields of a configuration schema, and the members that the form cannot show. */
export interface SchemaForm {
  fields: SchemaField[];
  /** The members with a type or a structure that the form does not support, for example an object. */
  unsupported: string[];
}

/** A slot of the interface catalog and its modules, in the sequence of the catalog. */
export interface Slot {
  slot: string;
  modules: Module[];
  /** The module that the slot uses without a value in `settings.modules`, or null. */
  builtIn: Module | null;
}

/** The slot of the key driver. Its module cannot change after the creation of the tenant. */
export const KEY_DRIVER_SLOT = 'keys.driver';

const SECRET_KEYWORD = 'x-oathid-secret';
const HOST_KEYWORD = 'x-oathid-host';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const finite = (value: unknown): number | undefined => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const count = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

/** The JSON type of a member: the first type that is not "null". */
function typeOf(schema: Record<string, unknown>): string | undefined {
  const type = schema.type;
  if (typeof type === 'string') return type;
  if (Array.isArray(type)) return type.find((item): item is string => typeof item === 'string' && item !== 'null');
  return undefined;
}

function agrees(value: unknown, kind: 'string' | 'integer' | 'number' | 'boolean'): boolean {
  if (kind === 'string') return typeof value === 'string';
  if (kind === 'boolean') return typeof value === 'boolean';
  if (kind === 'integer') return typeof value === 'number' && Number.isSafeInteger(value);
  return typeof value === 'number' && Number.isFinite(value);
}

/** Make the fields of a configuration schema. A schema that is not an object gives no fields. */
export function schemaForm(schema: unknown): SchemaForm {
  const fields: SchemaField[] = [];
  const unsupported: string[] = [];
  if (!isObject(schema) || !isObject(schema.properties)) return { fields, unsupported };
  const required = Array.isArray(schema.required) ? schema.required.filter((n): n is string => typeof n === 'string') : [];
  for (const [name, raw] of Object.entries(schema.properties)) {
    if (!isObject(raw)) {
      unsupported.push(name);
      continue;
    }
    const options = Array.isArray(raw.enum)
      ? raw.enum.filter((v): v is string | number | boolean => ['string', 'number', 'boolean'].includes(typeof v))
      : [];
    const first = options[0];
    const type = typeOf(raw) ?? (first === undefined ? undefined : typeof first === 'number' ? 'number' : typeof first);
    if (type !== 'string' && type !== 'integer' && type !== 'number' && type !== 'boolean') {
      unsupported.push(name);
      continue;
    }
    const secret = raw[SECRET_KEYWORD] === true && type === 'string';
    const enumOptions = options.filter((v) => agrees(v, type));
    const kind: SchemaFieldKind = secret ? 'secret' : enumOptions.length > 0 ? 'enum' : type;
    const format = raw.format === 'uri' || raw.format === 'email' ? raw.format : undefined;
    const fallback = raw.default;
    fields.push({
      name,
      kind,
      title: text(raw.title),
      description: text(raw.description),
      required: required.includes(name),
      options: kind === 'enum' ? enumOptions : [],
      format: kind === 'string' ? format : undefined,
      minimum: finite(raw.minimum),
      maximum: finite(raw.maximum),
      minLength: count(raw.minLength),
      maxLength: count(raw.maxLength),
      pattern: text(raw.pattern),
      host: kind === 'string' && raw[HOST_KEYWORD] === true,
      default: fallback !== undefined && fallback !== null && agrees(fallback, type) ? (fallback as string | number | boolean) : undefined,
    });
  }
  return { fields, unsupported };
}

/** The slots of the catalog, in the sequence of the first module of each slot. A module without a slot is not in a slot. */
export function slotsOf(modules: readonly Module[]): Slot[] {
  const slots: Slot[] = [];
  for (const module of modules) {
    if (typeof module?.slot !== 'string' || module.slot === '' || typeof module.id !== 'string') continue;
    let slot = slots.find((s) => s.slot === module.slot);
    if (!slot) {
      slot = { slot: module.slot, modules: [], builtIn: null };
      slots.push(slot);
    }
    slot.modules.push(module);
    if (module.built_in === true && !slot.builtIn) slot.builtIn = module;
  }
  return slots;
}

/** The field ID of the module select of a slot. */
export const moduleFieldId = (slot: string) => `module-${slot}`;
/** The ID of the configuration group of a slot. An error of the full configuration goes to it. */
export const configGroupId = (slot: string) => `config-${slot}`;
/** The field ID of a member of the configuration of a slot. */
export const configFieldId = (slot: string, name: string) => `config-${slot}-${name}`;

/** The stored module of each slot (`settings.modules`). The response gives each slot that has a module. */
export function storedModules(tenant: Tenant): Record<string, string> {
  const raw = tenant.settings?.modules;
  const out: Record<string, string> = {};
  if (!isObject(raw)) return out;
  for (const [slot, id] of Object.entries(raw)) if (typeof id === 'string' && id !== '') out[slot] = id;
  return out;
}

/** The stored configuration of each slot (`settings.module_config`). */
export function storedConfig(tenant: Tenant): Record<string, Record<string, unknown>> {
  const raw = tenant.settings?.module_config;
  const out: Record<string, Record<string, unknown>> = {};
  if (!isObject(raw)) return out;
  for (const [slot, config] of Object.entries(raw)) if (isObject(config)) out[slot] = config;
  return out;
}

/** The module of a slot for the tenant: the stored module, else the built-in module, else "" (no module). */
export function currentModule(slot: Slot, tenant: Tenant): string {
  return storedModules(tenant)[slot.slot] ?? slot.builtIn?.id ?? '';
}

export function moduleOf(slot: Slot, id: string): Module | undefined {
  return slot.modules.find((m) => m.id === id);
}

/** The text of a value for an input or a select. */
function fieldText(field: SchemaField, value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  // A value of a different type: the form shows its JSON, and the check of the form refuses it.
  return field.kind === 'string' ? JSON.stringify(value) : '';
}

/**
 * The values of the configuration fields of a module. A member without a value shows the
 * default of the schema. `config` is the stored configuration, if the module is the stored
 * module of the slot.
 */
export function configValues(slot: string, module: Module | undefined, config: Record<string, unknown> | undefined): ModuleValues {
  const values: ModuleValues = {};
  if (!module) return values;
  for (const field of schemaForm(module.config_schema).fields) {
    const stored = config && Object.hasOwn(config, field.name) ? config[field.name] : undefined;
    const value = stored === undefined ? field.default : stored;
    values[configFieldId(slot, field.name)] = field.kind === 'boolean' ? value === true : fieldText(field, value);
  }
  return values;
}

/** The values of the form for a version of the tenant. */
export function moduleValues(slots: readonly Slot[], tenant: Tenant): ModuleValues {
  const config = storedConfig(tenant);
  const values: ModuleValues = {};
  for (const slot of slots) {
    const id = currentModule(slot, tenant);
    values[moduleFieldId(slot.slot)] = id;
    Object.assign(values, configValues(slot.slot, moduleOf(slot, id), config[slot.slot]));
  }
  return values;
}

/**
 * Select a different module for a slot. The configuration fields of the slot change to the
 * fields of the new module. If the new module is the stored module, they get the stored
 * configuration again.
 */
export function changeModule(values: ModuleValues, slot: Slot, id: string, tenant: Tenant): ModuleValues {
  const next: ModuleValues = { ...values };
  for (const module of slot.modules) {
    for (const field of schemaForm(module.config_schema).fields) delete next[configFieldId(slot.slot, field.name)];
  }
  next[moduleFieldId(slot.slot)] = id;
  const stored = id === currentModule(slot, tenant) ? storedConfig(tenant)[slot.slot] : undefined;
  return { ...next, ...configValues(slot.slot, moduleOf(slot, id), stored) };
}

/** The field IDs of the form, in the sequence of the page: the module, then the configuration of each slot. */
export function moduleFieldIds(slots: readonly Slot[]): string[] {
  const ids: string[] = [];
  for (const slot of slots) {
    ids.push(moduleFieldId(slot.slot), configGroupId(slot.slot));
    for (const module of slot.modules) {
      for (const field of schemaForm(module.config_schema).fields) {
        const id = configFieldId(slot.slot, field.name);
        if (!ids.includes(id)) ids.push(id);
      }
    }
  }
  return ids;
}

/**
 * The field of each JSON Pointer of a 400 response (without the first slash):
 * `/settings/modules/<slot>` goes to the module select, `/settings/module_config/<slot>` to
 * the configuration group, and `/settings/module_config/<slot>/<name>` to the field of the member.
 */
export function modulePointers(slots: readonly Slot[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const slot of slots) {
    map[`settings/modules/${slot.slot}`] = moduleFieldId(slot.slot);
    map[`settings/module_config/${slot.slot}`] = configGroupId(slot.slot);
    for (const module of slot.modules) {
      for (const field of schemaForm(module.config_schema).fields) {
        map[`settings/module_config/${slot.slot}/${field.name}`] = configFieldId(slot.slot, field.name);
      }
    }
  }
  return map;
}

const INTEGER = /^-?\d+$/;
/** A JSON number. JavaScript shows a very small or a very large number with an exponent, for example 1e-7. */
const NUMBER = /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** The JSON value of a text field, or undefined if the text is not a value of the type. */
function parse(field: SchemaField, value: string): string | number | boolean | undefined {
  if (field.kind === 'integer') return INTEGER.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : undefined;
  if (field.kind === 'number') return NUMBER.test(value) && Number.isFinite(Number(value)) ? Number(value) : undefined;
  if (field.kind === 'enum') return field.options.find((option) => String(option) === value);
  return value;
}

/** The length of a text in Unicode code points, as JSON Schema counts it. */
const codePoints = (value: string) => [...value].length;

function matches(pattern: string, value: string): boolean {
  try {
    return new RegExp(pattern, 'u').test(value);
  } catch {
    // The server examines the pattern of the schema. The form ignores a pattern that it cannot read.
    return true;
  }
}

/** An absolute URL with a host. Thus "sms.example.com:8443/send" is not a URL with the scheme "sms.example.com". */
function isUri(value: string): boolean {
  try {
    return new URL(value).host !== '';
  } catch {
    return false;
  }
}

/** The error text of a field, or undefined if its value agrees with the schema. */
export function fieldError(field: SchemaField, value: FieldValue | undefined): string | undefined {
  if (field.kind === 'boolean') return undefined;
  const raw = typeof value === 'string' ? value : '';
  const select = field.kind === 'enum' || field.kind === 'secret';
  if (raw === '') return field.required ? t(select ? 'schemaField.error.select' : 'field.error.required') : undefined;
  const parsed = parse(field, raw);
  if (parsed === undefined) {
    if (field.kind === 'integer') return t('schemaField.error.integer');
    if (field.kind === 'number') return t('schemaField.error.number');
    return t('schemaField.error.option');
  }
  if (typeof parsed === 'number') {
    if (field.minimum !== undefined && parsed < field.minimum) return t('schemaField.error.minimum', { minimum: formatNumber(field.minimum) });
    if (field.maximum !== undefined && parsed > field.maximum) return t('schemaField.error.maximum', { maximum: formatNumber(field.maximum) });
    return undefined;
  }
  if (field.kind !== 'string' && field.kind !== 'secret') return undefined;
  const length = codePoints(raw);
  if (field.minLength !== undefined && length < field.minLength) {
    return t('schemaField.error.minLength', { minLength: formatNumber(field.minLength) });
  }
  if (field.maxLength !== undefined && length > field.maxLength) {
    return t('schemaField.error.maxLength', { maxLength: formatNumber(field.maxLength) });
  }
  if (field.format === 'uri' && !isUri(raw)) return t('schemaField.error.uri');
  if (field.format === 'email' && !EMAIL.test(raw)) return t('schemaField.error.email');
  if (field.pattern !== undefined && !matches(field.pattern, raw)) return t('schemaField.error.pattern', { pattern: field.pattern });
  return undefined;
}

/** The check of the form: the configuration of the selected module of each slot. */
export function validateModules(slots: readonly Slot[], values: ModuleValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const slot of slots) {
    const id = values[moduleFieldId(slot.slot)];
    const module = typeof id === 'string' ? moduleOf(slot, id) : undefined;
    if (!module) continue;
    for (const field of schemaForm(module.config_schema).fields) {
      const fieldId = configFieldId(slot.slot, field.name);
      const error = fieldError(field, values[fieldId]);
      if (error) errors[fieldId] = error;
    }
  }
  return errors;
}

/**
 * The value of a member in the configuration, or undefined for no member. An optional member
 * that the stored configuration does not have, and whose value is the default, stays out:
 * thus the module uses its default, and the patch has no change that the person did not make.
 */
function memberValue(field: SchemaField, value: FieldValue | undefined, base: Record<string, unknown>): unknown {
  const kept = field.required || Object.hasOwn(base, field.name);
  if (field.kind === 'boolean') {
    const on = value === true;
    return kept || on !== (field.default ?? false) ? on : undefined;
  }
  const raw = typeof value === 'string' ? value : '';
  if (raw === '') return undefined;
  const parsed = parse(field, raw) ?? raw;
  return !kept && field.default !== undefined && parsed === field.default ? undefined : parsed;
}

/**
 * The configuration of a slot from the values of the form. If the module does not change, the
 * members that the form does not show stay. A different module starts with an empty configuration.
 */
function slotConfig(slot: Slot, values: ModuleValues, tenant: Tenant): Record<string, unknown> {
  const id = values[moduleFieldId(slot.slot)];
  const same = id === currentModule(slot, tenant);
  const base = same ? (storedConfig(tenant)[slot.slot] ?? {}) : {};
  const module = typeof id === 'string' ? moduleOf(slot, id) : undefined;
  // The catalog does not have the module: keep its stored configuration.
  if (!module) return { ...base };
  const { fields } = schemaForm(module.config_schema);
  // The values of the form for the stored configuration. A field with the same value did not change.
  const shown = same ? configValues(slot.slot, module, base) : {};
  const config: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(base)) if (!fields.some((f) => f.name === name)) config[name] = value;
  for (const field of fields) {
    const id = configFieldId(slot.slot, field.name);
    if (same && values[id] === shown[id]) {
      // The person did not change the field: keep the stored value as it is, also a value of a different type.
      if (Object.hasOwn(base, field.name)) config[field.name] = base[field.name];
      continue;
    }
    const value = memberValue(field, values[id], base);
    if (value !== undefined) config[field.name] = value;
  }
  return config;
}

/**
 * The PATCH of the tenant: a JSON Merge Patch of `settings.modules` and `settings.module_config`.
 * The patch has only the changes. A slot without configuration gets null in module_config,
 * which removes its stored configuration. The patch never removes the module of a slot.
 */
export function modulesPatch(slots: readonly Slot[], tenant: Tenant, values: ModuleValues): TenantPatch {
  const beforeModules = storedModules(tenant);
  const beforeConfig = storedConfig(tenant);
  const afterModules = { ...beforeModules };
  const afterConfig: Record<string, Record<string, unknown>> = { ...beforeConfig };
  for (const slot of slots) {
    const id = values[moduleFieldId(slot.slot)];
    if (typeof id === 'string' && id !== '' && id !== currentModule(slot, tenant)) afterModules[slot.slot] = id;
    const config = slotConfig(slot, values, tenant);
    if (Object.keys(config).length > 0) afterConfig[slot.slot] = config;
    else delete afterConfig[slot.slot];
  }
  const patch = mergePatchOf({ modules: beforeModules, module_config: beforeConfig }, { modules: afterModules, module_config: afterConfig });
  return Object.keys(patch).length > 0 ? { settings: patch as NonNullable<TenantPatch['settings']> } : {};
}

/** The hint of a field from its schema: the type, the range, the length, the format and the default. */
export function constraintHint(field: SchemaField): string {
  const parts: string[] = [];
  if (field.kind === 'integer') parts.push(t('schemaField.hint.integer'));
  if (field.kind === 'number') parts.push(t('schemaField.hint.number'));
  if (field.minimum !== undefined) parts.push(t('schemaField.hint.minimum', { minimum: formatNumber(field.minimum) }));
  if (field.maximum !== undefined) parts.push(t('schemaField.hint.maximum', { maximum: formatNumber(field.maximum) }));
  if (field.minLength !== undefined && (field.kind === 'string' || field.kind === 'secret')) {
    parts.push(t('schemaField.hint.minLength', { minLength: formatNumber(field.minLength) }));
  }
  if (field.maxLength !== undefined && (field.kind === 'string' || field.kind === 'secret')) {
    parts.push(t('schemaField.hint.maxLength', { maxLength: formatNumber(field.maxLength) }));
  }
  if (field.format === 'uri') parts.push(t('schemaField.hint.uri'));
  if (field.format === 'email') parts.push(t('schemaField.hint.email'));
  if (field.host) parts.push(t('schemaField.hint.host'));
  if (field.kind === 'secret') parts.push(t('schemaField.hint.secret'));
  if (field.default !== undefined && field.kind !== 'secret') {
    const value = typeof field.default === 'number' ? formatNumber(field.default) : String(field.default);
    parts.push(t('schemaField.hint.default', { value }));
  }
  return parts.join(' ');
}

/** The warning codes of a tenant. Only the read of one full tenant gives them: a TenantSummary has none. */
export function tenantWarnings(tenant: TenantRead | null | undefined): string[] {
  const raw = isFullTenant(tenant) ? tenant.warnings : undefined;
  return Array.isArray(raw) ? raw.filter((code): code is string => typeof code === 'string' && code !== '') : [];
}

/** The keys of the warning codes that the app knows. */
const WARNING_KEYS: Record<string, string> = {
  breached_passwords_missing: 'warning.breached_passwords_missing',
  migrate_credential_timing: 'warning.migrate_credential_timing',
  sms_smpp_plaintext: 'warning.sms_smpp_plaintext',
};

/** The text of a warning code. A code that the app does not know gets a generic text. The page shows the code after the text. */
export function warningText(code: string): string {
  const key = WARNING_KEYS[code];
  return key ? t(key) : t('warning.unknown');
}
