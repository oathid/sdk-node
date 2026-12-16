import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminApiError, setUnauthorizedHandler } from '../src/api/client';
import { OPERATION_ROLES, ROLES, type OperationId } from '../src/api/generated/admin-roles';
import { readPrincipal, toPrincipal, type Principal } from '../src/api/principal';
import { createPermissions, hasAllTenants, roleCan, ROUTE_OPERATIONS, tenantAllowed, tenantHome } from '../src/permissions';
import type { Route } from '../src/router';

const TENANT = 'ten_01JACME';
const OTHER = 'ten_01JGLOBEX';

/** A principal. Without a list, an owner key has an empty list and a key of a different role has ["*"], as on the server. */
function principal(role: string, tenantIds: string[] = role === 'owner' ? [] : ['*']): Principal {
  return { type: 'api_key', id: `key_${role}`, name: `${role} key`, role, tenant_ids: tenantIds };
}

/* One route of each name. The tenant routes use TENANT. */
const ROUTES: Route[] = [
  { name: 'sign-in' },
  { name: 'tenants' },
  { name: 'tenant-new' },
  { name: 'tenant', tenantId: TENANT },
  { name: 'clients', tenantId: TENANT },
  { name: 'client-new', tenantId: TENANT },
  { name: 'client', tenantId: TENANT, clientId: 'cli_1' },
  { name: 'identities', tenantId: TENANT },
  { name: 'identity-new', tenantId: TENANT },
  { name: 'identity', tenantId: TENANT, identityId: 'idn_1' },
  { name: 'audit-events', tenantId: TENANT },
  { name: 'schemas', tenantId: TENANT },
  { name: 'schema-new', tenantId: TENANT },
  { name: 'schema', tenantId: TENANT, schemaId: 'sch_default' },
  { name: 'signing-keys', tenantId: TENANT },
  { name: 'api-keys' },
  { name: 'api-key-new' },
  { name: 'themes', tenantId: TENANT },
  { name: 'theme-new', tenantId: TENANT },
  { name: 'theme', tenantId: TENANT, themeId: 'thm_1' },
  { name: 'risk-policy', tenantId: TENANT },
  { name: 'flow-definitions', tenantId: TENANT },
  { name: 'flow-definition', tenantId: TENANT, flowType: 'sign_in' },
  { name: 'webhooks', tenantId: TENANT },
  { name: 'webhook-new', tenantId: TENANT },
  { name: 'webhook', tenantId: TENANT, webhookId: 'whk_1' },
  { name: 'not-found' },
  // Connections and identity imports (oathid/sdk-node#15).
  { name: 'connections', tenantId: TENANT },
  { name: 'connection-new', tenantId: TENANT },
  { name: 'connection', tenantId: TENANT, connectionId: 'con_1' },
  { name: 'identity-imports', tenantId: TENANT },
  { name: 'identity-import-new', tenantId: TENANT },
  { name: 'identity-import', tenantId: TENANT, importId: 'imp_1' },
  // Module configuration and tenant secrets (oathid/sdk-node#79).
  { name: 'modules', tenantId: TENANT },
  { name: 'secrets', tenantId: TENANT },
  // The hook migrate_credential (oathid/sdk-node#107).
  { name: 'migrate-hook', tenantId: TENANT },
];

