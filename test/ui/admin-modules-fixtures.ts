import { expect, type Page, type Route } from '@playwright/test';
import { flowDefinitionFixtures } from './admin-config-fixtures';
import { OPERATIONS, principal as rolePrincipal, type Principal } from './admin-roles-fixtures';
import type { GateScreen } from './screen-gates';

/*
 * The fixtures and the mocked Admin API of the module and secret pages of the admin app
 * (oathid/sdk-node#79). The fixtures follow the schemas of openapi/admin.yaml: GET /modules,
 * the tenant with settings.modules, settings.module_config and warnings, and the secrets of
 * the tenant. The mock keeps a version of the tenant and of each flow definition. A read
 * gives the ETag "v<version>", and an update must send it in If-Match (else 412 or 428).
 * With a credential, the mock refuses each operation that the role cannot do with 403, from
 * x-oathid-roles of openapi/admin.yaml. No response of the mock has a secret value.
 */

export const API_KEY = 'oak_test_m0dul3s_4f8a2c1e9b7d';
const STORAGE_KEY = 'oathid.admin.apiKey';
export const TENANT = 'ten_01JACME';
export const T = `#/tenants/${TENANT}`;
/** A fake account ID. It does not have the form of a real Twilio SID, thus no secret scanner finds it. */
export const ACCOUNT_SID = 'AC_test_acme';

/** The hash route of a page of the tenant, for example "modules" or "secrets". */
export const tenantHash = (path: string) => (path ? `${T}/${path}` : T);

const now = '2026-12-15T10:00:00Z';

/** The module catalog of the mock: three slots, a module that the deployment refuses, and a module without a slot. */
export function moduleFixtures() {
  return [
    { id: 'keys.local', slot: 'keys.driver', name: 'Local keys', interface: 'keys.Driver/v1', built_in: true, permitted: true, config_schema: null },
    { id: 'email.smtp', slot: 'email.sender', name: 'SMTP', interface: 'email.Sender/v1', built_in: true, permitted: true, config_schema: null },
    { id: 'sms.console', slot: 'sms.provider', name: 'Console', interface: 'sms.Sender/v1', built_in: false, permitted: false, config_schema: null },
    {
      id: 'sms.twilio',
      slot: 'sms.provider',
      name: 'Twilio',
      interface: 'sms.Sender/v1',
      built_in: false,
      permitted: true,
      config_schema: {
        type: 'object',
        properties: {
          account_sid: {
            type: 'string',
            title: 'Account SID',
            description: 'The SID of the Twilio account.',
            pattern: '^AC[A-Za-z0-9_]+$',
          },
          auth_token: { type: 'string', title: 'Auth token', 'x-oathid-secret': true },
          messaging_service_sid: { type: 'string', title: 'Messaging service SID' },
        },
        required: ['account_sid', 'auth_token'],
        additionalProperties: false,
      },
    },
    {
      id: 'sms.http',
      slot: 'sms.provider',
      name: 'HTTP gateway',
      interface: 'sms.Sender/v1',
      built_in: false,
      permitted: true,
      config_schema: {
        type: 'object',
        properties: {
          url: { type: 'string', format: 'uri', title: 'Endpoint URL', 'x-oathid-host': true },
          method: { type: 'string', enum: ['POST', 'PUT'], default: 'POST', title: 'HTTP method' },
          timeout_ms: { type: 'integer', minimum: 100, maximum: 10000, default: 2000, title: 'Timeout' },
          rate: { type: 'number', minimum: 0.5, maximum: 100, title: 'Messages each second' },
          retry: { type: 'boolean', default: true, title: 'Send again after a failure' },
          token: { type: 'string', 'x-oathid-secret': true, title: 'API token' },
          contact: { type: 'string', format: 'email', title: 'Contact address' },
          sender: { type: 'string', minLength: 3, maxLength: 11, title: 'Sender name' },
        },
        required: ['url', 'token'],
        additionalProperties: false,
      },
    },
    { id: 'social.google', slot: null, name: 'Google', interface: 'social.Provider/v1', built_in: false, permitted: true, config_schema: null },
  ];
}

