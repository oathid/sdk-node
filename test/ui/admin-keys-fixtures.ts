import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { pressTab } from './browsers';
import type { GateScreen } from './screen-gates';

// The fixtures and the mocked Admin API of the pages for schemas, signing keys and API
// keys (admin.keys.spec.ts). The fixtures follow the schemas of openapi/admin.yaml.
// The mock keeps a state for each page: a rotation, a new key and a revocation change it.

export const API_KEY = 'oak_test_4f8a2c1e9b7d6a5f';
export const STORAGE_KEY = 'oathid.admin.apiKey';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TENANT_ID = 'ten_01JACME';
/** The secret part of the key that the mock makes. The tests make sure that the app does not keep it. */
export const NEW_KEY = 'oak_n3wK3y_7c6b5a4f3e2d1c0b9a8f7e6d';

const now = '2026-12-14T10:00:00Z';

export const tenants = [
  {
    id: TENANT_ID,
    slug: 'acme',
    name: 'Acme Corp',
    domain: 'id.acme.example.com',
    issuer: 'https://id.acme.example.com',
    ui_url: 'https://id.acme.example.com',
    settings: {},
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-01T09:00:00Z',
  },
  {
    id: 'ten_01JGLOBEX',
    slug: 'globex',
    name: 'Globex',
    domain: null,
    issuer: 'https://id.example.com/t/globex',
    ui_url: 'https://id.example.com/t/globex',
    settings: {},
    created_at: '2026-11-15T14:30:00Z',
    updated_at: '2026-11-15T14:30:00Z',
  },
];

export const DEFAULT_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    email: { type: 'string', format: 'email', maxLength: 320, 'x-oathid': { identifier: 'email', verifiable: true } },
    name: { type: 'string', maxLength: 200 },
  },
  required: ['email'],
  additionalProperties: false,
};

export const schemas = [
  { id: 'sch_default', name: 'Default', schema: DEFAULT_SCHEMA, created_at: '2026-11-01T09:00:00Z' },
  {
    id: 'sch_customer',
    name: 'Customer',
    schema: {
      type: 'object',
      properties: {
        email: { type: 'string', format: 'email', 'x-oathid': { identifier: 'email' } },
        phone: { type: ['string', 'null'] },
        address: { type: 'object', properties: { city: { type: 'string' }, lines: { type: 'array', items: { type: 'string' } } } },
        tags: { type: 'array', items: { enum: ['vip', 'beta'] } },
      },
      required: ['email', 'address'],
    },
    created_at: '2026-12-01T09:00:00Z',
    // A field that is not in the schema of the API: the read page shows it in "Other fields".
    origin: 'import',
  },
];

function jwk(kid: string, alg: string): Record<string, unknown> {
  return alg === 'ES256'
    ? { kty: 'EC', crv: 'P-256', kid, alg, use: 'sig', x: 'f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU', y: 'x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0' }
    : { kty: 'RSA', kid, alg, use: 'sig', e: 'AQAB', n: '0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3oknjhMstn64tZ_2W' };
}

function signingKey(kid: string, alg: 'RS256' | 'ES256', state: string, created: string, activated: string | null) {
  return { kid, alg, state, created_at: created, activated_at: activated, public_jwk: jwk(kid, alg) };
}

export const signingKeys = [
  signingKey('kid_rs_previous', 'RS256', 'previous', '2026-10-01T09:00:00Z', '2026-10-15T09:00:00Z'),
  signingKey('kid_rs_next', 'RS256', 'next', '2026-12-01T09:00:00Z', null),
  signingKey('kid_rs_current', 'RS256', 'current', '2026-11-01T09:00:00Z', '2026-11-15T09:00:00Z'),
  signingKey('kid_es_current', 'ES256', 'current', '2026-11-01T09:00:00Z', '2026-11-15T09:00:00Z'),
  signingKey('kid_es_next', 'ES256', 'next', '2026-12-01T09:00:00Z', null),
];

