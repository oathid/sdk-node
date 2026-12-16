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
  /** The module of each slot (oathid/sdk-node#79). A response gives each slot that has a module. */
  modules?: Record<string, string>;
  /** The configuration of the module of each slot. A response gives each stored configuration, never null. */
  module_config?: Record<string, Record<string, unknown> | null>;
}

export interface Tenant extends ApiObject {
  id: string;
  slug: string;
  name: string;
  domain?: string | null;
  issuer: string;
  ui_url: string;
  settings: TenantSettings;
  /** Read only. Only the read of one tenant gives the codes of the problems of its configuration. */
  warnings?: string[];
  created_at: string;
  updated_at: string;
}

/**
 * The summary of a tenant (TenantSummary of admin.yaml). The role support_agent gets it from the
 * list and from the read of the tenants (oathid/sdk-node#114). It has only these members.
 */
export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
  issuer: string;
  ui_url: string;
}

/** A tenant from the list or from the read of a tenant: a Tenant, or a TenantSummary for the role support_agent. */
export type TenantRead = Tenant | TenantSummary;

/** Tell if a tenant is a full Tenant. Only a Tenant has the member `settings`. */
export function isFullTenant(tenant: TenantRead | null | undefined): tenant is Tenant {
  return typeof tenant === 'object' && tenant !== null && 'settings' in tenant;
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
export type TokenEndpointAuthMethod = 'none' | 'client_secret_basic' | 'client_secret_post' | 'private_key_jwt';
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
  /** The assigned tenants. `["*"]` gives access to all tenants. Empty for the role owner, which has all tenants. */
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
  /** At least one tenant ID, or `["*"]` for all tenants. No list for the role owner. */
  tenant_ids?: string[];
}

// The configuration resources of a tenant (oathid/sdk-node#14, part A): themes, the risk
// policy, flow definitions and webhooks. Each read gives an ETag, and each update sends If-Match.

/** A legal link of a theme, for example the privacy policy. */
export interface ThemeLegalLink extends ApiObject {
  key: string;
  text?: string;
  url: string;
}

/** The members of a theme that a create or an update sends. */
export interface ThemeWrite {
  name?: string;
  /** If null, the theme is the default theme of the tenant. */
  client_id?: string | null;
  /** The light colors, and the tokens that are not colors, for example `radius`. */
  tokens?: Record<string, string>;
  /** The dark colors. Null or no member: the theme has no dark colors. */
  tokens_dark?: Record<string, string> | null;
  logo_url?: string | null;
  legal_links?: ThemeLegalLink[];
  languages?: string[];
  /** The text overrides: a language tag, then a message key, then the text. */
  texts?: Record<string, Record<string, string>>;
}

export interface Theme extends ApiObject {
  id: string;
  name: string;
  client_id?: string | null;
  tokens: Record<string, string>;
  tokens_dark?: Record<string, string> | null;
  logo_url?: string | null;
  legal_links?: ThemeLegalLink[];
  languages?: string[];
  texts?: Record<string, Record<string, string>>;
  created_at: string;
  updated_at: string;
}

/**
 * The body of a theme update: a JSON Merge Patch (RFC 7396) of ThemeWrite. A null value
 * removes the member, for example a token or the set of dark colors.
 */
export interface ThemePatch {
  name?: string;
  client_id?: string | null;
  tokens?: Record<string, string | null>;
  tokens_dark?: Record<string, string | null> | null;
  logo_url?: string | null;
  legal_links?: ThemeLegalLink[];
  languages?: string[];
  texts?: Record<string, Record<string, string | null> | null>;
}

export interface VelocityRule extends ApiObject {
  window_seconds: number;
  delay_threshold: number;
  block_threshold: number;
}

export interface CodeGuessingRule extends ApiObject {
  max_failures: number;
  lock_seconds: number;
  free_codes?: number;
  max_code_wait_seconds?: number;
}

/** The members of the risk policy that an update sends. An update replaces the policy (PUT). */
export interface RiskPolicyWrite {
  ip_velocity: VelocityRule;
  identifier_velocity: VelocityRule;
  ip_identifiers: VelocityRule;
  code_guessing: CodeGuessingRule;
  delay_ms: number;
}

export interface RiskPolicy extends RiskPolicyWrite, ApiObject {
  updated_at?: string;
}

export const FLOW_TYPES = ['sign_in', 'registration', 'verification', 'recovery', 'settings'] as const;
export type FlowType = (typeof FLOW_TYPES)[number];
/**
 * The methods of a flow definition. Preview 3 adds `password`, `sms_code` and `magic_link` for the
 * `sign_in` and `registration` flows.
 */
export type FlowMethod =
  | 'passkey'
  | 'email_code'
  | 'security_key'
  | 'totp'
  | 'recovery_code'
  | 'password'
  | 'sms_code'
  | 'magic_link';

