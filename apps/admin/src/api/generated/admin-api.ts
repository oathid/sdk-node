/*
 * Generated from openapi/admin.yaml (OathID Admin API 0.1.0, server commit 9b6687f05f474e35ce3a306937f9fb69021e4a2c)
 * by scripts/generate-api-types.ts. Do not change this file by hand.
 */

/** Problem Details (RFC 9457) with the members `code` and `trace_id`. */
export type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: string;
  trace_id?: string;
  errors?: Array<{
    pointer: string;
    /**
     * The code of the field error. A theme can get `contrast_too_low`
     * and `color_format`.
     */
    code: string;
    detail?: string;
    /** For `contrast_too_low`, the color scheme of the pair. */
    scheme?: "light" | "dark";
    /** For `contrast_too_low`, the foreground token and the background token. */
    pair?: Array<string>;
    /** For `contrast_too_low`, the contrast ratio of the pair, truncated to two decimals. */
    ratio?: number;
    /** For `contrast_too_low`, the necessary contrast ratio (4.5 for text, 3 for other parts). */
    required?: number;
  }>;
};

/** If `null`, the list has no more items. */
export type NextCursor = string | null;

export type TenantSettings = {
  access_token_ttl_seconds?: number;
  /** The lifetime of a refresh token from the sign-in. */
  refresh_token_ttl_seconds?: number;
  session_ttl_seconds?: number;
  flow_ttl_seconds?: number;
  code_ttl_seconds?: number;
  email_from?: string;
  /** The locale (BCP 47) of a flow when the request gives no locale that OathID supports. */
  default_locale?: string;
  /** The locales (BCP 47) that the flows of the tenant can select. The default is each locale that has email templates. */
  locales?: Array<string>;
  webauthn?: {
    rp_id?: string;
    rp_name?: string;
    origins?: Array<string>;
  };
  hooks?: HookSettings;
};

/** The hooks of the tenant. `api/openapi/hooks.yaml` gives the request and response bodies. */
export type HookSettings = {
  before_registration?: HookConfig;
  after_registration?: HookConfig;
  before_token?: HookConfig;
};

export type HookConfig = ({
  url: string;
  timeout_ms?: number;
  failure_policy?: "fail_closed" | "fail_open";
  /**
   * The Standard Webhooks secret: `whsec_` and 16 to 64 bytes in standard
   * Base64. It is required when you add a hook. OathID never returns it.
   * A merge patch without `secret` keeps the stored secret.
   */
  secret?: string;
}) | null;

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  domain?: string | null;
  issuer: string;
  ui_url: string;
  settings: TenantSettings;
  created_at: string;
  updated_at: string;
};

export type TenantCreate = {
  slug: string;
  name: string;
  /** The host (and optional port) of the tenant. If set and `issuer` is not set, the issuer is `https://{domain}`. */
  domain?: string | null;
  /**
   * The issuer URL. It is required if `domain` is not set. A tenant without a
   * domain must have an issuer that ends with `/t/{slug}`.
   */
  issuer?: string;
  /** The URL of the user-facing UI. The default is the issuer URL. */
  ui_url?: string;
  settings?: TenantSettings;
};

export type TenantUpdate = {
  name?: string;
  domain?: string | null;
  issuer?: string;
  ui_url?: string;
  settings?: TenantSettings;
};

export type TenantList = {
  data: Array<Tenant>;
  next_cursor: NextCursor;
};

export type ClientFields = {
  name?: string;
  /**
   * Only a first-party client can start native flows. Release 0.1 has no
   * consent screen: the authorize endpoint gives codes to each client of the
   * tenant without a consent step.
   */
  first_party?: boolean;
  redirect_uris?: Array<string>;
  post_logout_redirect_uris?: Array<string>;
  /** The origins for CORS and for the `return_to` of browser flows. */
  allowed_origins?: Array<string>;
  grant_types?: Array<"authorization_code" | "refresh_token" | "client_credentials">;
  scopes?: Array<string>;
  /** `none` is for public clients with PKCE. */
  token_endpoint_auth_method?: "none" | "client_secret_basic" | "private_key_jwt";
  /** The public keys of the client for `private_key_jwt`, as a JWK Set. */
  jwks?: {
    [key: string]: unknown;
  } | null;
  /**
   * The algorithm of the ID tokens and of the access tokens of the client.
   * OathID signs them with the current tenant key of this algorithm. RS256
   * uses an RSA key. ES256 uses an EC key on the curve P-256.
   */
  id_token_signed_response_alg?: "RS256" | "ES256";
  theme_id?: string | null;
};