export const apiKeys = [
  {
    id: 'key_01JOWNER',
    name: 'Bootstrap owner',
    role: 'owner',
    tenant_ids: [] as string[],
    created_at: '2026-11-01T09:00:00Z',
    last_used_at: '2026-12-14T09:00:00Z',
    revoked_at: null as string | null,
  },
  {
    id: 'key_01JADMINS',
    name: 'Tenant admins',
    role: 'tenant_admin',
    // The value of the contract for all tenants (oathid/sdk-node#120). The list shows "All tenants", not "*".
    tenant_ids: ['*'],
    created_at: '2026-11-10T09:00:00Z',
    last_used_at: null,
    revoked_at: null as string | null,
  },
  {
    id: 'key_01JSUPPORT',
    name: 'Support desk',
    role: 'support_agent',
    tenant_ids: [TENANT_ID, 'ten_01JGLOBEX'],
    created_at: '2026-11-20T09:00:00Z',
    last_used_at: null,
    revoked_at: null as string | null,
  },
  {
    id: 'key_01JAUDIT',
    name: 'Old auditor',
    role: 'auditor',
    // A key that is not an owner key, with an empty list, has no tenant.
    tenant_ids: [] as string[],
    created_at: '2026-10-01T09:00:00Z',
    last_used_at: '2026-10-20T09:00:00Z',
    revoked_at: '2026-11-02T09:00:00Z' as string | null,
  },
];

