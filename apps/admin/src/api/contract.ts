import type * as AdminApi from './generated/admin-api';
import type { Principal } from './principal';
import type {
  AuditEvent,
  Client,
  ClientCreate,
  ClientWithSecret,
  Credential,
  Identity,
  IdentityCreate,
  ListResponse,
  ProblemDetails,
  Session,
  Tenant,
  TenantCreate,
} from './types';
import type {
  ApiKey,
  ApiKeyCreate,
  ApiKeyWithSecret,
  IdentitySchema,
  IdentitySchemaCreate,
  SigningKey,
} from './types';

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
  tenantList: (v: AdminApi.TenantList): ListResponse<Tenant> => v,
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
};

export const toServer = {
  tenantCreate: (v: TenantCreate): AdminApi.TenantCreate => v,
  clientCreate: (v: ClientCreate): AdminApi.ClientCreate => v,
  identityCreate: (v: IdentityCreate): AdminApi.IdentityCreate => v,
  identitySchemaCreate: (v: IdentitySchemaCreate): AdminApi.IdentitySchemaCreate => v,
  apiKeyCreate: (v: ApiKeyCreate): AdminApi.ApiKeyCreate => v,
};
