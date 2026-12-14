// The types of the Admin API, from the draft document api/openapi/admin.yaml (0.1.0).
// Each type accepts unknown fields. The read pages show them in a JSON view.

export interface ApiObject {
  [extra: string]: unknown;
}

/** A page of a list. If next_cursor is null, the list has no more items. */
export interface ListResponse<T> {
  data: T[];
  next_cursor: string | null;
  [extra: string]: unknown;
}

export interface TenantSettings extends ApiObject {
  access_token_ttl_seconds?: number;
  refresh_token_ttl_seconds?: number;
  session_ttl_seconds?: number;
  flow_ttl_seconds?: number;
  code_ttl_seconds?: number;
  email_from?: string;
  webauthn?: { rp_id?: string; rp_name?: string; origins?: string[]; [extra: string]: unknown };
  hooks?: ApiObject;
}

export interface Tenant extends ApiObject {
  id: string;
  slug: string;
  name: string;
  domain?: string | null;
  issuer: string;
  ui_url: string;
  settings: TenantSettings;
  created_at: string;
  updated_at: string;
}

export interface TenantCreate {
  slug: string;
  name: string;
  domain?: string | null;
  issuer?: string;
  ui_url?: string;
  settings?: TenantSettings;
}

export type ClientType = 'public' | 'confidential';
export type TokenEndpointAuthMethod = 'none' | 'client_secret_basic' | 'private_key_jwt';
export type GrantType = 'authorization_code' | 'refresh_token' | 'client_credentials';

/** The fields that a client create request and a client have in common. */
export interface ClientFields {
  name?: string;
  first_party?: boolean;
  redirect_uris?: string[];
  post_logout_redirect_uris?: string[];
  allowed_origins?: string[];
  grant_types?: GrantType[];
  scopes?: string[];
  token_endpoint_auth_method?: TokenEndpointAuthMethod;
  jwks?: ApiObject | null;
  id_token_signed_response_alg?: 'RS256' | 'ES256';
  theme_id?: string | null;
}

/** The API sets "type" from token_endpoint_auth_method. The app does not send it. */
export interface Client extends ClientFields, ApiObject {
  id: string;
  name: string;
  type: ClientType;
  first_party: boolean;
  redirect_uris: string[];
  grant_types: GrantType[];
  token_endpoint_auth_method: TokenEndpointAuthMethod;
  created_at: string;
  updated_at: string;
}

/** The create response. The API shows client_secret one time only. */
export interface ClientWithSecret extends Client {
  client_secret?: string;
}

export interface ClientCreate extends ClientFields {
  name: string;
  token_endpoint_auth_method: TokenEndpointAuthMethod;
  id?: string;
}

export interface Identifier extends ApiObject {
  type: 'email' | 'phone';
  value: string;
  verified: boolean;
  verified_at?: string | null;
}

export interface IdentityLock extends ApiObject {
  cause: string;
  until: string;
}

export interface Identity extends ApiObject {
  id: string;
  schema_id: string;
  state: 'active' | 'disabled';
  traits: Record<string, unknown>;
  identifiers: Identifier[];
  lock: IdentityLock | null;
  created_at: string;
  updated_at: string;
}

export interface IdentityCreate {
  traits: Record<string, unknown>;
  schema_id?: string;
  state?: 'active' | 'disabled';
  verified?: boolean;
}

export interface Credential extends ApiObject {
  id: string;
  type: string;
  name?: string | null;
  aaguid?: string | null;
  transports?: string[];
  backed_up?: boolean;
  created_at: string;
  last_used_at?: string | null;
}

export interface Session extends ApiObject {
  id: string;
  identity_id: string;
  amr: string[];
  acr: string;
  authenticated_at: string;
  expires_at: string;
  revoked_at?: string | null;
  revoke_cause?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string;
}

export interface AuditActor extends ApiObject {
  type: 'api_key' | 'identity' | 'client' | 'system' | 'anonymous' | string;
  id: string | null;
}

export interface AuditTarget extends ApiObject {
  type: string;
  id: string | null;
}

export interface AuditEvent extends ApiObject {
  id: string;
  time: string;
  action: string;
  actor: AuditActor;
  target: AuditTarget;
  cause_codes: string[];
  details?: ApiObject;
  ip_address?: string | null;
  trace_id?: string | null;
}

/** One validation error in a problem. The pointer is a JSON Pointer, for example "/traits/email". */
export interface ProblemFieldError {
  pointer: string;
  code: string;
  detail?: string;
  /** For `contrast_too_low`, the color scheme of the pair. */
  scheme?: 'light' | 'dark';
  /** For `contrast_too_low`, the foreground token and the background token. */
  pair?: string[];
  /** For `contrast_too_low`, the contrast ratio of the pair, truncated to two decimals. */
  ratio?: number;
  /** For `contrast_too_low`, the necessary contrast ratio, for example 4.5. */
  required?: number;
  [extra: string]: unknown;
}

/** RFC 9457 Problem Details, with the OathID members code and trace_id. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  trace_id?: string;
  errors?: ProblemFieldError[];
  [extra: string]: unknown;
}

export interface ListQuery {
  limit?: string;
  cursor?: string;
  [filter: string]: string | undefined;
}

/** An identity schema. A schema does not change after its creation. */
export interface IdentitySchema extends ApiObject {
  id: string;
  name: string;
  /** A JSON Schema (draft 2020-12) for the traits. */
  schema: Record<string, unknown>;
  created_at: string;
}

export interface IdentitySchemaCreate {
  /** Optional. The API makes an ID if the request has none. */
  id?: string;
  name: string;
  schema: Record<string, unknown>;
}

export type SigningKeyState = 'next' | 'current' | 'previous' | 'retired';

/** A signing key of a tenant. The API never sends the private key. */
export interface SigningKey extends ApiObject {
  kid: string;
  alg: 'RS256' | 'ES256';
  state: SigningKeyState;
  created_at: string;
  activated_at?: string | null;
  public_jwk: Record<string, unknown>;
}

export type ApiKeyRole = 'owner' | 'tenant_admin' | 'support_agent' | 'auditor';

/** An API key of the Admin API. The list never has the secret part. */
export interface ApiKey extends ApiObject {
  id: string;
  name: string;
  role: ApiKeyRole;
  /** The assigned tenants. Empty for the role owner, and for access to all tenants. */
  tenant_ids: string[];
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
}

/** The create response. The API shows the key one time only. */
export interface ApiKeyWithSecret extends ApiKey {
  key: string;
}

export interface ApiKeyCreate {
  name: string;
  role: ApiKeyRole;
  tenant_ids?: string[];
}