export type ClientCreate = {
  name: string;
  /**
   * Only a first-party client can start native flows. Release 0.1 has no
   * consent screen: the authorize endpoint gives codes to each client of the
   * tenant without a consent step.
   */
  first_party?: boolean;
  redirect_uris?: Array<string>;
  post_logout_redirect_uris?: Array<string>;
  /** The origins for CORS and for the `return_to` of browser flows. */
  allowed_origins?: Array<string>;
  grant_types?: Array<"authorization_code" | "refresh_token" | "client_credentials">;
  scopes?: Array<string>;
  /** `none` is for public clients with PKCE. */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "private_key_jwt";
  /** The public keys of the client for `private_key_jwt`, as a JWK Set. */
  jwks?: {
    [key: string]: unknown;
  } | null;
  /**
   * The algorithm of the ID tokens and of the access tokens of the client.
   * OathID signs them with the current tenant key of this algorithm. RS256
   * uses an RSA key. ES256 uses an EC key on the curve P-256.
   */
  id_token_signed_response_alg?: "RS256" | "ES256";
  theme_id?: string | null;
  /** An optional fixed client ID. If it is not given, OathID makes one. */
  id?: string;
};

export type ClientUpdate = ClientFields;

export type Client = {
  name: string;
  /**
   * Only a first-party client can start native flows. Release 0.1 has no
   * consent screen: the authorize endpoint gives codes to each client of the
   * tenant without a consent step.
   */
  first_party: boolean;
  redirect_uris: Array<string>;
  post_logout_redirect_uris?: Array<string>;
  /** The origins for CORS and for the `return_to` of browser flows. */
  allowed_origins?: Array<string>;
  grant_types: Array<"authorization_code" | "refresh_token" | "client_credentials">;
  scopes?: Array<string>;
  /** `none` is for public clients with PKCE. */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "private_key_jwt";
  /** The public keys of the client for `private_key_jwt`, as a JWK Set. */
  jwks?: {
    [key: string]: unknown;
  } | null;
  /**
   * The algorithm of the ID tokens and of the access tokens of the client.
   * OathID signs them with the current tenant key of this algorithm. RS256
   * uses an RSA key. ES256 uses an EC key on the curve P-256.
   */
  id_token_signed_response_alg?: "RS256" | "ES256";
  theme_id?: string | null;
  id: string;
  type: "public" | "confidential";
  created_at: string;
  updated_at: string;
};

export type ClientWithSecret = {
  name: string;
  /**
   * Only a first-party client can start native flows. Release 0.1 has no
   * consent screen: the authorize endpoint gives codes to each client of the
   * tenant without a consent step.
   */
  first_party: boolean;
  redirect_uris: Array<string>;
  post_logout_redirect_uris?: Array<string>;
  /** The origins for CORS and for the `return_to` of browser flows. */
  allowed_origins?: Array<string>;
  grant_types: Array<"authorization_code" | "refresh_token" | "client_credentials">;
  scopes?: Array<string>;
  /** `none` is for public clients with PKCE. */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "private_key_jwt";
  /** The public keys of the client for `private_key_jwt`, as a JWK Set. */
  jwks?: {
    [key: string]: unknown;
  } | null;
  /**
   * The algorithm of the ID tokens and of the access tokens of the client.
   * OathID signs them with the current tenant key of this algorithm. RS256
   * uses an RSA key. ES256 uses an EC key on the curve P-256.
   */
  id_token_signed_response_alg?: "RS256" | "ES256";
  theme_id?: string | null;
  id: string;
  type: "public" | "confidential";
  created_at: string;
  updated_at: string;
  /** Shown one time only. */
  client_secret?: string;
};

export type ClientList = {
  data: Array<Client>;
  next_cursor: NextCursor;
};

export type Identifier = {
  type: "email" | "phone";
  /** Lowercase for an email address, E.164 for a phone number. */
  value: string;
  verified: boolean;
  verified_at?: string | null;
};

export type IdentityLock = {
  /** The cause code of the lock. */
  cause: string;
  until: string;
};

export type Identity = {
  id: string;
  schema_id: string;
  state: "active" | "disabled";
  traits: {
    [key: string]: unknown;
  };
  identifiers: Array<Identifier>;
  lock: IdentityLock | null;
  created_at: string;
  updated_at: string;
};

export type IdentityCreate = {
  schema_id?: string;
  state?: "active" | "disabled";
  traits: {
    [key: string]: unknown;
  };
  /** If `true`, OathID marks the identifiers from the traits as verified. */
  verified?: boolean;
};

