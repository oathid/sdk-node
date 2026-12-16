// The form of the hook migrate_credential of a tenant (oathid/sdk-node#107). The hook has two
// forms (a oneOf of admin.yaml): an HTTPS endpoint with a signing secret, or the directory
// module of the tenant ({"module": "directory"}). A read of the module form gives `module` and
// no `url`. The save is a JSON Merge Patch of `settings.hooks.migrate_credential` with If-Match.
// No React here, thus the unit tests can examine it.

import { mergePatchOf } from './api/merge-patch';
import type { HookFailurePolicy, MigrateCredentialHook, Tenant, TenantHooksPatch } from './api/types';
import { formatNumber } from './format';
import { t } from './i18n';

/** The slot of the directory module (LDAP and Active Directory). */
export const DIRECTORY_SLOT = 'directory';

/** The value of `module` of the module form. */
export const DIRECTORY_MODULE = 'directory';

/** The limits and the defaults of `timeout_ms` and `failure_policy` (HookConfig and ModuleHookConfig). */
export const HOOK_TIMEOUT_MIN = 100;
export const HOOK_TIMEOUT_MAX = 10000;
export const HOOK_TIMEOUT_DEFAULT = 2000;
export const HOOK_FAILURE_POLICIES: readonly HookFailurePolicy[] = ['fail_closed', 'fail_open'];

/** The maximum length of the URL of a hook in the form. */
const MAX_URL_LENGTH = 2048;

/** The form of the hook: no hook, an HTTPS endpoint, or the directory module. */
export type HookMode = 'none' | 'url' | 'module';
export const HOOK_MODES: readonly HookMode[] = ['none', 'url', 'module'];

export interface MigrateHookValues {
  mode: HookMode;
  url: string;
  /** Write only: the form is empty after each read and each save. */
  secret: string;
  timeout_ms: string;
  failure_policy: string;
}

export type MigrateHookField = keyof MigrateHookValues;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * The stored hook of a tenant, without a secret (a read never gives it), or null. The module form
 * has `module` and no `url`. A hook with `module` is the module form, also with a URL.
 */
export function storedHook(tenant: Tenant | null | undefined): MigrateCredentialHook | null {
  const hooks = tenant?.settings?.hooks;
  const hook = isObject(hooks) ? hooks.migrate_credential : undefined;
  if (!isObject(hook)) return null;
  const common: { timeout_ms?: number; failure_policy?: HookFailurePolicy } = {};
  if (typeof hook.timeout_ms === 'number') common.timeout_ms = hook.timeout_ms;
  if (hook.failure_policy === 'fail_closed' || hook.failure_policy === 'fail_open') common.failure_policy = hook.failure_policy;
  if (typeof hook.module === 'string' && hook.module !== '') return { module: DIRECTORY_MODULE, ...common };
  if (typeof hook.url === 'string' && hook.url !== '') return { url: hook.url, ...common };
  return null;
}

/** The form of a stored hook. */
export function hookMode(hook: MigrateCredentialHook | null): HookMode {
  if (!hook) return 'none';
  return 'module' in hook ? 'module' : 'url';
}

/** The module of the slot directory of the tenant, or "" if the slot has no module. */
export function directoryModule(tenant: Tenant | null | undefined): string {
  const modules = tenant?.settings?.modules;
  const id = isObject(modules) ? modules[DIRECTORY_SLOT] : undefined;
  return typeof id === 'string' ? id : '';
}

/** Make the form values of a tenant. */
export function migrateHookValues(tenant: Tenant): MigrateHookValues {
  const hook = storedHook(tenant);
  return {
    mode: hookMode(hook),
    url: hook && 'url' in hook ? hook.url : '',
    secret: '',
    timeout_ms: String(hook?.timeout_ms ?? HOOK_TIMEOUT_DEFAULT),
    failure_policy: hook?.failure_policy ?? 'fail_closed',
  };
}

/** The fields of the form, in the sequence of the page. The fields change with the form of the hook. */
export function migrateHookFields(values: MigrateHookValues): MigrateHookField[] {
  if (values.mode === 'url') return ['mode', 'url', 'secret', 'timeout_ms', 'failure_policy'];
  if (values.mode === 'module') return ['mode', 'timeout_ms', 'failure_policy'];
  return ['mode'];
}

const HOOK_POINTER = 'settings/hooks/migrate_credential';

