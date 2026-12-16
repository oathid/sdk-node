import { readFileSync } from 'node:fs';
import { expect, type Page, type Route } from '@playwright/test';
import { parse } from 'yaml';
import { flowDefinitionFixtures, riskPolicyFixture, themeFixtures, webhookFixtures } from './admin-config-fixtures';
import type { GateScreen } from './screen-gates';

// The fixtures and the mocked Admin API of the tests of the roles (admin.roles.spec.ts,
// oathid/sdk-node#16). The mock reads x-oathid-roles from openapi/admin.yaml, not from the
// table that the app uses. It refuses each request that the role cannot do with 403, as
// the server does, and records it. Thus a test can make sure that the app sends no
// request that the role cannot do.

export const API_KEY = 'oak_test_r0l3s_4f8a2c1e9b7d';
export const STORAGE_KEY = 'oathid.admin.apiKey';
export const TENANT_ID = 'ten_01JACME';
export const OTHER_TENANT_ID = 'ten_01JGLOBEX';

export type Role = 'owner' | 'tenant_admin' | 'support_agent' | 'auditor';
export const ROLES: Role[] = ['owner', 'tenant_admin', 'support_agent', 'auditor'];

export interface Principal {
  type: string;
  id: string;
  name: string;
  role: string;
  tenant_ids: string[];
}

/**
 * The credential of GET /me for a role. Without a list, an owner key has an empty list. A key of
 * a different role has ["*"]: access to all tenants (oathid/sdk-node#120).
 */
export function principal(role: string, tenantIds: string[] = role === 'owner' ? [] : ['*']): Principal {
  return { type: 'api_key', id: `key_01J${role.toUpperCase().replace(/_/g, '')}`, name: `${role.replace(/_/g, ' ')} desk`, role, tenant_ids: tenantIds };
}

/* The operations of admin.yaml: the method, a pattern of the path and the roles. */
interface Operation {
  id: string;
  method: string;
  path: RegExp;
  roles: string[];
}

function readOperations(): Operation[] {
  const doc = parse(readFileSync(new URL('../../openapi/admin.yaml', import.meta.url), 'utf8')) as {
    paths: Record<string, Record<string, { operationId?: string; 'x-oathid-roles'?: string[] }>>;
  };
  const operations: Operation[] = [];
  for (const [template, item] of Object.entries(doc.paths)) {
    const pattern = new RegExp(`^${template.replace(/\{[^}]+\}/g, '[^/]+')}$`);
    for (const [method, operation] of Object.entries(item)) {
      if (!operation?.operationId) continue;
      operations.push({ id: operation.operationId, method: method.toUpperCase(), path: pattern, roles: operation['x-oathid-roles'] ?? [] });
    }
  }
  return operations;
}

export const OPERATIONS = readOperations();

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
    id: OTHER_TENANT_ID,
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

const clients = [
  {
    id: 'cli_web01',
    name: 'Acme web shop',
    type: 'public',
    token_endpoint_auth_method: 'none',
    first_party: true,
    redirect_uris: ['https://shop.example.com/callback'],
    grant_types: ['authorization_code', 'refresh_token'],
    scopes: ['openid'],
    created_at: now,
    updated_at: now,
  },
];

const identities = [
  {
    id: 'idn_01JADA',
    schema_id: 'sch_default',
    state: 'active',
    traits: { email: 'ada@example.com' },
    identifiers: [{ type: 'email', value: 'ada@example.com', verified: true, verified_at: now }],
    lock: null,
    created_at: now,
    updated_at: now,
  },
];

const credentials = [
  { id: 'crd_01JPK1', type: 'passkey', name: 'MacBook Touch ID', transports: ['internal'], backed_up: true, created_at: now, last_used_at: now },
];

const sessions = [
  {
    id: 'ses_01JS1',
    identity_id: 'idn_01JADA',
    amr: ['webauthn'],
    acr: 'aal2',
    authenticated_at: now,
    expires_at: '2099-12-31T08:00:00Z',
    revoked_at: null,
    ip_address: '203.0.113.7',
    user_agent: null,
  },
];

const auditEvents = [
  {
    id: 'aud_01JE1',
    time: now,
    action: 'identity.created',
    actor: { type: 'api_key', id: 'key_01JOWNER' },
    target: { type: 'identity', id: 'idn_01JADA' },
    cause_codes: [],
  },
];

const schemas = [
  {
    id: 'sch_default',
    name: 'Default',
    schema: { type: 'object', properties: { email: { type: 'string', format: 'email' } }, required: ['email'] },
    created_at: now,
  },
];

const signingKeys = [
  { kid: 'kid_rs_current', alg: 'RS256', state: 'current', created_at: now, activated_at: now, public_jwk: { kty: 'RSA', kid: 'kid_rs_current' } },
];

const themes = themeFixtures().slice(0, 1);
const webhooks = webhookFixtures().slice(0, 1);
const flowDefinitions = flowDefinitionFixtures();

const apiKeys = [
  { id: 'key_01JOWNER', name: 'Bootstrap owner', role: 'owner', tenant_ids: [], created_at: now, last_used_at: now, revoked_at: null },
];