export type IdentityUpdate = {
  state?: "active" | "disabled";
  traits?: {
    [key: string]: unknown;
  };
};

export type IdentityList = {
  data: Array<Identity>;
  next_cursor: NextCursor;
};

export type Credential = {
  id: string;
  type: "passkey";
  name?: string | null;
  aaguid?: string | null;
  transports?: Array<string>;
  backed_up?: boolean;
  created_at: string;
  last_used_at?: string | null;
};

export type CredentialList = {
  data: Array<Credential>;
  next_cursor: NextCursor;
};

export type Session = {
  id: string;
  identity_id: string;
  amr: Array<string>;
  acr: string;
  authenticated_at: string;
  expires_at: string;
  revoked_at?: string | null;
  revoke_cause?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at?: string;
};

export type SessionList = {
  data: Array<Session>;
  next_cursor: NextCursor;
};

export type IdentitySchemaCreate = {
  id?: string;
  name: string;
  /**
   * A JSON Schema (draft 2020-12) for the traits. A string property with
   * `"x-oathid": {"identifier": "email"}` is an identifier.
   */
  schema: {
    [key: string]: unknown;
  };
};

export type IdentitySchema = {
  id: string;
  name: string;
  /**
   * A JSON Schema (draft 2020-12) for the traits. A string property with
   * `"x-oathid": {"identifier": "email"}` is an identifier.
   */
  schema: {
    [key: string]: unknown;
  };
  created_at: string;
};

export type SchemaList = {
  data: Array<IdentitySchema>;
  next_cursor: NextCursor;
};

export type FlowDefinitionUpdate = {
  enabled: boolean;
  /** The sign-in methods of the flow, in the sequence of the UI. */
  methods: Array<"passkey" | "email_code">;
  /** `sign_in` only. If `true`, an unknown identifier starts a registration. */
  registration_enabled?: boolean;
  /** After a registration, `offer` adds the step `passkey_enroll`. */
  passkey_enrollment?: "offer" | "skip";
  schema_id?: string;
};

export type FlowDefinition = {
  enabled: boolean;
  /** The sign-in methods of the flow, in the sequence of the UI. */
  methods: Array<"passkey" | "email_code">;
  /** `sign_in` only. If `true`, an unknown identifier starts a registration. */
  registration_enabled?: boolean;
  /** After a registration, `offer` adds the step `passkey_enroll`. */
  passkey_enrollment?: "offer" | "skip";
  schema_id?: string;
  type: "sign_in" | "registration" | "verification";
  updated_at: string;
};

export type ThemeWrite = {
  name?: string;
  /** If `null`, the theme is the default theme of the tenant. */
  client_id?: string | null;
  /**
   * Design tokens, for the light color scheme and for the tokens that are not
   * colors. Each color token of the UIs must be `#rgb` or `#rrggbb`. Each
   * color pair must have the contrast of WCAG 2.2 level AA. A token that is
   * not set has the built-in value of the UI.
   */
  tokens?: Record<string, string>;
  /**
   * Optional. The color tokens for the dark color scheme, with the same names
   * as `tokens`. The same rules apply. A token that is not set has the
   * built-in dark value of the UI. `null` or an empty object is the same as
   * no dark set. Send `null` in an update to remove the set. A theme without
   * a dark set has no `tokens_dark` member.
   */
  tokens_dark?: Record<string, string> | null;
  logo_url?: string | null;
  legal_links?: Array<{
    key: string;
    text?: string;
    url: string;
  }>;
  languages?: Array<string>;
  texts?: Record<string, Record<string, string>>;
};

export type Theme = {
  name: string;
  /** If `null`, the theme is the default theme of the tenant. */
  client_id?: string | null;
  /**
   * Design tokens, for the light color scheme and for the tokens that are not
   * colors. Each color token of the UIs must be `#rgb` or `#rrggbb`. Each
   * color pair must have the contrast of WCAG 2.2 level AA. A token that is
   * not set has the built-in value of the UI.
   */
  tokens: Record<string, string>;
  /**
   * Optional. The color tokens for the dark color scheme, with the same names
   * as `tokens`. The same rules apply. A token that is not set has the
   * built-in dark value of the UI. `null` or an empty object is the same as
   * no dark set. Send `null` in an update to remove the set. A theme without
   * a dark set has no `tokens_dark` member.
   */
  tokens_dark?: Record<string, string> | null;
  logo_url?: string | null;
  legal_links?: Array<{
    key: string;
    text?: string;
    url: string;
  }>;
  languages?: Array<string>;
  texts?: Record<string, Record<string, string>>;
  id: string;
  created_at: string;
  updated_at: string;
};