export function tenantFixture(warnings: string[] = []) {
  return {
    id: TENANT,
    slug: 'acme',
    name: 'Acme Corp',
    domain: 'id.acme.example.com',
    issuer: 'https://id.acme.example.com',
    ui_url: 'https://id.acme.example.com',
    settings: {
      sign_in_form: 'combined',
      modules: { 'keys.driver': 'keys.local', 'email.sender': 'email.smtp', 'sms.provider': 'sms.twilio' },
      module_config: { 'sms.provider': { account_sid: ACCOUNT_SID, auth_token: 'twilio_auth_token' } },
    },
    warnings,
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-01T09:00:00Z',
  };
}

export function secretFixtures() {
  return [
    { name: 'twilio_auth_token', created_at: '2026-12-01T09:00:00Z', updated_at: '2026-12-02T09:30:00Z' },
    { name: 'sms_api_token', created_at: '2026-12-03T09:00:00Z', updated_at: '2026-12-03T09:00:00Z' },
  ];
}

export function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_5d2e`, ...extra };
}

export interface Recorded {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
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
  /** The credential of GET /me. Null: the server has no GET /me (404), and the app shows all actions. */
  me?: Principal | null;
  /** The warnings of the read of the tenant. */
  warnings?: string[];
  /** Change the tenant fixture before the first read. */
  tenant?: (tenant: ReturnType<typeof tenantFixture>) => void;
  overrides?: Override[];
}

/** The mocked Admin API of one test. */
export interface ModulesApi {
  requests: Recorded[];
  /** Change the tenant as a different person does: its version goes up. */
  changeBehind: (change: Record<string, unknown>) => void;
  /** The current tenant, as the server keeps it. */
  tenant: () => Record<string, unknown>;
  /** The names of the secrets, and the values that the mock got. A test makes sure that the page does not show them. */
  secrets: () => Array<{ name: string; value: string | undefined }>;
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

/** The credential of a role for all tenants. */
export const principal = (role: string) => rolePrincipal(role);

/** Mock the Admin API of the module and secret pages. */
export async function mockModulesApi(page: Page, options: MockOptions = {}): Promise<ModulesApi> {
  const me = options.me === undefined ? null : options.me;
  const overrides = options.overrides ?? [];
  const remaining = overrides.map((o) => o.times ?? Number.POSITIVE_INFINITY);
  const requests: Recorded[] = [];
  const fixture = tenantFixture(options.warnings ?? []);
  options.tenant?.(fixture);
  const { warnings, ...stored } = fixture;
  const tenant = { version: 1, data: stored as Record<string, unknown> };
  const secrets = new Map<string, { created_at: string; updated_at: string; value: string | undefined }>(
    secretFixtures().map((s) => [s.name, { created_at: s.created_at, updated_at: s.updated_at, value: undefined }]),
  );
  const flows = new Map(Object.entries(flowDefinitionFixtures()).map(([type, data]) => [type, { version: 1, data }]));

  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const raw = request.postData();
    const body = raw ? (JSON.parse(raw) as unknown) : undefined;
    const operation = OPERATIONS.find((o) => o.method === method && o.path.test(path));
    const send = (status: number, content: unknown, etag?: number) => {
      requests.push({ method, path, headers: request.headers(), body, status, operation: operation?.id });
      return fulfill(route, status, content, etag);
    };

    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return send(401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    if (path === '/me') return me ? send(200, me) : send(404, problem(404, 'Not found.', 'not_found'));
    if (me && operation && !operation.roles.includes(me.role)) {
      return send(403, problem(403, 'The role of the API key cannot do this operation.', 'forbidden'));
    }
    const index = overrides.findIndex((o, i) => (o.method ?? 'GET') === method && o.path.test(path) && remaining[i]! > 0);
    if (index >= 0) {
      remaining[index]! -= 1;
      return send(overrides[index]!.status, overrides[index]!.body);
    }

    if (path === '/modules' && method === 'GET') return send(200, { data: moduleFixtures(), next_cursor: null });
    if (path === '/tenants' && method === 'GET') return send(200, { data: [tenant.data], next_cursor: null });
    const [, tenantId, collection, itemId, extra] = path.split('/').filter(Boolean);
    if (tenantId !== TENANT || extra !== undefined) return send(404, problem(404, 'The resource does not exist.', 'not_found'));

    if (!collection) {
      if (method === 'GET') return send(200, { ...tenant.data, warnings }, tenant.version);
      if (method === 'PATCH') {
        const match = request.headers()['if-match'];
        if (!match) return send(428, problem(428, 'The request must send the If-Match header.', 'precondition_required'));
        if (match !== `"v${tenant.version}"`) return send(412, problem(412, 'The resource changed.', 'precondition_failed'));
        tenant.version += 1;
        tenant.data = { ...(merge(tenant.data, body) as Record<string, unknown>), updated_at: now };
        // Only the read of one tenant gives the warnings.
        return send(200, tenant.data, tenant.version);
      }
    }

    if (collection === 'secrets') {
      if (!itemId && method === 'GET') {
        const data = [...secrets.entries()].map(([name, s]) => ({ name, created_at: s.created_at, updated_at: s.updated_at }));
        return send(200, { data, next_cursor: null });
      }
      if (itemId && method === 'PUT') {
        if (!/^[a-z][a-z0-9_.-]{0,62}$/.test(itemId)) {
          return send(400, problem(400, 'The request is not valid.', 'validation_failed', { errors: [{ pointer: '/name', code: 'invalid' }] }));
        }
        const value = isObject(body) && typeof body.value === 'string' ? body.value : undefined;
        if (value === undefined) {
          return send(400, problem(400, 'The request is not valid.', 'validation_failed', { errors: [{ pointer: '/value', code: 'required' }] }));
        }
        const old = secrets.get(itemId);
        const secret = { created_at: old?.created_at ?? now, updated_at: now, value };
        secrets.set(itemId, secret);
        return send(200, { name: itemId, created_at: secret.created_at, updated_at: secret.updated_at });
      }
      if (itemId && method === 'DELETE') {
        if (!secrets.has(itemId)) return send(404, problem(404, 'The secret does not exist.', 'not_found'));
        const config = (tenant.data.settings as { module_config?: Record<string, Record<string, unknown>> }).module_config ?? {};
        const used = Object.entries(config).filter(([, c]) => Object.values(c).includes(itemId));
        if (used.length > 0) {
          return send(
            409,
            problem(409, 'The resource is in use.', 'conflict', {
              detail: `the module configuration of the slot ${used.map(([slot]) => slot).join(', ')} names the secret`,
            }),
          );
        }
        secrets.delete(itemId);
        return send(204, undefined);
      }
    }

    if (collection === 'flow-definitions' && itemId) {
      const flow = flows.get(itemId);
      if (!flow) return send(404, problem(404, 'The resource does not exist.', 'not_found'));
      if (method === 'GET') return send(200, flow.data, flow.version);
      if (method === 'PUT') {
        const match = request.headers()['if-match'];
        if (!match) return send(428, problem(428, 'The request must send the If-Match header.', 'precondition_required'));
        if (match !== `"v${flow.version}"`) return send(412, problem(412, 'The resource changed.', 'precondition_failed'));
        flow.version += 1;
        flow.data = { type: itemId, ...(body as Record<string, unknown>), updated_at: now };
        return send(200, flow.data, flow.version);
      }
    }
    return send(404, problem(404, 'The resource does not exist.', 'not_found'));
  });

  return {
    requests,
    changeBehind: (change) => {
      tenant.version += 1;
      tenant.data = { ...(merge(tenant.data, change) as Record<string, unknown>), updated_at: now };
    },
    tenant: () => tenant.data,
    secrets: () => [...secrets.entries()].map(([name, s]) => ({ name, value: s.value })),
  };
}

/** Sign in, mock the API and open a page of the tenant. Wait until the page has no loading status. */
export async function openModulesPage(page: Page, path: string, options: MockOptions = {}): Promise<ModulesApi> {
  await signIn(page);
  const api = await mockModulesApi(page, options);
  await page.goto(`/${tenantHash(path)}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
  return api;
}

/** Wait until the page has no loading text. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** The requests of one method to one path. */
export function requestsOf(api: ModulesApi, method: string, path: RegExp | string): Recorded[] {
  return api.requests.filter((r) => r.method === method && (typeof path === 'string' ? r.path === path : path.test(r.path)));
}

/** The requests that the mock refused because of the role. */
export function refused(api: ModulesApi): string[] {
  return api.requests.filter((r) => r.status === 403).map((r) => `${r.method} ${r.path} (${r.operation ?? 'unknown'})`);
}

/**
 * A screen of the admin app for describeScreenGates. The gates add "?locale=" to the path, and
 * the admin app reads the locale from the query, not from the hash. Thus the path is "/" and an
 * init script adds the hash of the route.
 */
export function modulesScreen(name: string, path: string, ready: (page: Page) => Promise<void>, options: MockOptions = {}): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await mockModulesApi(page, options);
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