export function problem(status: number, title: string, code: string) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_9b1c` };
}

export interface Recorded {
  method: string;
  path: string;
  status: number;
  operation: string | undefined;
}

/** A response for GET /me: a credential, or a status and a problem. */
export type MeAnswer = Principal | { status: number; body: unknown };

async function fulfill(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    body: JSON.stringify(body),
  });
}

function list<T>(items: T[]) {
  return { data: items, next_cursor: null };
}

/** The roles that get a TenantSummary, from the text of listTenants and getTenant in admin.yaml (oathid/sdk-node#114). */
const SUMMARY_ROLES = ['support_agent'];

/** The TenantSummary of a tenant: only id, slug, name, issuer and ui_url. */
export function summaryOf(tenant: (typeof tenants)[number]) {
  return { id: tenant.id, slug: tenant.slug, name: tenant.name, issuer: tenant.issuer, ui_url: tenant.ui_url };
}

/**
 * Mock the Admin API for a credential. The mock gives the responses of GET /me in sequence,
 * and keeps the last response. The mock refuses each operation that the role cannot do with 403,
 * and each tenant that the key does not have with 403. The server gives 404 for such a tenant:
 * the 403 lets refused() find each request to it. As on the server (oathid/sdk-node#114, #120),
 * the list of the tenants has only the tenants of the key. The role support_agent gets a TenantSummary.
 */
export async function mockRolesApi(page: Page, me: MeAnswer | MeAnswer[]): Promise<Recorded[]> {
  const answers = Array.isArray(me) ? [...me] : [me];
  // The answer of the last GET /me: the requests after it use its credential.
  let served = answers[0]!;
  const requests: Recorded[] = [];
  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const operation = OPERATIONS.find((o) => o.method === method && o.path.test(path));
    const record = (status: number) => requests.push({ method, path, status, operation: operation?.id });

    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      record(401);
      return fulfill(route, 401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    if (path === '/me') {
      const answer = answers.length > 1 ? answers.shift()! : answers[0]!;
      served = answer;
      if ('status' in answer) {
        record(answer.status);
        return fulfill(route, answer.status, answer.body);
      }
      record(200);
      return fulfill(route, 200, answer);
    }
    // Without a credential, the app sends no other request. The mock refuses such a request.
    if ('status' in served) {
      record(500);
      return fulfill(route, 500, problem(500, 'The mock has no credential for this request.', 'internal'));
    }
    const credential = served;
    // As on the server (release 0.33.1): an owner key and a key with ["*"] have all tenants. A key
    // of a different role has only the tenants of its list: an empty list gives no tenant.
    const allTenants = credential.role === 'owner' || credential.tenant_ids.includes('*');
    const hasTenant = (id: string) => allTenants || credential.tenant_ids.includes(id);
    const parts = path.split('/').filter(Boolean);
    const [, tenantId, collection, itemId, sub] = parts[0] === 'tenants' ? parts : [];
    if (operation) {
      const tenantDenied = tenantId !== undefined && !hasTenant(tenantId);
      if (!operation.roles.includes(credential.role) || tenantDenied) {
        record(403);
        return fulfill(route, 403, problem(403, 'The role of the API key cannot do this operation.', 'forbidden'));
      }
    }
    // Record the status that the mock sends.
    const send = (status: number, body: unknown) => {
      record(status);
      return fulfill(route, status, body);
    };
    if (method !== 'GET') return send(405, problem(405, 'The method is not allowed.', 'method_not_allowed'));
    // The role support_agent gets a TenantSummary of each tenant.
    const shape = (tenant: (typeof tenants)[number]) => (SUMMARY_ROLES.includes(credential.role) ? summaryOf(tenant) : tenant);
    if (path === '/tenants') return send(200, list(tenants.filter((t) => hasTenant(t.id)).map(shape)));
    if (path === '/api-keys') return send(200, list(apiKeys));
    const tenant = tenants.find((t) => t.id === tenantId);
    if (!tenant) return send(404, problem(404, 'The tenant does not exist.', 'not_found'));
    if (!collection) return send(200, shape(tenant));
    if (collection === 'clients') return send(200, itemId ? clients[0] : list(clients));
    if (collection === 'audit-events') return send(200, list(auditEvents));
    if (collection === 'schemas') return send(200, itemId ? schemas[0] : list(schemas));
    if (collection === 'keys') return send(200, list(signingKeys));
    // The configuration resources of the tenant (oathid/sdk-node#14, part A).
    if (collection === 'themes') return send(200, itemId ? themes[0] : list(themes));
    if (collection === 'webhooks') return send(200, itemId ? webhooks[0] : list(webhooks));
    if (collection === 'risk-policy') return send(200, riskPolicyFixture());
    if (collection === 'flow-definitions' && itemId) return send(200, flowDefinitions[itemId] ?? flowDefinitions.sign_in);
    if (collection === 'identities' && !itemId) return send(200, list(identities));
    if (collection === 'identities' && sub === 'credentials') return send(200, list(credentials));
    if (collection === 'identities' && sub === 'sessions') return send(200, list(sessions));
    if (collection === 'identities') return send(200, identities[0]);
    return send(404, problem(404, 'Not found.', 'not_found'));
  });
  return requests;
}

/** Put the API key in sessionStorage before the app starts: the session after a sign-in. */
export async function signIn(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, API_KEY]);
}

/** Wait until the page has no loading text. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** The requests that the mock refused because of the role or the tenant. */
export function refused(requests: Recorded[]): string[] {
  return requests.filter((r) => r.status === 403).map((r) => `${r.method} ${r.path} (${r.operation ?? 'unknown'})`);
}

/**
 * A screen of the admin app for describeScreenGates, signed in with a credential. The
 * gates add "?locale=" to the path, and the admin app reads the locale from the query,
 * not from the hash. Thus the path is "/" and an init script adds the hash of the route.
 */
export function roleScreen(name: string, hash: string, me: MeAnswer, ready: (page: Page) => Promise<void>): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await page.addInitScript((target) => {
        if (location.hash === '') history.replaceState(history.state, '', `${location.pathname}${location.search}${target}`);
      }, hash);
      await mockRolesApi(page, me);
    },
    ready: async (page) => {
      await ready(page);
      await settled(page);
    },
  };
}