export type ThemeList = {
  data: Array<Theme>;
  next_cursor: NextCursor;
};

export type VelocityRule = {
  window_seconds: number;
  /** From this count in the window, the action is `delay`. */
  delay_threshold: number;
  /** From this count in the window, the action is `block`. */
  block_threshold: number;
};

/**
 * The risk policy of the tenant. Each rule that applies adds its cause code:
 * `ip_velocity`, `identifier_velocity`, `ip_identifiers` or `code_guessing`.
 * The strongest action wins: `block`, then `delay`, then `allow`.
 */
export type RiskPolicy = {
  /** Flow submits from one IP address. */
  ip_velocity: {
    window_seconds: number;
    /** From this count in the window, the action is `delay`. */
    delay_threshold: number;
    /** From this count in the window, the action is `block`. */
    block_threshold: number;
  };
  /** Flow submits for one identifier. */
  identifier_velocity: {
    window_seconds: number;
    /** From this count in the window, the action is `delay`. */
    delay_threshold: number;
    /** From this count in the window, the action is `block`. */
    block_threshold: number;
  };
  /** Different identifiers from one IP address. */
  ip_identifiers: {
    window_seconds: number;
    /** From this count in the window, the action is `delay`. */
    delay_threshold: number;
    /** From this count in the window, the action is `block`. */
    block_threshold: number;
  };
  /** After `max_failures` incorrect codes for one identity, the risk engine locks the identity. */
  code_guessing: {
    max_failures: number;
    lock_seconds: number;
  };
  /** The time that the action `delay` adds to a response. */
  delay_ms: number;
  updated_at?: string;
};

export type SigningKey = {
  kid: string;
  alg: "RS256" | "ES256";
  state: "next" | "current" | "previous" | "retired";
  created_at: string;
  activated_at?: string | null;
  public_jwk: {
    [key: string]: unknown;
  };
};

export type SigningKeyList = {
  data: Array<SigningKey>;
  next_cursor: NextCursor;
};

export type EventType = "oathid.identity.created" | "oathid.identity.updated" | "oathid.identity.deleted" | "oathid.credential.added" | "oathid.credential.removed" | "oathid.session.created" | "oathid.session.revoked" | "oathid.flow.completed" | "oathid.flow.failed" | "oathid.risk.decision";

export type WebhookCreate = {
  url: string;
  event_types: Array<EventType>;
  enabled?: boolean;
  description?: string;
};

export type WebhookUpdate = {
  url?: string;
  event_types?: Array<EventType>;
  enabled?: boolean;
  description?: string;
};

export type Webhook = {
  url: string;
  event_types: Array<EventType>;
  enabled: boolean;
  description?: string;
  id: string;
  created_at: string;
  updated_at: string;
};

export type WebhookWithSecret = {
  url: string;
  event_types: Array<EventType>;
  enabled: boolean;
  description?: string;
  id: string;
  created_at: string;
  updated_at: string;
  /** The Standard Webhooks secret, `whsec_` and Base64. Shown one time only. */
  secret: string;
};

export type WebhookList = {
  data: Array<Webhook>;
  next_cursor: NextCursor;
};

export type AuditEvent = {
  id: string;
  time: string;
  action: string;
  actor: {
    type: "api_key" | "identity" | "client" | "system" | "anonymous";
    id: string | null;
  };
  target: {
    type: string;
    id: string | null;
  };
  cause_codes: Array<string>;
  /** Data of the action, without traits. */
  details?: {
    [key: string]: unknown;
  };
  ip_address?: string | null;
  trace_id?: string | null;
};

export type AuditEventList = {
  data: Array<AuditEvent>;
  next_cursor: NextCursor;
};

export type Role = "owner" | "tenant_admin" | "support_agent" | "auditor";

export type ApiKey = {
  id: string;
  name: string;
  role: Role;
  /** The assigned tenants. Empty for `owner` and for access to all tenants. */
  tenant_ids: Array<string>;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
};

export type ApiKeyCreate = {
  name: string;
  role: Role;
  tenant_ids?: Array<string>;
};

export type ApiKeyWithSecret = {
  id: string;
  name: string;
  role: Role;
  /** The assigned tenants. Empty for `owner` and for access to all tenants. */
  tenant_ids: Array<string>;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
  /** The API key, `oak_` and a secret. Shown one time only. */
  key: string;
};

export type ApiKeyList = {
  data: Array<ApiKey>;
  next_cursor: NextCursor;
};
