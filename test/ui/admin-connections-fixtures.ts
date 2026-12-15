import { expect, type Page, type Route } from '@playwright/test';
import { OPERATIONS, principal } from './admin-roles-fixtures';
import type { GateScreen } from './screen-gates';

/*
 * The fixtures and the mocked Admin API of the pages for connections and identity imports
 * (oathid/sdk-node#15). The fixtures follow the schemas of openapi/admin.yaml. The mock keeps
 * a version of each connection: a read gives the ETag "v<version>", and an update must send
 * it in If-Match. The mock keeps no secret: a create or an update with `client_secret` or
 * `apple.private_key` sets `client_secret_set` or `apple.private_key_set`, as the server does.
 */

export const API_KEY = 'oak_test_4f8a2c1e9b7d6a5f';
const STORAGE_KEY = 'oathid.admin.apiKey';
export const TENANT = 'ten_01JACME';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISSUER = 'https://id.acme.example.com';

/** The hash route of a page of the tenant, for example "connections". */
export const tenantHash = (path: string) => `#/tenants/${TENANT}/${path}`;

const callbackUrl = (id: string) => `${ISSUER}/v1/connections/${id}/callback`;
const samlMetadataUrl = (id: string) => `${ISSUER}/v1/connections/${id}/saml/metadata`;

export function connectionFixtures(): Array<Record<string, unknown>> {
  return [
    {
      id: 'con_01JGOOGLE',
      type: 'oidc',
      preset: 'google',
      name: 'Google',
      enabled: true,
      button: true,
      domains: [],
      trust_email_verified: true,
      client_id: '1234-acme.apps.googleusercontent.com',
      client_secret_set: true,
      issuer: 'https://accounts.google.com',
      scopes: ['openid', 'email', 'profile'],
      mapping: { email: 'email', name: 'name' },
      callback_url: callbackUrl('con_01JGOOGLE'),
      created_at: '2026-12-01T09:00:00Z',
      updated_at: '2026-12-01T09:00:00Z',
    },
    {
      id: 'con_01JAPPLE',
      type: 'oidc',
      preset: 'apple',
      name: 'Apple',
      enabled: false,
      button: true,
      domains: [],
      trust_email_verified: true,
      client_id: 'com.acme.web',
      client_secret_set: false,
      issuer: 'https://appleid.apple.com',
      scopes: ['openid', 'email', 'name'],
      mapping: { email: 'email' },
      apple: { team_id: 'ACME123456', key_id: 'KEY9876543', private_key_set: true },
      callback_url: callbackUrl('con_01JAPPLE'),
      created_at: '2026-12-02T09:00:00Z',
      updated_at: '2026-12-02T09:00:00Z',
    },
    {
      id: 'con_01JSAML',
      type: 'saml',
      preset: null,
      name: 'Acme staff SSO',
      enabled: true,
      button: false,
      domains: ['acme.example.com'],
      trust_email_verified: false,
      client_secret_set: false,
      saml: { idp_metadata_url: 'https://sso.acme.example.com/metadata', entity_id: 'https://sso.acme.example.com' },
      mapping: { email: 'urn:oid:0.9.2342.19200300.100.1.3' },
      callback_url: callbackUrl('con_01JSAML'),
      saml_metadata_url: samlMetadataUrl('con_01JSAML'),
      created_at: '2026-12-03T09:00:00Z',
      updated_at: '2026-12-03T09:00:00Z',
      // A member that the app does not know: the read page shows it in "Other fields".
      sort_order: 3,
    },
  ];
}

export function importFixtures(): Array<Record<string, unknown>> {
  return [
    {
      id: 'imp_01JDONE',
      state: 'completed',
      total: 1200,
      passed: 1180,
      failed: 2,
      skipped: 18,
      errors: [
        { line: 17, code: 'identifier_taken', field: '/identifiers/0/value' },
        { line: 230, code: 'invalid_hash', field: '/credentials/0/hash' },
      ],
      errors_truncated: false,
      created_at: '2026-12-10T09:00:00Z',
      completed_at: '2026-12-10T09:02:00Z',
    },
    {
      id: 'imp_01JRUNNING',
      state: 'running',
      total: 400,
      passed: 120,
      failed: 0,
      skipped: 0,
      errors: [],
      errors_truncated: false,
      created_at: '2026-12-14T09:00:00Z',
      completed_at: null,
    },
  ];
}

/** A job with more than 100 errors: the server keeps the first 100 and sets errors_truncated. */
export function truncatedJob(id: string): Record<string, unknown> {
  return {
    id,
    state: 'completed',
    total: 500,
    passed: 350,
    failed: 150,
    skipped: 0,
    errors: Array.from({ length: 100 }, (_, i) => ({ line: i * 3 + 2, code: 'validation_failed', field: '/traits/email' })),
    errors_truncated: true,
    created_at: '2026-12-14T10:00:00Z',
    completed_at: '2026-12-14T10:01:00Z',
  };
}

