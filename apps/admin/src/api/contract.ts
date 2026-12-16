import type * as AdminApi from './generated/admin-api';
import type { Principal } from './principal';
import type {
  AuditEvent,
  Client,
  ClientCreate,
  ClientWithSecret,
  Credential,
  FlowDefinition,
  FlowDefinitionUpdate,
  FlowType,
  Identity,
  IdentityCreate,
  ListResponse,
  ProblemDetails,
  RiskPolicy,
  RiskPolicyWrite,
  Session,
  Tenant,
  TenantCreate,
  TenantRead,
  TenantSummary,
  Theme,
  ThemeWrite,
  Webhook,
  WebhookCreate,
  WebhookUpdate,
  WebhookWithSecret,
} from './types';
import type {
  ApiKey,
  ApiKeyCreate,
  ApiKeyWithSecret,
  IdentitySchema,
  IdentitySchemaCreate,
  SigningKey,
} from './types';
// Connections and identity imports (oathid/sdk-node#15).
import type { Connection, ConnectionCreate, ConnectionWrite, IdentityImport } from './types';
// Module configuration and tenant secrets (oathid/sdk-node#79).
import type { Module, TenantPatch, TenantSecret, TenantSecretWrite } from './types';
// The directory module of a tenant (oathid/sdk-node#107).
import type { IdentityImportSource, MigrateCredentialHook, ModuleHookConfig } from './types';

/*
 * Contract checks. The type checker does these checks (`yarn typecheck`).
 * Each server object of admin.yaml that the app reads must be a correct value of the app type.
 * Each request body that the app sends must be a correct request of admin.yaml.
 * If admin.yaml changes in a way that the app does not accept, the type check fails.
 * The app does not import this file at run time.
 */

export const fromServer = {
  principal: (v: AdminApi.Principal): Principal => v,
  tenant: (v: AdminApi.Tenant): Tenant => v,
  // The role support_agent gets a TenantSummary (oathid/sdk-node#114).
  tenantSummary: (v: AdminApi.TenantSummary): TenantSummary => v,
  tenantRead: (v: AdminApi.Tenant | AdminApi.TenantSummary): TenantRead => v,
  tenantList: (v: AdminApi.TenantList): ListResponse<TenantRead> => v,
  client: (v: AdminApi.Client): Client => v,
  clientWithSecret: (v: AdminApi.ClientWithSecret): ClientWithSecret => v,
  clientList: (v: AdminApi.ClientList): ListResponse<Client> => v,
  identity: (v: AdminApi.Identity): Identity => v,
  identityList: (v: AdminApi.IdentityList): ListResponse<Identity> => v,
  credential: (v: AdminApi.Credential): Credential => v,
  credentialList: (v: AdminApi.CredentialList): ListResponse<Credential> => v,
  session: (v: AdminApi.Session): Session => v,
  sessionList: (v: AdminApi.SessionList): ListResponse<Session> => v,
  auditEvent: (v: AdminApi.AuditEvent): AuditEvent => v,
  auditEventList: (v: AdminApi.AuditEventList): ListResponse<AuditEvent> => v,
  problem: (v: AdminApi.Problem): ProblemDetails => v,
  identitySchema: (v: AdminApi.IdentitySchema): IdentitySchema => v,
  schemaList: (v: AdminApi.SchemaList): ListResponse<IdentitySchema> => v,
  signingKey: (v: AdminApi.SigningKey): SigningKey => v,
  signingKeyList: (v: AdminApi.SigningKeyList): ListResponse<SigningKey> => v,
  apiKey: (v: AdminApi.ApiKey): ApiKey => v,
  apiKeyWithSecret: (v: AdminApi.ApiKeyWithSecret): ApiKeyWithSecret => v,
  apiKeyList: (v: AdminApi.ApiKeyList): ListResponse<ApiKey> => v,
  // The configuration resources (oathid/sdk-node#14, part A).
  theme: (v: AdminApi.Theme): Theme => v,
  themeList: (v: AdminApi.ThemeList): ListResponse<Theme> => v,
  riskPolicy: (v: AdminApi.RiskPolicy): RiskPolicy => v,
  flowDefinition: (v: AdminApi.FlowDefinition): FlowDefinition => v,
  webhook: (v: AdminApi.Webhook): Webhook => v,
  webhookWithSecret: (v: AdminApi.WebhookWithSecret): WebhookWithSecret => v,
  webhookList: (v: AdminApi.WebhookList): ListResponse<Webhook> => v,
  // Connections and identity imports (oathid/sdk-node#15).
  connection: (v: AdminApi.Connection): Connection => v,
  connectionList: (v: AdminApi.ConnectionList): ListResponse<Connection> => v,
  identityImport: (v: AdminApi.IdentityImport): IdentityImport => v,
  identityImportList: (v: AdminApi.IdentityImportList): ListResponse<IdentityImport> => v,
  // Module configuration and tenant secrets (oathid/sdk-node#79).
  module: (v: AdminApi.Module): Module => v,
  moduleList: (v: AdminApi.ModuleList): ListResponse<Module> => v,
  tenantSecret: (v: AdminApi.TenantSecret): TenantSecret => v,
  tenantSecretList: (v: AdminApi.TenantSecretList): ListResponse<TenantSecret> => v,
  // The directory module of a tenant (oathid/sdk-node#107): a read of the module form of the hook.
  moduleHookConfig: (v: AdminApi.ModuleHookConfig): ModuleHookConfig => v,
};