/** The JSON Pointer paths of the problems of the server (without the first slash), to the fields of the form. */
export const MIGRATE_HOOK_POINTERS: Record<string, MigrateHookField> = {
  [HOOK_POINTER]: 'mode',
  [`${HOOK_POINTER}/module`]: 'mode',
  [`${HOOK_POINTER}/url`]: 'url',
  [`${HOOK_POINTER}/secret`]: 'secret',
  [`${HOOK_POINTER}/timeout_ms`]: 'timeout_ms',
  [`${HOOK_POINTER}/failure_policy`]: 'failure_policy',
};

/**
 * Tell if the text is an absolute https URL with a host, without a fragment. The text must start
 * with https:// in lowercase: the pattern of the contract is case sensitive.
 */
function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return value.startsWith('https://') && url.protocol === 'https:' && url.hostname !== '' && !value.includes('#');
  } catch {
    return false;
  }
}

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** Tell if the text is a Standard Webhooks secret: `whsec_` and 16 to 64 bytes in standard Base64. */
export function isHookSecret(value: string): boolean {
  if (!value.startsWith('whsec_')) return false;
  const encoded = value.slice('whsec_'.length);
  if (!BASE64.test(encoded)) return false;
  const bytes = (encoded.length / 4) * 3 - (encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0);
  return bytes >= 16 && bytes <= 64;
}

/** The text of the limits of the timeout, for example "from 100 to 10,000". */
export function timeoutLimits(): { min: string; max: string; default: string } {
  return { min: formatNumber(HOOK_TIMEOUT_MIN), max: formatNumber(HOOK_TIMEOUT_MAX), default: formatNumber(HOOK_TIMEOUT_DEFAULT) };
}

/**
 * Do a check of the values. `tenant` is the version that the form edits: a new HTTPS hook must
 * have a secret, and the module form must have a module in the slot directory.
 */
export function validateMigrateHook(values: MigrateHookValues, tenant: Tenant): Partial<Record<MigrateHookField, string>> {
  const errors: Partial<Record<MigrateHookField, string>> = {};
  if (!HOOK_MODES.includes(values.mode)) errors.mode = t('migrateHook.error.mode');
  if (values.mode === 'none') return errors;
  if (values.mode === 'url') {
    const url = values.url.trim();
    if (!url) errors.url = t('migrateHook.error.urlMissing');
    else if (!isHttpsUrl(url) || url.length > MAX_URL_LENGTH) errors.url = t('migrateHook.error.url');
    const secret = values.secret.trim();
    // A merge patch without a secret keeps the stored secret. Only the HTTPS form has a stored secret.
    if (!secret && hookMode(storedHook(tenant)) !== 'url') errors.secret = t('migrateHook.error.secretMissing');
    else if (secret && !isHookSecret(secret)) errors.secret = t('migrateHook.error.secret');
  }
  if (values.mode === 'module' && directoryModule(tenant) === '') errors.mode = t('migrateHook.error.noDirectory');
  const timeout = values.timeout_ms.trim();
  if (!/^\d+$/.test(timeout) || Number(timeout) < HOOK_TIMEOUT_MIN || Number(timeout) > HOOK_TIMEOUT_MAX) {
    errors.timeout_ms = t('migrateHook.error.timeout', timeoutLimits());
  }
  if (!(HOOK_FAILURE_POLICIES as readonly string[]).includes(values.failure_policy)) errors.failure_policy = t('migrateHook.error.policy');
  return errors;
}

/** The hook that the values give, or null for no hook. The URL form has the secret only if the person typed one. */
export function migrateHookRequest(values: MigrateHookValues): MigrateCredentialHook | null {
  const common = { timeout_ms: Number(values.timeout_ms.trim()), failure_policy: values.failure_policy as HookFailurePolicy };
  if (values.mode === 'module') return { module: DIRECTORY_MODULE, ...common };
  if (values.mode === 'url') {
    const secret = values.secret.trim();
    return { url: values.url.trim(), ...common, ...(secret ? { secret } : {}) };
  }
  return null;
}

/**
 * The PATCH of the tenant: a JSON Merge Patch of `settings.hooks.migrate_credential` with the
 * changes only. A change to the module form sends `url: null` and `module`. A change to the URL
 * form sends `module: null`, `url` and the secret. No hook sends null. Without a change, the
 * patch is empty.
 */
export function migrateHookPatch(tenant: Tenant, values: MigrateHookValues): TenantHooksPatch {
  const before = storedHook(tenant);
  const after = migrateHookRequest(values);
  const patch = mergePatchOf({ migrate_credential: before }, { migrate_credential: after });
  return Object.keys(patch).length > 0 ? ({ settings: { hooks: patch } } as TenantHooksPatch) : {};
}