/* The pages that each role can open: x-oathid-roles of admin.yaml, read by hand from the contract. */
const OPEN: Record<string, Route['name'][]> = {
  owner: ROUTES.map((route) => route.name),
  tenant_admin: [
    'sign-in', 'tenants', 'tenant', 'clients', 'client-new', 'client', 'identities', 'identity-new', 'identity', 'audit-events',
    'schemas', 'schema-new', 'schema', 'signing-keys',
    'themes', 'theme-new', 'theme', 'risk-policy', 'flow-definitions', 'flow-definition', 'webhooks', 'webhook-new', 'webhook', 'not-found',
    'connections', 'connection-new', 'connection', 'identity-imports', 'identity-import-new', 'identity-import',
    'modules', 'secrets', 'migrate-hook',
  ],
  // The role reads a summary of the tenants (oathid/sdk-node#114). It does not open the pages that use
  // the full tenant: the modules and the hook page.
  support_agent: ['sign-in', 'tenants', 'tenant', 'identities', 'identity', 'audit-events', 'not-found'],
  auditor: [
    'sign-in', 'tenants', 'tenant', 'clients', 'client', 'identities', 'identity', 'audit-events', 'schemas', 'schema', 'signing-keys',
    'themes', 'theme', 'risk-policy', 'flow-definitions', 'flow-definition', 'webhooks', 'webhook', 'not-found',
    'connections', 'connection', 'identity-imports', 'identity-import',
    'modules', 'secrets', 'migrate-hook',
  ],
};

describe('the generated roles table', () => {
  it('has the four roles of the contract', () => {
    expect(ROLES).toEqual(['owner', 'tenant_admin', 'support_agent', 'auditor']);
  });

  it('gives each operation at least one role, and only known roles', () => {
    for (const [operation, roles] of Object.entries(OPERATION_ROLES)) {
      expect(roles.length, operation).toBeGreaterThan(0);
      for (const role of roles) expect(ROLES, operation).toContain(role);
    }
  });

  it('gives GET /me to each role', () => {
    expect([...OPERATION_ROLES.getPrincipal].sort()).toEqual([...ROLES].sort());
  });
});

describe('roleCan', () => {
  it('follows x-oathid-roles', () => {
    expect(roleCan('owner', 'createTenant')).toBe(true);
    expect(roleCan('tenant_admin', 'createTenant')).toBe(false);
    expect(roleCan('support_agent', 'unlockIdentity')).toBe(true);
    expect(roleCan('auditor', 'listClients')).toBe(true);
    expect(roleCan('auditor', 'createClient')).toBe(false);
    expect(roleCan('auditor', 'exportIdentity')).toBe(false);
  });

  it('gives the read of the tenants to each role, and the changes of a tenant to the owner and the tenant admin', () => {
    for (const role of ROLES) {
      expect(roleCan(role, 'listTenants'), role).toBe(true);
      expect(roleCan(role, 'getTenant'), role).toBe(true);
    }
    expect(roleCan('support_agent', 'createTenant')).toBe(false);
    expect(roleCan('support_agent', 'updateTenant')).toBe(false);
    expect(roleCan('support_agent', 'deleteTenant')).toBe(false);
    expect(roleCan('tenant_admin', 'updateTenant')).toBe(true);
    expect(roleCan('owner', 'deleteTenant')).toBe(true);
  });

  it('gives no operation to an unknown or empty role', () => {
    for (const operation of Object.keys(OPERATION_ROLES) as OperationId[]) {
      expect(roleCan('staff', operation)).toBe(false);
      expect(roleCan('', operation)).toBe(false);
    }
  });
});

describe('canOpen', () => {
  for (const [role, names] of Object.entries(OPEN)) {
    it(`opens only the permitted pages for ${role}`, () => {
      const permissions = createPermissions(principal(role));
      const opened = ROUTES.filter((route) => permissions.canOpen(route)).map((route) => route.name);
      expect(opened).toEqual(names);
    });
  }

  it('has an entry for each route, with known operations', () => {
    expect(Object.keys(ROUTE_OPERATIONS).sort()).toEqual(ROUTES.map((route) => route.name).sort());
    for (const operations of Object.values(ROUTE_OPERATIONS)) {
      for (const operation of operations) expect(OPERATION_ROLES).toHaveProperty(operation);
    }
  });

  it('opens each page without a principal: the server does not give one', () => {
    const permissions = createPermissions(null);
    expect(ROUTES.every((route) => permissions.canOpen(route))).toBe(true);
    expect(permissions.can('deleteTenant')).toBe(true);
  });

  it('opens only the pages without an operation for an unknown role, thus not the start page', () => {
    const permissions = createPermissions(principal('staff'));
    expect(ROUTES.filter((route) => permissions.canOpen(route)).map((route) => route.name)).toEqual(['sign-in', 'not-found']);
  });
});

