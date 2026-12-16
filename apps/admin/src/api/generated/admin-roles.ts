/*
 * Generated from the extension x-oathid-roles of openapi/admin.yaml (server commit 842abf47f8b0a136133c7c71fcf8dd3880fd6fe5)
 * by scripts/generate-api-types.ts. Do not change this file by hand.
 */
import type { Role } from './admin-api';

/** The roles of an API key, in the sequence of the schema Role. */
export const ROLES: readonly Role[] = ["owner", "tenant_admin", "support_agent", "auditor"];

/** The operationId of each operation of the Admin API. */
export type OperationId =
  | "createApiKey"
  | "createClient"
  | "createConnection"
  | "createIdentity"
  | "createSchema"
  | "createTenant"
  | "createTheme"
  | "createWebhook"
  | "deleteClient"
  | "deleteConnection"
  | "deleteCredential"
  | "deleteIdentity"
  | "deleteSecret"
  | "deleteTenant"
  | "deleteTheme"
  | "deleteWebhook"
  | "exportIdentity"
  | "getClient"
  | "getConnection"
  | "getFlowDefinition"
  | "getIdentity"
  | "getIdentityImport"
  | "getPrincipal"
  | "getRiskPolicy"
  | "getSchema"
  | "getTenant"
  | "getTheme"
  | "getWebhook"
  | "listApiKeys"
  | "listAuditEvents"
  | "listClients"
  | "listConnections"
  | "listCredentials"
  | "listIdentities"
  | "listIdentityImports"
  | "listIdentitySessions"
  | "listInstallAuditEvents"
  | "listKeys"
  | "listModules"
  | "listSchemas"
  | "listSecrets"
  | "listTenants"
  | "listThemes"
  | "listWebhooks"
  | "putSecret"
  | "resetMFA"
  | "revokeApiKey"
  | "revokeIdentitySessions"
  | "rotateClientSecret"
  | "rotateKeys"
  | "startIdentityImport"
  | "testWebhook"
  | "unlockIdentity"
  | "updateClient"
  | "updateConnection"
  | "updateFlowDefinition"
  | "updateIdentity"
  | "updateRiskPolicy"
  | "updateTenant"
  | "updateTheme"
  | "updateWebhook";

/** The roles that can use each operation (x-oathid-roles). The Admin API refuses the other roles with 403. */
export const OPERATION_ROLES: Readonly<Record<OperationId, readonly Role[]>> = {
  /** POST /api-keys */
  createApiKey: ["owner"],
  /** POST /tenants/{tenant_id}/clients */
  createClient: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/connections */
  createConnection: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/identities */
  createIdentity: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/schemas */
  createSchema: ["owner", "tenant_admin"],
  /** POST /tenants */
  createTenant: ["owner"],
  /** POST /tenants/{tenant_id}/themes */
  createTheme: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/webhooks */
  createWebhook: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/clients/{client_id} */
  deleteClient: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/connections/{connection_id} */
  deleteConnection: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/identities/{identity_id}/credentials/{credential_id} */
  deleteCredential: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/identities/{identity_id} */
  deleteIdentity: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/secrets/{name} */
  deleteSecret: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id} */
  deleteTenant: ["owner"],
  /** DELETE /tenants/{tenant_id}/themes/{theme_id} */
  deleteTheme: ["owner", "tenant_admin"],
  /** DELETE /tenants/{tenant_id}/webhooks/{webhook_id} */
  deleteWebhook: ["owner", "tenant_admin"],
  /** GET /tenants/{tenant_id}/identities/{identity_id}/export */
  exportIdentity: ["owner", "tenant_admin", "support_agent"],
  /** GET /tenants/{tenant_id}/clients/{client_id} */
  getClient: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/connections/{connection_id} */
  getConnection: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/flow-definitions/{flow_type} */
  getFlowDefinition: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/identities/{identity_id} */
  getIdentity: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/identity-imports/{import_id} */
  getIdentityImport: ["owner", "tenant_admin", "auditor"],
  /** GET /me */
  getPrincipal: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/risk-policy */
  getRiskPolicy: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/schemas/{schema_id} */
  getSchema: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id} */
  getTenant: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/themes/{theme_id} */
  getTheme: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/webhooks/{webhook_id} */
  getWebhook: ["owner", "tenant_admin", "auditor"],
  /** GET /api-keys */
  listApiKeys: ["owner"],
  /** GET /tenants/{tenant_id}/audit-events */
  listAuditEvents: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/clients */
  listClients: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/connections */
  listConnections: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/identities/{identity_id}/credentials */
  listCredentials: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/identities */
  listIdentities: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/identity-imports */
  listIdentityImports: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/identities/{identity_id}/sessions */
  listIdentitySessions: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /audit-events */
  listInstallAuditEvents: ["owner"],
  /** GET /tenants/{tenant_id}/keys */
  listKeys: ["owner", "tenant_admin", "auditor"],
  /** GET /modules */
  listModules: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/schemas */
  listSchemas: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/secrets */
  listSecrets: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants */
  listTenants: ["owner", "tenant_admin", "support_agent", "auditor"],
  /** GET /tenants/{tenant_id}/themes */
  listThemes: ["owner", "tenant_admin", "auditor"],
  /** GET /tenants/{tenant_id}/webhooks */
  listWebhooks: ["owner", "tenant_admin", "auditor"],
  /** PUT /tenants/{tenant_id}/secrets/{name} */
  putSecret: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/identities/{identity_id}/reset-mfa */
  resetMFA: ["owner", "tenant_admin", "support_agent"],
  /** DELETE /api-keys/{key_id} */
  revokeApiKey: ["owner"],
  /** DELETE /tenants/{tenant_id}/identities/{identity_id}/sessions */
  revokeIdentitySessions: ["owner", "tenant_admin", "support_agent"],
  /** POST /tenants/{tenant_id}/clients/{client_id}/rotate-secret */
  rotateClientSecret: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/keys/rotate */
  rotateKeys: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/identity-imports */
  startIdentityImport: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/webhooks/{webhook_id}/test */
  testWebhook: ["owner", "tenant_admin"],
  /** POST /tenants/{tenant_id}/identities/{identity_id}/unlock */
  unlockIdentity: ["owner", "tenant_admin", "support_agent"],
  /** PATCH /tenants/{tenant_id}/clients/{client_id} */
  updateClient: ["owner", "tenant_admin"],
  /** PATCH /tenants/{tenant_id}/connections/{connection_id} */
  updateConnection: ["owner", "tenant_admin"],
  /** PUT /tenants/{tenant_id}/flow-definitions/{flow_type} */
  updateFlowDefinition: ["owner", "tenant_admin"],
  /** PATCH /tenants/{tenant_id}/identities/{identity_id} */
  updateIdentity: ["owner", "tenant_admin"],
  /** PUT /tenants/{tenant_id}/risk-policy */
  updateRiskPolicy: ["owner", "tenant_admin"],
  /** PATCH /tenants/{tenant_id} */
  updateTenant: ["owner", "tenant_admin"],
  /** PATCH /tenants/{tenant_id}/themes/{theme_id} */
  updateTheme: ["owner", "tenant_admin"],
  /** PATCH /tenants/{tenant_id}/webhooks/{webhook_id} */
  updateWebhook: ["owner", "tenant_admin"],
};
