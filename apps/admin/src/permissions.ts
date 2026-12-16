// The actions that the role of the API key can do (oathid/sdk-node#16). The admin app
// hides the other actions. The Admin API examines the role of each request: this module
// only selects the actions that the app shows. No React here, thus the unit tests can examine it.
import { OPERATION_ROLES, type OperationId } from './api/generated/admin-roles';
import type { Principal } from './api/principal';
import { tenantIdOf, type Route } from './router';

/**
 * The operations of the Admin API that each page uses. The app shows a link to a page only
 * if the role can use all of them. The type makes sure that each route has an entry: a new
 * route does not compile without one.
 */
export const ROUTE_OPERATIONS: { readonly [N in Route['name']]: readonly OperationId[] } = {
  'sign-in': [],
  // The start page. Each role of the contract can list the tenants.
  tenants: ['listTenants'],
  'tenant-new': ['createTenant'],
  tenant: ['getTenant'],
  clients: ['listClients'],
  'client-new': ['createClient'],
  client: ['getClient'],
  identities: ['listIdentities'],
  'identity-new': ['createIdentity'],
  identity: ['getIdentity'],
  'audit-events': ['listAuditEvents'],
  schemas: ['listSchemas'],
  'schema-new': ['createSchema'],
  schema: ['getSchema'],
  'signing-keys': ['listKeys'],
  'api-keys': ['listApiKeys'],
  'api-key-new': ['createApiKey'],
  themes: ['listThemes'],
  'theme-new': ['createTheme'],
  theme: ['getTheme'],
  'risk-policy': ['getRiskPolicy'],
  // The page reads the definition of each flow type.
  'flow-definitions': ['getFlowDefinition'],
  'flow-definition': ['getFlowDefinition'],
  webhooks: ['listWebhooks'],
  'webhook-new': ['createWebhook'],
  webhook: ['getWebhook'],
  'not-found': [],
  // Connections and identity imports (oathid/sdk-node#15).
  connections: ['listConnections'],
  'connection-new': ['createConnection'],
  connection: ['getConnection'],
  'identity-imports': ['listIdentityImports'],
  'identity-import-new': ['startIdentityImport'],
  'identity-import': ['getIdentityImport'],
  // Module configuration and tenant secrets (oathid/sdk-node#79). The modules page reads the
  // tenant and the module catalog. It reads the secret names only if the role can list them.
  modules: ['getTenant', 'listModules'],
  secrets: ['listSecrets'],
  // The hook migrate_credential of a tenant (oathid/sdk-node#107). The page reads the tenant. A
  // role without updateTenant sees the values without a form.
  'migrate-hook': ['getTenant'],
};

/** The pages of a tenant, in the sequence of preference for the first page of the tenant. */
const TENANT_HOMES = ['tenant', 'identities', 'audit-events', 'clients'] as const;

/**
 * The roles that get a TenantSummary from listTenants and getTenant, not a full Tenant
 * (oathid/sdk-node#114). The summary has only the ID, the slug, the name, the issuer and the UI URL.
 */
const SUMMARY_ROLES: ReadonlySet<string> = new Set(['support_agent']);

/** The pages that use the full tenant: they read and change its `settings`. A role that gets the summary does not open them. */
const FULL_TENANT_ROUTES: ReadonlySet<Route['name']> = new Set(['modules', 'migrate-hook']);

export interface Permissions {
  /** The credential of the API key. Null if the server does not give it: then the app shows all actions. */
  readonly principal: Principal | null;
  /** Tell if the role can use the operation. With a tenant, also tell if the key has access to the tenant. */
  can(operation: OperationId, tenantId?: string | null): boolean;
  /** Tell if the role can use each operation of the page of the route. */
  canOpen(route: Route): boolean;
  /** Tell if the key has access to the tenant. Without a principal or without a tenant, true. */
  hasTenant(tenantId: string | null | undefined): boolean;
  /** True if the role gets the full Tenant. Else it gets a TenantSummary. */
  readonly fullTenant: boolean;
}

/** Tell if a role can use an operation (x-oathid-roles of admin.yaml). An unknown role cannot. */
export function roleCan(role: string, operation: OperationId): boolean {
  return (OPERATION_ROLES[operation] as readonly string[]).includes(role);
}

/** The item of `tenant_ids` that gives a key access to all tenants (admin.yaml, ApiKey and Principal). */
export const ALL_TENANTS = '*';

/** The role and the tenants of an API key or of a principal. */
export interface KeyTenants {
  role: string;
  tenant_ids?: readonly string[] | null;
}

/**
 * Tell if the key has access to all tenants (oathid/sdk-node#120). An owner key has all tenants
 * because of its role, with an empty list. A key of a different role has all tenants with
 * `tenant_ids` = `["*"]`. For such a key, an empty list gives no tenant.
 */
export function hasAllTenants(key: KeyTenants): boolean {
  return key.role === 'owner' || (Array.isArray(key.tenant_ids) && key.tenant_ids.includes(ALL_TENANTS));
}

/** Tell if the key has access to a tenant: all tenants (hasAllTenants), or a tenant of its list. Without a tenant, true. */
export function tenantAllowed(principal: Principal, tenantId: string | null | undefined): boolean {
  if (!tenantId) return true;
  return hasAllTenants(principal) || principal.tenant_ids.includes(tenantId);
}

export function createPermissions(principal: Principal | null): Permissions {
  const can = (operation: OperationId, tenantId?: string | null): boolean =>
    principal === null || (roleCan(principal.role, operation) && tenantAllowed(principal, tenantId));
  const fullTenant = principal === null || !SUMMARY_ROLES.has(principal.role);
  return {
    principal,
    can,
    canOpen: (route) =>
      (fullTenant || !FULL_TENANT_ROUTES.has(route.name)) &&
      ROUTE_OPERATIONS[route.name].every((operation) => can(operation, tenantIdOf(route))),
    hasTenant: (tenantId) => principal === null || tenantAllowed(principal, tenantId),
    fullTenant,
  };
}

/** The first page of a tenant that the role can open, or null if the role can open none. */
export function tenantHome(permissions: Permissions, tenantId: string): Route | null {
  for (const name of TENANT_HOMES) {
    const route: Route = { name, tenantId };
    if (permissions.canOpen(route)) return route;
  }
  return null;
}