describe('the tenants of the key', () => {
  it('gives access to all tenants with ["*"], also to a tenant that is not in a list', () => {
    for (const role of ['tenant_admin', 'support_agent', 'auditor']) {
      const p = principal(role, ['*']);
      expect(hasAllTenants(p), role).toBe(true);
      expect(tenantAllowed(p, TENANT), role).toBe(true);
      expect(tenantAllowed(p, OTHER), role).toBe(true);
      expect(createPermissions(p).hasTenant(OTHER), role).toBe(true);
      expect(createPermissions(p).can('listIdentities', OTHER), role).toBe(true);
    }
  });

  it('gives no tenant to a key that is not an owner key, with an empty list', () => {
    for (const role of ['tenant_admin', 'support_agent', 'auditor']) {
      const p = principal(role, []);
      expect(hasAllTenants(p), role).toBe(false);
      expect(tenantAllowed(p, TENANT), role).toBe(false);
      const permissions = createPermissions(p);
      expect(permissions.hasTenant(TENANT), role).toBe(false);
      expect(permissions.canOpen({ name: 'tenant', tenantId: TENANT }), role).toBe(false);
      expect(tenantHome(permissions, TENANT), role).toBeNull();
      // The start page lists the tenants of the key: the server gives an empty list.
      expect(permissions.canOpen({ name: 'tenants' }), role).toBe(true);
    }
    expect(hasAllTenants({ role: 'auditor', tenant_ids: null })).toBe(false);
    expect(hasAllTenants({ role: 'auditor' })).toBe(false);
  });

  it('gives access to all tenants to an owner key, because of its role', () => {
    for (const tenantIds of [[], [TENANT]]) {
      const p = principal('owner', tenantIds);
      expect(hasAllTenants(p)).toBe(true);
      expect(tenantAllowed(p, OTHER)).toBe(true);
      expect(createPermissions(p).hasTenant(OTHER)).toBe(true);
      expect(tenantHome(createPermissions(p), OTHER)).toEqual({ name: 'tenant', tenantId: OTHER });
    }
  });

  it('gives access only to the assigned tenants', () => {
    const p = principal('tenant_admin', [TENANT]);
    expect(tenantAllowed(p, TENANT)).toBe(true);
    expect(tenantAllowed(p, OTHER)).toBe(false);
    expect(tenantAllowed(p, undefined)).toBe(true);
    const permissions = createPermissions(p);
    expect(permissions.can('listIdentities', TENANT)).toBe(true);
    expect(permissions.can('listIdentities', OTHER)).toBe(false);
    expect(permissions.canOpen({ name: 'clients', tenantId: OTHER })).toBe(false);
    expect(permissions.canOpen({ name: 'tenants' })).toBe(true);
  });

  it('tells if the key has access to a tenant', () => {
    const assigned = createPermissions(principal('support_agent', [TENANT]));
    expect(assigned.hasTenant(TENANT)).toBe(true);
    expect(assigned.hasTenant(OTHER)).toBe(false);
    expect(assigned.hasTenant(null)).toBe(true);
    expect(assigned.canOpen({ name: 'tenant', tenantId: TENANT })).toBe(true);
    expect(assigned.canOpen({ name: 'tenant', tenantId: OTHER })).toBe(false);
    expect(createPermissions(principal('support_agent')).hasTenant(OTHER)).toBe(true);
    expect(createPermissions(principal('support_agent', [])).hasTenant(OTHER)).toBe(false);
    expect(createPermissions(null).hasTenant(OTHER)).toBe(true);
  });
});