export const toServer = {
  tenantCreate: (v: TenantCreate): AdminApi.TenantCreate => v,
  clientCreate: (v: ClientCreate): AdminApi.ClientCreate => v,
  identityCreate: (v: IdentityCreate): AdminApi.IdentityCreate => v,
  identitySchemaCreate: (v: IdentitySchemaCreate): AdminApi.IdentitySchemaCreate => v,
  apiKeyCreate: (v: ApiKeyCreate): AdminApi.ApiKeyCreate => v,
  // The configuration resources (oathid/sdk-node#14, part A). A theme update is a JSON
  // Merge Patch: the result of the patch is a ThemeWrite.
  themeWrite: (v: ThemeWrite): AdminApi.ThemeWrite => v,
  riskPolicyWrite: (v: RiskPolicyWrite): AdminApi.RiskPolicy => v,
  flowDefinitionUpdate: (v: FlowDefinitionUpdate): AdminApi.FlowDefinitionUpdate => v,
  // The flow definitions page reads each flow type of FLOW_TYPES. With fromServer.flowDefinition,
  // this check makes sure that FLOW_TYPES and the enum of admin.yaml have the same values.
  flowType: (v: FlowType): AdminApi.FlowDefinition['type'] => v,
  webhookCreate: (v: WebhookCreate): AdminApi.WebhookCreate => v,
  webhookUpdate: (v: WebhookUpdate): AdminApi.WebhookUpdate => v,
  // Connections and identity imports (oathid/sdk-node#15). A connection update is a JSON
  // Merge Patch: the result of the patch is a ConnectionWrite. The import body is NDJSON text.
  connectionCreate: (v: ConnectionCreate): AdminApi.ConnectionCreate => v,
  connectionWrite: (v: ConnectionWrite): AdminApi.ConnectionUpdate => v,
  // Module configuration and tenant secrets (oathid/sdk-node#79). The modules page sends a
  // JSON Merge Patch of the tenant with the members modules and module_config of the settings.
  tenantPatch: (v: TenantPatch): AdminApi.TenantUpdate => v,
  tenantSecretWrite: (v: TenantSecretWrite): AdminApi.TenantSecretWrite => v,
  // The directory module of a tenant (oathid/sdk-node#107). The JSON body of an import from the
  // directory. The hook page sends a JSON Merge Patch of the hook migrate_credential: the result
  // of the patch is one form of the oneOf.
  identityImportSource: (v: IdentityImportSource): AdminApi.IdentityImportSource => v,
  migrateCredentialHook: (v: MigrateCredentialHook): NonNullable<AdminApi.HookSettings['migrate_credential']> => v,
};