export function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_7f3a`, ...extra };
}

export interface Recorded {
  method: string;
  path: string;
  headers: Record<string, string>;
  /** The JSON body, or undefined for a body that is not JSON. */
  body: unknown;
  /** The body as text. */
  text: string;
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
  overrides?: Override[];
  /**
   * The versions of a new import job, one for each read. The last version stays. The default
   * job is completed at the first read.
   */
  importSequence?: Array<Record<string, unknown>>;
  /** A server mistake: each read of a connection also has this client secret and private key. */
  leakSecret?: string;
  /**
   * The role of the API key: GET /me gives it, and the mock refuses each operation that the role
   * cannot do (x-oathid-roles of openapi/admin.yaml) with 403. Without a role, GET /me gives 404,
   * and the app shows all actions.
   */
  role?: string;
}

/** The mocked Admin API of one test. */
export interface ConnectionsApi {
  requests: Recorded[];
  /** The requests that the mock refused because of the role. */
  refused: string[];
  /** Change a connection, as a different person does: its version goes up. */
  changeBehind: (id: string, change: Record<string, unknown>) => void;
  /** The current data of a connection, or undefined after a delete. */
  connection: (id: string) => Record<string, unknown> | undefined;
}

const now = '2026-12-14T10:00:00Z';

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

/** Keep no secret: change client_secret and apple.private_key to the read-only flags. */
function withoutSecrets(input: Record<string, unknown>, current: Record<string, unknown>): Record<string, unknown> {
  const { client_secret: secret, ...rest } = input;
  const out: Record<string, unknown> = { ...rest };
  if (typeof secret === 'string' && secret) out.client_secret_set = true;
  else out.client_secret_set = current.client_secret_set === true;
  if (isObject(input.apple)) {
    const { private_key: key, ...apple } = input.apple;
    const before = isObject(current.apple) ? current.apple : {};
    out.apple = { ...apple, private_key_set: (typeof key === 'string' && key !== '') || before.private_key_set === true };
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

/** Mock the Admin API of connections and identity imports. Return the requests and the controls of the mock. */
export async function mockConnectionsApi(page: Page, options: MockOptions = {}): Promise<ConnectionsApi> {
  const overrides = options.overrides ?? [];
  const requests: Recorded[] = [];
  const refused: string[] = [];
  const connections = new Map<string, { version: number; data: Record<string, unknown> }>();
  for (const item of connectionFixtures()) connections.set(item.id as string, { version: 1, data: item });
  const jobs = new Map<string, Record<string, unknown>[]>();
  for (const job of importFixtures()) jobs.set(job.id as string, [job]);
  const remaining = overrides.map((o) => o.times ?? Number.POSITIVE_INFINITY);
  let created = 0;

  const read = (data: Record<string, unknown>) =>
    options.leakSecret
      ? { ...data, client_secret: options.leakSecret, apple: { ...(isObject(data.apple) ? data.apple : {}), private_key: options.leakSecret } }
      : data;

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
    requests.push({ method, path, headers: request.headers(), body, text });

    const index = overrides.findIndex((o, i) => (o.method ?? 'GET') === method && o.path.test(path) && remaining[i]! > 0);
    if (index >= 0) {
      remaining[index]! -= 1;
      return fulfill(route, overrides[index]!.status, overrides[index]!.body);
    }
    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return fulfill(route, 401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    if (path === '/me') {
      return options.role ? fulfill(route, 200, principal(options.role)) : fulfill(route, 404, problem(404, 'Not found.', 'not_found'));
    }
    const operation = OPERATIONS.find((o) => o.method === method && o.path.test(path));
    if (options.role && operation && !operation.roles.includes(options.role)) {
      refused.push(`${method} ${path} (${operation.id})`);
      return fulfill(route, 403, problem(403, 'The role of the API key cannot do this operation.', 'forbidden'));
    }
    const [, tenantId, collection, itemId, sub] = path.split('/').filter(Boolean);
    if (collection === undefined && tenantId === TENANT && method === 'GET') {
      return fulfill(route, 200, {
        id: TENANT,
        slug: 'acme',
        name: 'Acme Corp',
        issuer: ISSUER,
        ui_url: ISSUER,
        settings: {},
        created_at: '2026-11-01T09:00:00Z',
        updated_at: '2026-11-01T09:00:00Z',
      });
    }
    if (tenantId !== TENANT || sub) return fulfill(route, 404, problem(404, 'The resource does not exist.', 'not_found'));

    if (collection === 'connections') {
      if (!itemId && method === 'GET') {
        return fulfill(route, 200, { data: [...connections.values()].map((c) => read(c.data)), next_cursor: null });
      }
      if (!itemId && method === 'POST') {
        created += 1;
        const input = body as Record<string, unknown>;
        const id = `con_01JNEW${created}`;
        const connection = {
          id,
          preset: null,
          button: true,
          domains: [],
          scopes: [],
          mapping: { email: 'email', name: 'name' },
          ...withoutSecrets(input, {}),
          callback_url: callbackUrl(id),
          ...(input.type === 'saml' ? { saml_metadata_url: samlMetadataUrl(id) } : {}),
          created_at: now,
          updated_at: now,
        };
        connections.set(id, { version: 1, data: connection });
        return fulfill(route, 201, read(connection), 1);
      }
      const item = itemId ? connections.get(itemId) : undefined;
      if (!item) return fulfill(route, 404, problem(404, 'The connection does not exist.', 'not_found'));
      if (method === 'GET') return fulfill(route, 200, read(item.data), item.version);
      if (method === 'DELETE') {
        connections.delete(itemId!);
        return fulfill(route, 204, undefined);
      }
      if (method === 'PATCH') {
        const match = request.headers()['if-match'];
        if (!match) return fulfill(route, 428, problem(428, 'The request must send the If-Match header.', 'precondition_required'));
        if (match !== `"v${item.version}"`) return fulfill(route, 412, problem(412, 'The resource changed.', 'precondition_failed'));
        const patch = body as Record<string, unknown>;
        const next = merge(item.data, withoutSecrets(patch, item.data)) as Record<string, unknown>;
        if (!Object.hasOwn(patch, 'client_secret')) next.client_secret_set = item.data.client_secret_set;
        if (!isObject(patch.apple) && isObject(item.data.apple)) next.apple = { ...(next.apple as object), private_key_set: item.data.apple.private_key_set };
        item.version += 1;
        item.data = { ...next, updated_at: now };
        return fulfill(route, 200, read(item.data), item.version);
      }
    }

    if (collection === 'identity-imports') {
      if (!itemId && method === 'GET') {
        return fulfill(route, 200, { data: [...jobs.values()].map((versions) => versions[0]), next_cursor: null });
      }
      if (!itemId && method === 'POST') {
        created += 1;
        const id = `imp_01JNEW${created}`;
        const sequence = options.importSequence ?? [{ state: 'completed', total: 2, passed: 2, failed: 0, skipped: 0, errors: [], errors_truncated: false }];
        const base = { id, state: 'queued', total: 0, passed: 0, failed: 0, skipped: 0, errors: [], errors_truncated: false, created_at: now, completed_at: null };
        jobs.set(id, sequence.map((version) => ({ ...base, ...version, id })));
        return fulfill(route, 202, base);
      }
      const versions = itemId ? jobs.get(itemId) : undefined;
      if (!versions) return fulfill(route, 404, problem(404, 'The import job does not exist.', 'not_found'));
      if (method === 'GET') {
        const current = versions.length > 1 ? versions.shift()! : versions[0]!;
        return fulfill(route, 200, current);
      }
    }
    return fulfill(route, 405, problem(405, 'The method is not allowed.', 'method_not_allowed'));
  });

  return {
    requests,
    refused,
    changeBehind: (id, change) => {
      const item = connections.get(id);
      if (!item) throw new Error(`No connection ${id}`);
      item.version += 1;
      item.data = { ...(merge(item.data, change) as Record<string, unknown>), updated_at: now };
    },
    connection: (id) => connections.get(id)?.data,
  };
}

/** Wait until the page has no loading status. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** Sign in, mock the API and open a page of the tenant. Wait until the page has no loading status. */
export async function openPage(page: Page, path: string, options: MockOptions = {}, query = ''): Promise<ConnectionsApi> {
  await signIn(page);
  const api = await mockConnectionsApi(page, options);
  await page.goto(`/${query}${tenantHash(path)}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
  return api;
}

/** The requests of one method to one path. */
export function requestsOf(api: ConnectionsApi, method: string, path: RegExp | string): Recorded[] {
  return api.requests.filter((r) => r.method === method && (typeof path === 'string' ? r.path === path : path.test(r.path)));
}

/**
 * A screen for describeScreenGates. The gates add ?locale= to the path, thus the screen opens
 * "/" and an init script sets the hash before the app starts.
 */
export function adminScreen(name: string, path: string, ready: (page: Page) => Promise<void>, options: MockOptions = {}): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await mockConnectionsApi(page, options);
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