describe('the summary of a tenant', () => {
  it('gives the summary to the role support_agent, and the full tenant to the other roles', () => {
    expect(createPermissions(principal('support_agent')).fullTenant).toBe(false);
    for (const role of ['owner', 'tenant_admin', 'auditor']) expect(createPermissions(principal(role)).fullTenant, role).toBe(true);
    expect(createPermissions(null).fullTenant).toBe(true);
  });

  it('opens the tenant page for the role support_agent, and not the pages that use the full tenant', () => {
    const permissions = createPermissions(principal('support_agent'));
    expect(permissions.canOpen({ name: 'tenant', tenantId: TENANT })).toBe(true);
    for (const name of ['modules', 'migrate-hook'] as const) {
      expect(permissions.canOpen({ name, tenantId: TENANT }), name).toBe(false);
      expect(createPermissions(principal('auditor')).canOpen({ name, tenantId: TENANT }), name).toBe(true);
    }
  });
});

describe('tenantHome', () => {
  it('gives the first page of a tenant that the role can open', () => {
    expect(tenantHome(createPermissions(principal('owner')), TENANT)).toEqual({ name: 'tenant', tenantId: TENANT });
    expect(tenantHome(createPermissions(principal('auditor')), TENANT)).toEqual({ name: 'tenant', tenantId: TENANT });
    expect(tenantHome(createPermissions(principal('support_agent')), TENANT)).toEqual({ name: 'tenant', tenantId: TENANT });
  });

  it('gives null if the role can open no page of the tenant', () => {
    expect(tenantHome(createPermissions(principal('staff')), TENANT)).toBeNull();
    expect(tenantHome(createPermissions(principal('support_agent', [TENANT])), OTHER)).toBeNull();
  });
});

describe('toPrincipal', () => {
  it('keeps a correct principal', () => {
    const value = { type: 'api_key', id: 'key_1', name: 'Support desk', role: 'support_agent', tenant_ids: [TENANT] };
    expect(toPrincipal(value)).toEqual(value);
  });

  it('makes each member with an incorrect type empty, and keeps unknown members', () => {
    expect(toPrincipal({ type: 'staff', role: 7, tenant_ids: [TENANT, 3], extra: true })).toEqual({
      type: 'staff',
      id: '',
      name: '',
      role: '',
      tenant_ids: [TENANT],
      extra: true,
    });
    expect(toPrincipal([])).toEqual({ type: '', id: '', name: '', role: '', tenant_ids: [] });
    expect(toPrincipal(null).role).toBe('');
  });
});

describe('readPrincipal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setUnauthorizedHandler(null);
  });

  function answer(status: number, body: unknown): ReturnType<typeof vi.fn> {
    const fetch = vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status }));
    vi.stubGlobal('fetch', fetch);
    return fetch;
  }

  it('reads GET /admin/v1/me with the given key', async () => {
    const fetch = answer(200, principal('auditor'));
    expect(await readPrincipal({ apiKey: 'oak_test' })).toEqual(principal('auditor'));
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/admin/v1/me');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer oak_test');
  });

  it('throws when the body of a 200 response has no role, for example a page of a proxy', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html></html>', { status: 200 })));
    await expect(readPrincipal({ apiKey: 'oak_test' })).rejects.toMatchObject({ status: 0 });
    answer(200, { id: 'key_1', name: 'No role' });
    await expect(readPrincipal({ apiKey: 'oak_test' })).rejects.toBeInstanceOf(AdminApiError);
  });

  it('gives null when the server has no GET /me (404)', async () => {
    answer(404, { status: 404, code: 'not_found' });
    expect(await readPrincipal({ apiKey: 'oak_test' })).toBeNull();
  });

  it('throws a 401, and calls the 401 handler unless redirectOn401 is false', async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    answer(401, { status: 401, code: 'unauthenticated' });
    await expect(readPrincipal({ apiKey: 'oak_test', redirectOn401: false })).rejects.toBeInstanceOf(AdminApiError);
    expect(handler).not.toHaveBeenCalled();
    await expect(readPrincipal({ apiKey: 'oak_test' })).rejects.toMatchObject({ status: 401 });
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