export function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_7f3a`, ...extra };
}

export interface Recorded {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
}

export interface Override {
  method?: string;
  path: RegExp;
  status: number;
  body?: unknown;
}

async function fulfill(route: Route, status: number, body?: unknown): Promise<void> {
  if (body === undefined) {
    await route.fulfill({ status });
    return;
  }
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    body: JSON.stringify(body),
  });
}

type SigningKeyFixture = (typeof signingKeys)[number];

/** The rotation of admin.yaml: next becomes current, current becomes previous, previous is retired, and a new next key. */
function rotate(keys: SigningKeyFixture[]): SigningKeyFixture[] {
  const out: SigningKeyFixture[] = [];
  for (const key of keys) {
    if (key.state === 'previous') continue;
    if (key.state === 'current') out.push({ ...key, state: 'previous' });
    if (key.state === 'next') out.push({ ...key, state: 'current', activated_at: now });
  }
  for (const alg of ['RS256', 'ES256'] as const) {
    if (keys.some((k) => k.alg === alg)) out.push(signingKey(`kid_${alg.slice(0, 2).toLowerCase()}_rotated`, alg, 'next', now, null));
  }
  return out;
}

/**
 * The check of tenant_ids of POST /api-keys (admin.yaml, ApiKeyCreate, server release 0.33.1).
 * A key of a role that is not owner must have at least one tenant ID, or ["*"] for all tenants.
 * "*" must be the only item. An owner key must have no tenant.
 */
function apiKeyTenantsError(body: Record<string, unknown> | undefined): { pointer: string; code: string; detail: string } | null {
  const ids = Array.isArray(body?.tenant_ids) ? (body.tenant_ids as unknown[]) : [];
  if (body?.role === 'owner') {
    return ids.length > 0 ? { pointer: '/tenant_ids', code: 'not_permitted', detail: 'an owner key has access to all tenants: the list must be empty' } : null;
  }
  if (ids.length === 0) return { pointer: '/tenant_ids', code: 'required', detail: 'give at least one tenant, or ["*"] for all tenants' };
  if (ids.length > 1 && ids.includes('*')) return { pointer: '/tenant_ids', code: 'not_permitted', detail: '"*" gives all tenants: it must be the only item' };
  return null;
}

/**
 * Mock the Admin API for the key pages. Return the list of requests that the app sent.
 * The first override with the method and the path of a request answers each such request.
 */
export async function mockKeysApi(page: Page, overrides: Override[] = []): Promise<Recorded[]> {
  const requests: Recorded[] = [];
  let keys = structuredClone(signingKeys);
  const keyList = structuredClone(apiKeys);
  const schemaList = structuredClone(schemas) as Array<Record<string, unknown> & { id: string }>;

  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const raw = request.postData();
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : undefined;
    requests.push({ method, path, query: url.searchParams, headers: request.headers(), body });

    const override = overrides.find((o) => (o.method ?? 'GET') === method && o.path.test(path));
    if (override) return fulfill(route, override.status, override.body);

    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return fulfill(route, 401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    // GET /me: an owner key. The role can do each operation.
    if (path === '/me') return fulfill(route, 200, { type: 'api_key', id: 'key_01JOWNER', name: 'owner desk', role: 'owner', tenant_ids: [] });

    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'api-keys') {
      if (method === 'GET' && parts.length === 1) return fulfill(route, 200, { data: keyList, next_cursor: null });
      if (method === 'POST' && parts.length === 1) {
        const refused = apiKeyTenantsError(body);
        if (refused) return fulfill(route, 400, problem(400, 'The request is not valid.', 'validation_failed', { errors: [refused] }));
        const created = {
          id: 'key_01JNEW',
          name: String(body?.name ?? ''),
          role: String(body?.role ?? ''),
          tenant_ids: Array.isArray(body?.tenant_ids) ? (body.tenant_ids as string[]) : [],
          created_at: now,
          last_used_at: null,
          revoked_at: null as string | null,
        };
        keyList.unshift(created);
        return fulfill(route, 201, { ...created, key: NEW_KEY });
      }
      if (method === 'DELETE' && parts.length === 2) {
        const key = keyList.find((k) => k.id === parts[1]);
        if (!key) return fulfill(route, 404, problem(404, 'The resource does not exist.', 'not_found'));
        key.revoked_at ??= now;
        return fulfill(route, 204);
      }
    }

    const [, tenantId, collection, itemId, action] = parts;
    if (parts[0] !== 'tenants') return fulfill(route, 404, problem(404, 'Not found.', 'not_found'));
    if (method === 'GET' && parts.length === 1) return fulfill(route, 200, { data: tenants, next_cursor: null });
    const tenant = tenants.find((t) => t.id === tenantId);
    if (!tenant) return fulfill(route, 404, problem(404, 'The tenant does not exist.', 'not_found'));
    if (method === 'GET' && parts.length === 2) return fulfill(route, 200, tenant);

    if (collection === 'schemas') {
      if (method === 'GET' && !itemId) return fulfill(route, 200, { data: schemaList, next_cursor: null });
      if (method === 'GET' && itemId && !action) {
        const schema = schemaList.find((s) => s.id === itemId);
        return schema ? fulfill(route, 200, schema) : fulfill(route, 404, problem(404, 'The resource does not exist.', 'not_found'));
      }
      if (method === 'POST' && !itemId) {
        const created = { id: typeof body?.id === 'string' ? body.id : 'sch_01JNEW', name: body?.name, schema: body?.schema, created_at: now };
        schemaList.push(created);
        return fulfill(route, 201, created);
      }
    }
    if (collection === 'keys') {
      if (method === 'GET' && !itemId) return fulfill(route, 200, { data: keys, next_cursor: null });
      if (method === 'POST' && itemId === 'rotate' && !action) {
        keys = rotate(keys);
        return fulfill(route, 200, { data: keys, next_cursor: null });
      }
    }
    return fulfill(route, 404, problem(404, 'Not found.', 'not_found'));
  });
  return requests;
}

/** Put the API key in sessionStorage before the app starts. */
export async function signIn(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, API_KEY]);
}

/** Press Tab until the element has the focus. */
export async function tabTo(page: Page, target: Locator, max = 60): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/** Wait until the page has no loading text. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/**
 * A screen of the admin app for describeScreenGates. The gates add "?locale=" to the
 * path, and the admin app reads the locale from the query, not from the hash. Thus the
 * path is "/" and an init script adds the hash of the route before the app starts.
 */
export function adminScreen(name: string, hash: string, ready: (page: Page) => Promise<void>, overrides: Override[] = []): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await page.addInitScript((target) => {
        if (location.hash === '') history.replaceState(history.state, '', `${location.pathname}${location.search}${target}`);
      }, hash);
      await mockKeysApi(page, overrides);
    },
    ready: async (page) => {
      await ready(page);
      await settled(page);
    },
  };
}
