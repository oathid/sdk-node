import { expect, type Page, type Route } from '@playwright/test';
import { OPERATIONS, principal as rolePrincipal } from './admin-roles-fixtures';
import type { GateScreen } from './screen-gates';

/*
 * The fixtures and the mocked Admin API of the pages for the directory module of a tenant
 * (oathid/sdk-node#107): the import from the directory and the hook migrate_credential. The
 * fixtures follow the schemas of openapi/admin.yaml. The mock keeps a version of the tenant: a
 * read gives the ETag "v<version>", and an update must send it in If-Match (else 412 or 428).
 * The mock applies the rules of the server to the hook: the module form must have a module in the
 * slot directory, a hook has a URL or a module, and a URL hook has a secret. The mock keeps the
 * secret, but no response has it. With a role, the mock refuses each operation that the role
 * cannot do with 403, from x-oathid-roles of openapi/admin.yaml.
 */

export const API_KEY = 'oak_test_d1r3ct0ry_4f8a2c1e9b';
const STORAGE_KEY = 'oathid.admin.apiKey';
export const TENANT = 'ten_01JACME';
export const T = `#/tenants/${TENANT}`;
export const TENANT_PATH = `/tenants/${TENANT}`;
export const IMPORTS = `${TENANT_PATH}/identity-imports`;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A test secret in the Standard Webhooks format. It is not a secret of a real system. */
export const HOOK_SECRET = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
export const LEGACY_URL = 'https://legacy.acme.example.com/migrate';

/** The hash route of a page of the tenant, for example "hooks/migrate-credential". */
export const tenantHash = (path: string) => (path ? `${T}/${path}` : T);

const now = '2026-12-16T10:00:00Z';

export function tenantFixture() {
  return {
    id: TENANT,
    slug: 'acme',
    name: 'Acme Corp',
    domain: 'id.acme.example.com',
    issuer: 'https://id.acme.example.com',
    ui_url: 'https://id.acme.example.com',
    settings: {
      sign_in_form: 'combined',
      modules: { 'keys.driver': 'keys.local', 'email.sender': 'email.smtp', directory: 'directory.ldap' } as Record<string, string>,
      module_config: {
        directory: {
          url: 'ldaps://ldap.acme.example.com',
          base_dn: 'ou=people,dc=acme,dc=example',
          bind_dn: 'cn=oathid,dc=acme,dc=example',
          bind_password: 'ldap_bind_password',
          user_filter: '(objectClass=inetOrgPerson)',
          login_attribute: 'mail',
          mapping: { email: 'mail', name: 'cn' },
        },
      } as Record<string, unknown>,
      hooks: { migrate_credential: { url: LEGACY_URL, timeout_ms: 2000, failure_policy: 'fail_closed' } } as Record<string, unknown>,
    },
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-01T09:00:00Z',
  };
}

export type TenantFixture = ReturnType<typeof tenantFixture>;

export function importFixtures(): Array<Record<string, unknown>> {
  return [
    {
      id: 'imp_01JDONE',
      state: 'completed',
      total: 3,
      passed: 3,
      failed: 0,
      skipped: 0,
      errors: [],
      errors_truncated: false,
      created_at: '2026-12-10T09:00:00Z',
      completed_at: '2026-12-10T09:02:00Z',
    },
  ];
}