/** When the step `profile` of the `sign_in` and `registration` flows occurs. */
export type ProfileStep = 'missing_traits' | 'registration';

/** The members of a flow definition that an update sends. An update replaces the definition (PUT). */
export interface FlowDefinitionUpdate {
  enabled: boolean;
  methods: FlowMethod[];
  /** `sign_in` and `registration` only. When the step `profile` occurs. */
  profile_step?: ProfileStep;
  registration_enabled?: boolean;
  passkey_enrollment?: 'offer' | 'skip';
  schema_id?: string;
}

export interface FlowDefinition extends ApiObject {
  type: FlowType;
  enabled: boolean;
  methods: FlowMethod[];
  profile_step?: ProfileStep;
  registration_enabled?: boolean;
  passkey_enrollment?: 'offer' | 'skip';
  schema_id?: string;
  updated_at: string;
}

export const WEBHOOK_EVENT_TYPES = [
  'oathid.identity.created',
  'oathid.identity.updated',
  'oathid.identity.deleted',
  'oathid.credential.added',
  'oathid.credential.removed',
  'oathid.session.created',
  'oathid.session.revoked',
  'oathid.flow.completed',
  'oathid.flow.failed',
  'oathid.risk.decision',
] as const;
export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

export interface WebhookCreate {
  url: string;
  event_types: WebhookEventType[];
  enabled?: boolean;
  description?: string;
}

/** The body of a webhook update: a JSON Merge Patch. */
export interface WebhookUpdate {
  url?: string;
  event_types?: WebhookEventType[];
  enabled?: boolean;
  description?: string;
}

export interface Webhook extends ApiObject {
  id: string;
  url: string;
  /** The event types. The app shows a type that it does not know as its name. */
  event_types: string[];
  enabled: boolean;
  description?: string;
  created_at: string;
  updated_at: string;
}

/** The create response. The API shows the signing secret one time only. */
export interface WebhookWithSecret extends Webhook {
  secret: string;
}

export interface WebhookTestResult extends ApiObject {
  event_id: string;
}

// Connections and identity imports (oathid/sdk-node#15). A connection is an upstream
// provider for social sign-in, OIDC or SAML 2.0. An identity import is a job that makes
// identities from an NDJSON file.

export const CONNECTION_TYPES = ['oidc', 'oauth2', 'saml'] as const;
export type ConnectionType = (typeof CONNECTION_TYPES)[number];
export const CONNECTION_PRESETS = ['google', 'apple', 'microsoft', 'facebook', 'github'] as const;
/** A preset gives the values of a known provider. Null for a generic connection. */
export type ConnectionPreset = (typeof CONNECTION_PRESETS)[number] | null;

/** SAML 2.0 only. The connection has `idp_metadata_url` or `idp_metadata_xml`. */
export interface ConnectionSaml {
  idp_metadata_url?: string;
  idp_metadata_xml?: string;
  entity_id?: string;
}

/** The preset `apple` only. The private key is write only. */
export interface ConnectionAppleWrite {
  team_id?: string;
  key_id?: string;
  private_key?: string;
}

/** The members of a connection that a create or an update sends. */
export interface ConnectionWrite {
  name?: string;
  enabled?: boolean;
  /** If true, the step `identifier` has a button for the connection. */
  button?: boolean;
  /** Email domains: an email address with one of these domains goes to the connection. */
  domains?: string[];
  trust_email_verified?: boolean;
  client_id?: string;
  /** Write only. A read gives `client_secret_set`. */
  client_secret?: string;
  issuer?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
  userinfo_endpoint?: string;
  scopes?: string[];
  mapping?: Record<string, string>;
  saml?: ConnectionSaml;
  apple?: ConnectionAppleWrite;
}

export interface ConnectionCreate extends ConnectionWrite {
  type: ConnectionType;
  preset?: ConnectionPreset;
  name: string;
  enabled: boolean;
}

/**
 * The body of a connection update: a JSON Merge Patch (RFC 7396) of ConnectionWrite. A null
 * value removes the member. A patch without `client_secret` or `apple.private_key` keeps the
 * stored value.
 */
export interface ConnectionPatch {
  name?: string;
  enabled?: boolean;
  button?: boolean;
  domains?: string[];
  trust_email_verified?: boolean;
  client_id?: string | null;
  client_secret?: string;
  issuer?: string | null;
  authorization_endpoint?: string | null;
  token_endpoint?: string | null;
  userinfo_endpoint?: string | null;
  scopes?: string[] | null;
  mapping?: Record<string, string | null> | null;
  saml?: { idp_metadata_url?: string | null; idp_metadata_xml?: string | null; entity_id?: string | null } | null;
  apple?: { team_id?: string | null; key_id?: string | null; private_key?: string } | null;
}

/** A connection. The API never sends the client secret or the private key. */
export interface Connection extends ApiObject {
  id: string;
  type: ConnectionType;
  preset: ConnectionPreset;
  name: string;
  enabled: boolean;
  button: boolean;
  domains: string[];
  trust_email_verified: boolean;
  client_id?: string;
  client_secret_set: boolean;
  issuer?: string;
  authorization_endpoint?: string;
  token_endpoint?: string;
  userinfo_endpoint?: string;
  scopes?: string[];
  mapping?: Record<string, string>;
  saml?: ConnectionSaml;
  apple?: { team_id?: string; key_id?: string; private_key_set?: boolean; [extra: string]: unknown };
  /** The redirect URI of the connection at the provider. */
  callback_url: string;
  /** The type `saml` only. The service provider metadata of OathID for the connection. */
  saml_metadata_url?: string;
  created_at: string;
  updated_at: string;
}

export const IDENTITY_IMPORT_STATES = ['queued', 'running', 'completed', 'failed'] as const;
export type IdentityImportState = (typeof IDENTITY_IMPORT_STATES)[number];

/** One line with an error. It contains no value from the file. */
export interface IdentityImportError extends ApiObject {
  /** The line number in the file. The first line is 1. */
  line: number;
  code: string;
  /** The JSON Pointer of the field with the error, for example "/identifiers/0/value". */
  field?: string;
}

/** An identity import job. */
export interface IdentityImport extends ApiObject {
  id: string;
  state: IdentityImportState;
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  /** The first errors of the job. */
  errors: IdentityImportError[];
  /** True if the job has more errors than the list. */
  errors_truncated: boolean;
  created_at: string;
  completed_at: string | null;
}

// Module configuration and tenant secrets (oathid/sdk-node#79). The module catalog of the
// binary gives the JSON Schema of the configuration of each module. A configuration refers
// to a tenant secret by its name. No response gives the value of a secret.

/** A module of the binary. The item has no configuration value and no secret. */
export interface Module extends ApiObject {
  id: string;
  /** The slot of the interface catalog, or null for a module without a slot, for example a social connector. */
  slot: string | null;
  name: string;
  /** The interface ID of the module, for example `sms.Sender/v1`. */
  interface: string;
  /** True for the module that a slot uses without a value in `settings.modules`. */
  built_in: boolean;
  /** False if the deployment refuses the module. The app does not offer it. */
  permitted: boolean;
  /** The JSON Schema (draft 2020-12) of the configuration, or null if the module has no configuration. */
  config_schema: Record<string, unknown> | null;
}

/**
 * The body of a tenant update: a JSON Merge Patch (RFC 7396). The modules page sends only the
 * members `settings.modules` and `settings.module_config`. A null value of a slot in
 * `module_config` removes the configuration of the slot.
 */
export interface TenantPatch {
  settings?: {
    modules?: Record<string, string>;
    module_config?: Record<string, Record<string, unknown> | null>;
  };
}

// The directory module of a tenant (oathid/sdk-node#107). An identity import can read the
// directory, and the hook migrate_credential can use the directory module in place of a URL.

/** The JSON body of an identity import from a source of the tenant, in place of the NDJSON body. */
export interface IdentityImportSource {
  source: 'directory';
}

export type HookFailurePolicy = 'fail_closed' | 'fail_open';

/** The hook migrate_credential with an HTTPS endpoint. The secret is write only: a read never gives it. */
export interface UrlHookConfig {
  url: string;
  timeout_ms?: number;
  failure_policy?: HookFailurePolicy;
  secret?: string;
}

/** The hook migrate_credential without a URL: OathID examines the password with a bind to the directory module. */
export interface ModuleHookConfig {
  module: 'directory';
  timeout_ms?: number;
  failure_policy?: HookFailurePolicy;
}

/** The hook migrate_credential: one form of the oneOf of admin.yaml. */
export type MigrateCredentialHook = UrlHookConfig | ModuleHookConfig;

/**
 * The body of the tenant update of the hook page: a JSON Merge Patch (RFC 7396) of
 * `settings.hooks.migrate_credential`. A null member removes the member, and a null hook removes
 * the hook. Thus a change of the form sends `url: null` or `module: null`.
 */
export interface TenantHooksPatch {
  settings?: {
    hooks: {
      migrate_credential: { [K in keyof UrlHookConfig | keyof ModuleHookConfig]?: (UrlHookConfig & ModuleHookConfig)[K] | null } | null;
    };
  };
}

/** A secret of a tenant, without its value. */
export interface TenantSecret extends ApiObject {
  name: string;
  created_at: string;
  /** The time of the last change of the value. */
  updated_at: string;
}

/** The body of a secret update. The value is write only. */
export interface TenantSecretWrite {
  value: string;
}