export function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_9b1d`, ...extra };
}

/** The 409 of an import from the directory: the tenant has no directory module. */
export const DIRECTORY_CONFLICT = problem(409, 'The request conflicts with the current state.', 'conflict', {
  detail: 'the tenant has no directory module: select a module for the slot directory in settings.modules',
});

/** The 503 of an import from the directory: the response of the directory server was not correct. */
export const DIRECTORY_UNAVAILABLE = problem(503, 'The service is not available.', 'service_unavailable', {
  detail: 'the directory did not answer correctly: try again later',
});

export interface Recorded {
  method: string;
  path: string;
  headers: Record<string, string>;
  /** The JSON body, or undefined for a body that is not JSON. */
  body: unknown;
  text: string;
  status: number;
  operation: string | undefined;
}

export interface Override {
  method?: string;
  path: RegExp;
  status: number;
  body?: unknown;
  /** Use the override for this count of requests only. */
  times?: number;
}

export interface MockOptions {
  /** The role of GET /me. Without a role, GET /me gives 404, and the app shows all actions. */
  role?: string;
  /** Change the tenant fixture before the first read. */
  tenant?: (tenant: TenantFixture) => void;
  /** The warnings of the read of one tenant. */
  warnings?: string[];
  /** The versions of a new import job, one for each read. The last version stays. */
  importSequence?: Array<Record<string, unknown>>;
  overrides?: Override[];
}

/** The mocked Admin API of one test. */
export interface DirectoryApi {
  requests: Recorded[];
  /** The current tenant, as the server keeps it (with the secret of the hook). */
  tenant: () => Record<string, unknown>;
  /** The stored secret of the hook, or undefined. No response gives it. */
  hookSecret: () => string | undefined;
  /** Change the tenant as a different person does: its version goes up. */
  changeBehind: (change: Record<string, unknown>) => void;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON Merge Patch (RFC 7396), as the server applies it. */
function merge(target: unknown, patch: unknown): unknown {
  if (!isObject(patch)) return patch;
  const out: Record<string, unknown> = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = merge(out[key], value);
  }
  return out;
}

async function fulfill(route: Route, status: number, body: unknown, etag?: number): Promise<void> {
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    headers: etag === undefined ? {} : { ETag: `"v${etag}"` },
    body: body === undefined ? '' : JSON.stringify(body),
  });
}

/** Sign in: the app reads the API key from sessionStorage. */
export async function signIn(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, API_KEY]);
}

const HOOK_POINTER = '/settings/hooks/migrate_credential';

/** The field errors of the server for a hook after the merge (internal/admin/tenants.go of oathid). */
function hookErrors(hook: unknown, modules: Record<string, string>): Array<{ pointer: string; code: string; detail?: string }> {
  if (!isObject(hook)) return [];
  const errors: Array<{ pointer: string; code: string; detail?: string }> = [];
  const url = typeof hook.url === 'string' ? hook.url : '';
  const module = typeof hook.module === 'string' ? hook.module : '';
  if (module && !url) {
    if (module !== 'directory') errors.push({ pointer: `${HOOK_POINTER}/module`, code: 'invalid_enum' });
    else if (!modules.directory) {
      errors.push({ pointer: `${HOOK_POINTER}/module`, code: 'invalid', detail: 'select a module for the slot directory in settings.modules' });
    }
  } else {
    if (module) errors.push({ pointer: `${HOOK_POINTER}/module`, code: 'invalid', detail: 'give url or module, not the two' });
    if (!url) errors.push({ pointer: `${HOOK_POINTER}/url`, code: 'required' });
    else if (!url.startsWith('https://')) errors.push({ pointer: `${HOOK_POINTER}/url`, code: 'invalid_url' });
    if (typeof hook.secret !== 'string' || !hook.secret) errors.push({ pointer: `${HOOK_POINTER}/secret`, code: 'required' });
  }
  return errors;
}

/** The view of a tenant: the hook without its secret, with the defaults, as hookView of the server. */
function tenantView(data: Record<string, unknown>): Record<string, unknown> {
  const settings = isObject(data.settings) ? data.settings : {};
  const hooks = isObject(settings.hooks) ? settings.hooks : {};
  const hook = hooks.migrate_credential;
  const view: Record<string, unknown> = { ...hooks };
  if (isObject(hook)) {
    const { secret: _secret, ...rest } = hook;
    view.migrate_credential = { timeout_ms: 2000, failure_policy: 'fail_closed', ...rest };
  }
  return { ...data, settings: { ...settings, hooks: view } };
}

/** Mock the Admin API of the directory pages. */
export async function mockDirectoryApi(page: Page, options: MockOptions = {}): Promise<DirectoryApi> {
  const overrides = options.overrides ?? [];
  const remaining = overrides.map((o) => o.times ?? Number.POSITIVE_INFINITY);
  const requests: Recorded[] = [];
  const fixture = tenantFixture();
  options.tenant?.(fixture);
  // The stored URL hook of the fixture has a secret, as the server keeps it.
  const hook = fixture.settings.hooks.migrate_credential;
  if (isObject(hook) && typeof hook.url === 'string') hook.secret = 'whsec_c3RvcmVkLXNlY3JldC1vZi10aGUtaG9vaw==';
  const tenant = { version: 1, data: fixture as unknown as Record<string, unknown> };
  const jobs = new Map<string, Record<string, unknown>[]>();
  for (const job of importFixtures()) jobs.set(job.id as string, [job]);
  let created = 0;

  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const text = request.postDataBuffer()?.toString('utf8') ?? '';
    let body: unknown;
    try {
      body = text ? (JSON.parse(text) as unknown) : undefined;
    } catch {
      body = undefined;
    }
    const operation = OPERATIONS.find((o) => o.method === method && o.path.test(path));
    const send = (status: number, content: unknown, etag?: number) => {
      requests.push({ method, path, headers: request.headers(), body, text, status, operation: operation?.id });
      return fulfill(route, status, content, etag);
    };

    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return send(401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    if (path === '/me') {
      return options.role ? send(200, rolePrincipal(options.role)) : send(404, problem(404, 'Not found.', 'not_found'));
    }
    if (options.role && operation && !operation.roles.includes(options.role)) {
      return send(403, problem(403, 'The role of the API key cannot do this operation.', 'forbidden'));
    }
    const index = overrides.findIndex((o, i) => (o.method ?? 'GET') === method && o.path.test(path) && remaining[i]! > 0);
    if (index >= 0) {
      remaining[index]! -= 1;
      return send(overrides[index]!.status, overrides[index]!.body);
    }

    const [, tenantId, collection, itemId, extra] = path.split('/').filter(Boolean);
    if (tenantId !== TENANT || extra !== undefined) return send(404, problem(404, 'The resource does not exist.', 'not_found'));

    if (!collection) {
      if (method === 'GET') return send(200, { ...tenantView(tenant.data), warnings: options.warnings ?? [] }, tenant.version);
      if (method === 'PATCH') {
        const match = request.headers()['if-match'];
        if (!match) return send(428, problem(428, 'The request must send the If-Match header.', 'precondition_required'));
        if (match !== `"v${tenant.version}"`) return send(412, problem(412, 'The resource changed.', 'precondition_failed'));
        const next = merge(tenant.data, body) as Record<string, unknown>;
        const settings = next.settings as { modules?: Record<string, string>; hooks?: Record<string, unknown> };
        const errors = hookErrors(settings.hooks?.migrate_credential, settings.modules ?? {});
        if (errors.length > 0) return send(400, problem(400, 'The request is not valid.', 'validation_failed', { errors }));
        // The module form has no secret: the server removes a stored secret.
        const merged = settings.hooks?.migrate_credential;
        if (isObject(merged) && typeof merged.module === 'string') delete merged.secret;
        tenant.version += 1;
        tenant.data = { ...next, updated_at: now };
        // Only the read of one tenant gives the warnings.
        return send(200, tenantView(tenant.data), tenant.version);
      }
    }

    if (collection === 'identity-imports') {
      if (!itemId && method === 'GET') {
        return send(200, { data: [...jobs.values()].map((versions) => versions[0]), next_cursor: null });
      }
      if (!itemId && method === 'POST') {
        const type = request.headers()['content-type'] ?? '';
        if (type.startsWith('application/json')) {
          if (!isObject(body) || body.source !== 'directory') {
            return send(400, problem(400, 'The request is not valid.', 'validation_failed', { errors: [{ pointer: '/source', code: 'invalid_enum' }] }));
          }
        } else if (!type.startsWith('application/x-ndjson')) {
          return send(415, problem(415, 'The media type is not supported.', 'unsupported_media_type'));
        }
        created += 1;
        const id = `imp_01JDIR${created}`;
        const sequence = options.importSequence ?? [{ state: 'completed', total: 3, passed: 3, failed: 0, skipped: 0 }];
        const base = { id, state: 'queued', total: 3, passed: 0, failed: 0, skipped: 0, errors: [], errors_truncated: false, created_at: now, completed_at: null };
        jobs.set(id, sequence.map((version) => ({ ...base, ...version, id })));
        return send(202, base);
      }
      const versions = itemId ? jobs.get(itemId) : undefined;
      if (!versions) return send(404, problem(404, 'The import job does not exist.', 'not_found'));
      if (method === 'GET') return send(200, versions.length > 1 ? versions.shift()! : versions[0]!);
    }
    return send(404, problem(404, 'The resource does not exist.', 'not_found'));
  });

  return {
    requests,
    tenant: () => tenant.data,
    hookSecret: () => {
      const hooks = (tenant.data.settings as { hooks?: Record<string, unknown> }).hooks;
      const stored = hooks?.migrate_credential;
      return isObject(stored) && typeof stored.secret === 'string' ? stored.secret : undefined;
    },
    changeBehind: (change) => {
      tenant.version += 1;
      tenant.data = { ...(merge(tenant.data, change) as Record<string, unknown>), updated_at: now };
    },
  };
}

/** Wait until the page has no loading text. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** Sign in, mock the API and open a page of the tenant. Wait until the page has no loading text. */
export async function openDirectoryPage(page: Page, path: string, options: MockOptions = {}): Promise<DirectoryApi> {
  await signIn(page);
  const api = await mockDirectoryApi(page, options);
  await page.goto(`/${tenantHash(path)}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
  return api;
}

/** The requests of one method to one path. */
export function requestsOf(api: DirectoryApi, method: string, path: RegExp | string): Recorded[] {
  return api.requests.filter((r) => r.method === method && (typeof path === 'string' ? r.path === path : path.test(r.path)));
}

/** The requests that the mock refused because of the role. */
export function refused(api: DirectoryApi): string[] {
  return api.requests.filter((r) => r.status === 403).map((r) => `${r.method} ${r.path} (${r.operation ?? 'unknown'})`);
}

/**
 * A screen for describeScreenGates. The gates add "?locale=" to the path, and the admin app reads
 * the locale from the query, not from the hash. Thus the path is "/" and an init script adds the
 * hash of the route.
 */
export function directoryScreen(name: string, path: string, ready: (page: Page) => Promise<void>, options: MockOptions = {}): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await mockDirectoryApi(page, options);
      await page.addInitScript((hash) => {
        if (!location.hash) history.replaceState(null, '', hash);
      }, tenantHash(path));
    },
    ready: async (page) => {
      await settled(page);
      await ready(page);
    },
  };
}
