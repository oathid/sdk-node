/*
 * Generated from openapi/admin.yaml (OathID Admin API 0.1.0, server commit b3b364d50e37fa902f9fb705970f0dadeb74fb25)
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
  /**
   * The maximum age of the last authentication of a session for a change of a
   * credential in the `settings` flow. If the session is older, the flow asks
   * for an authentication first.
   */
  reauthentication_max_age_seconds?: number;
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
   * Only a first-party client can start native flows and use the session
   * endpoints with an access token. A client without this flag gets the codes
   * and the tokens of a person only after the consent of the person: the
   * sign-in flow then has the step `consent`. The person can revoke the
   * consent in the `settings` flow.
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
  /**
   * The version of the consent policy text of the client. A consent of a person
   * applies to one version. After a change of the version, the next
   * authorization request of the client shows the consent step again. The
   * tokens of the previous consent stay valid until the person accepts the new
   * version. Then a token is valid only if the new consent contains its
   * scopes. A refresh can ask for fewer scopes. An empty value or `null` in a
   * merge patch sets the default.
   */
  consent_policy_version?: string;
  /**
   * The iOS apps of the client that use the passkeys of the tenant: the app ID
   * `<Team ID>.<bundle ID>` of each app. The file
   * `/.well-known/apple-app-site-association` of the tenant lists them in
   * `webcredentials.apps`. Only a first-party client can have native apps.
   * Else the request gets `validation_failed` with the field error
   * `first_party_required`. `null` in a merge patch removes all iOS apps.
   */
  ios_app_ids?: Array<string>;
  /**
   * The Android apps of the client that use the passkeys of the tenant. The
   * file `/.well-known/assetlinks.json` of the tenant gives each app the
   * relation `delegate_permission/common.get_login_creds`. The WebAuthn check
   * of the tenant accepts the origin `android:apk-key-hash:` of each
   * fingerprint, together with the web origins. Only a first-party client can
   * have native apps. `null` in a merge patch removes all Android apps.
   */
  android_apps?: Array<AndroidApp>;
};

export type AndroidApp = {
  package_name: string;
  /**
   * The SHA-256 fingerprints of the signing certificates of the app: 32 bytes
   * in hex, with a colon between two bytes. OathID keeps them in uppercase.
   */
  sha256_cert_fingerprints: Array<string>;
};

export type ClientCreate = {
  name: string;
  /**
   * Only a first-party client can start native flows and use the session
   * endpoints with an access token. A client without this flag gets the codes
   * and the tokens of a person only after the consent of the person: the
   * sign-in flow then has the step `consent`. The person can revoke the
   * consent in the `settings` flow.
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
  /**
   * The version of the consent policy text of the client. A consent of a person
   * applies to one version. After a change of the version, the next
   * authorization request of the client shows the consent step again. The
   * tokens of the previous consent stay valid until the person accepts the new
   * version. Then a token is valid only if the new consent contains its
   * scopes. A refresh can ask for fewer scopes. An empty value or `null` in a
   * merge patch sets the default.
   */
  consent_policy_version?: string;
  /**
   * The iOS apps of the client that use the passkeys of the tenant: the app ID
   * `<Team ID>.<bundle ID>` of each app. The file
   * `/.well-known/apple-app-site-association` of the tenant lists them in
   * `webcredentials.apps`. Only a first-party client can have native apps.
   * Else the request gets `validation_failed` with the field error
   * `first_party_required`. `null` in a merge patch removes all iOS apps.
   */
  ios_app_ids?: Array<string>;
  /**
   * The Android apps of the client that use the passkeys of the tenant. The
   * file `/.well-known/assetlinks.json` of the tenant gives each app the
   * relation `delegate_permission/common.get_login_creds`. The WebAuthn check
   * of the tenant accepts the origin `android:apk-key-hash:` of each
   * fingerprint, together with the web origins. Only a first-party client can
   * have native apps. `null` in a merge patch removes all Android apps.
   */
  android_apps?: Array<AndroidApp>;
  /** An optional fixed client ID. If it is not given, OathID makes one. */
  id?: string;
};

export type ClientUpdate = ClientFields;

export type Client = {
  name: string;
  /**
   * Only a first-party client can start native flows and use the session
   * endpoints with an access token. A client without this flag gets the codes
   * and the tokens of a person only after the consent of the person: the
   * sign-in flow then has the step `consent`. The person can revoke the
   * consent in the `settings` flow.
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
  /**
   * The version of the consent policy text of the client. A consent of a person
   * applies to one version. After a change of the version, the next
   * authorization request of the client shows the consent step again. The
   * tokens of the previous consent stay valid until the person accepts the new
   * version. Then a token is valid only if the new consent contains its
   * scopes. A refresh can ask for fewer scopes. An empty value or `null` in a
   * merge patch sets the default.
   */
  consent_policy_version?: string;
  /**
   * The iOS apps of the client that use the passkeys of the tenant: the app ID
   * `<Team ID>.<bundle ID>` of each app. The file
   * `/.well-known/apple-app-site-association` of the tenant lists them in
   * `webcredentials.apps`. Only a first-party client can have native apps.
   * Else the request gets `validation_failed` with the field error
   * `first_party_required`. `null` in a merge patch removes all iOS apps.
   */
  ios_app_ids?: Array<string>;
  /**
   * The Android apps of the client that use the passkeys of the tenant. The
   * file `/.well-known/assetlinks.json` of the tenant gives each app the
   * relation `delegate_permission/common.get_login_creds`. The WebAuthn check
   * of the tenant accepts the origin `android:apk-key-hash:` of each
   * fingerprint, together with the web origins. Only a first-party client can
   * have native apps. `null` in a merge patch removes all Android apps.
   */
  android_apps?: Array<AndroidApp>;
  id: string;
  type: "public" | "confidential";
  created_at: string;
  updated_at: string;
};

export type ClientWithSecret = {
  name: string;
  /**
   * Only a first-party client can start native flows and use the session
   * endpoints with an access token. A client without this flag gets the codes
   * and the tokens of a person only after the consent of the person: the
   * sign-in flow then has the step `consent`. The person can revoke the
   * consent in the `settings` flow.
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
  /**
   * The version of the consent policy text of the client. A consent of a person
   * applies to one version. After a change of the version, the next
   * authorization request of the client shows the consent step again. The
   * tokens of the previous consent stay valid until the person accepts the new
   * version. Then a token is valid only if the new consent contains its
   * scopes. A refresh can ask for fewer scopes. An empty value or `null` in a
   * merge patch sets the default.
   */
  consent_policy_version?: string;
  /**
   * The iOS apps of the client that use the passkeys of the tenant: the app ID
   * `<Team ID>.<bundle ID>` of each app. The file
   * `/.well-known/apple-app-site-association` of the tenant lists them in
   * `webcredentials.apps`. Only a first-party client can have native apps.
   * Else the request gets `validation_failed` with the field error
   * `first_party_required`. `null` in a merge patch removes all iOS apps.
   */
  ios_app_ids?: Array<string>;
  /**
   * The Android apps of the client that use the passkeys of the tenant. The
   * file `/.well-known/assetlinks.json` of the tenant gives each app the
   * relation `delegate_permission/common.get_login_creds`. The WebAuthn check
   * of the tenant accepts the origin `android:apk-key-hash:` of each
   * fingerprint, together with the web origins. Only a first-party client can
   * have native apps. `null` in a merge patch removes all Android apps.
   */
  android_apps?: Array<AndroidApp>;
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
  type: "passkey" | "security_key" | "totp" | "recovery_codes";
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

/**
 * All data of one identity, without secrets: no token hashes, no TOTP secret, no
 * hashes of recovery codes and no key material of passkeys. An audit event has
 * `ip_address` only if the identity is its actor.
 */
export type IdentityExport = {
  exported_at: string;
  identity: {
    id: string;
    schema_id: string;
    state: string;
    traits: {
      [key: string]: unknown;
    };
    created_at: string;
    updated_at: string;
  };
  identifiers: Array<{
    type: string;
    value: string;
    verified: boolean;
    verified_at: string | null;
    created_at: string;
  }>;
  credentials: Array<{
    id: string;
    /** `passkey`, `security_key`, `totp` or `recovery_codes`. Other values can occur in a subsequent release. */
    type: string;
    name: string | null;
    transports: Array<string>;
    created_at: string;
    last_used_at: string | null;
  }>;
  /** All sessions of the identity, also the revoked and the expired sessions that the database keeps. */
  sessions: Array<{
    id: string;
    created_at: string;
    authenticated_at: string;
    expires_at: string;
    revoked_at: string | null;
    revoke_cause: string | null;
    amr: Array<string>;
    acr: string;
    methods: Array<string>;
    device: {
      user_agent: string | null;
      ip_address: string | null;
    };
  }>;
  /**
   * All known devices of the identity (browsers with a device cookie of the
   * identity), also the revoked and the expired devices that the database keeps.
   * The export never gives the device cookie.
   */
  devices: Array<{
    id: string;
    created_at: string;
    last_used_at: string;
    expires_at: string;
    revoked_at: string | null;
    user_agent: string | null;
  }>;
  /** The consent records of the identity, also the revoked records. */
  consents: Array<{
    client_id: string;
    client_name: string;
    purpose: string;
    policy_version: string;
    scopes: Array<string>;
    granted_at: string;
    updated_at: string;
    revoked_at: string | null;
  }>;
  /**
   * The audit events with the identity as the actor or the target, and the events of
   * its sessions and credentials, the oldest first.
   */
  audit_events: Array<{
    id: string;
    time: string;
    action: string;
    actor: {
      type: string;
      id: string | null;
    };
    target: {
      type: string;
      id: string | null;
    };
    cause_codes: Array<string>;
    details: {
      [key: string]: unknown;
    };
    ip_address: string | null;
  }>;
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
  /**
   * The sign-in methods of the flow, in the sequence of the UI: `passkey` and
   * `email_code`. For the `settings` flow: the credentials that a person can
   * manage, `passkey`, `security_key`, `totp` and `recovery_code`. For the
   * `recovery` flow: the recovery methods, `email_code` and `recovery_code`.
   */
  methods: Array<"passkey" | "email_code" | "security_key" | "totp" | "recovery_code">;
  /** `sign_in` only. If `true`, an unknown identifier starts a registration. */
  registration_enabled?: boolean;
  /** After a registration, `offer` adds the step `passkey_enroll`. */
  passkey_enrollment?: "offer" | "skip";
  schema_id?: string;
};

export type FlowDefinition = {
  enabled: boolean;
  /**
   * The sign-in methods of the flow, in the sequence of the UI: `passkey` and
   * `email_code`. For the `settings` flow: the credentials that a person can
   * manage, `passkey`, `security_key`, `totp` and `recovery_code`. For the
   * `recovery` flow: the recovery methods, `email_code` and `recovery_code`.
   */
  methods: Array<"passkey" | "email_code" | "security_key" | "totp" | "recovery_code">;
  /** `sign_in` only. If `true`, an unknown identifier starts a registration. */
  registration_enabled?: boolean;
  /** After a registration, `offer` adds the step `passkey_enroll`. */
  passkey_enrollment?: "offer" | "skip";
  schema_id?: string;
  type: "sign_in" | "registration" | "verification" | "recovery" | "settings";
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
  /**
   * Flow submits for one identifier. This rule never blocks a submit that can
   * sign in, because anybody who knows the identifier could then stop the
   * sign-ins of its owner (record 0023). For these submits, the action is
   * `delay` from `delay_threshold`, and also from `block_threshold`. Only the
   * request of the `settings` flow that sends a code to a new email address gets
   * `block` from `block_threshold`. That block protects the owner of the address
   * against emails, and it stops no sign-in.
   */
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
  /**
   * Incorrect email codes and new codes. The rule never locks an identifier
   * (record 0023).
   *
   * - Each source: after `max_failures` incorrect codes from one IP address in
   *   `lock_seconds`, the risk engine blocks the email codes of that IP address
   *   for `lock_seconds` (at most one day). After 3 x `max_failures` incorrect
   *   codes from one network (the /24 of an IPv4 address, the /64 of an IPv6
   *   address), it blocks the email codes of that network. Then each code
   *   submit and each resend of a code from that source gets `429`
   *   `rate_limited` with the cause code `code_guessing`. The start of a flow,
   *   the identifier step and the other methods stay possible. Other sources
   *   stay possible for the same identifier.
   * - Each identifier, incorrect codes: after 3 incorrect codes for one
   *   identifier in `lock_seconds`, each code submit for that identifier gets
   *   the action `delay` with the cause code `code_guessing`. The delay is
   *   `delay_ms`, and it doubles for each more incorrect code, to a maximum of
   *   10 seconds.
   * - Each identifier, new codes: the first `free_codes` codes for one
   *   identifier in 24 hours have no wait. Before code number `free_codes` + k
   *   (k >= 1), at least 2^k minutes must pass after the previous code, to a
   *   maximum of `max_code_wait_seconds`. During the wait, the request for a
   *   code gets `400` with the message `error.code_wait` or
   *   `error.resend_limit`, and OathID sends no email. When an identifier
   *   passes `free_codes`, the risk engine records the action `delay` with the
   *   cause code `code_send_velocity`. With the defaults, one identifier gets
   *   at most 19 codes in 24 hours (3 free, then waits of 2, 4, 8, 16, 32, 64
   *   and 120 minutes). Each code has 5 tries, thus a person can guess at most
   *   95 times in 24 hours, from 1,000,000 possible codes.
   */
  code_guessing: {
    max_failures: number;
    lock_seconds: number;
    /** Optional. The codes for one identifier in 24 hours without a wait. */
    free_codes?: number;
    /** Optional. The maximum wait before a new code for one identifier. 0 gives no wait. */
    max_code_wait_seconds?: number;
  };
  /**
   * The time that the action `delay` adds to a response. For incorrect codes
   * for one identifier, the delay starts at this time and doubles (see
   * `code_guessing`).
   */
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

/** The credential of a request to the Admin API. */
export type Principal = {
  /**
   * The type of the credential. A subsequent release adds the value `staff`
   * for the sign-in of a staff member. A client must accept an unknown value.
   */
  type: "api_key";
  /** The ID of the credential. For `api_key`, the ID of the API key. */
  id: string;
  name: string;
  role: Role;
  /** The assigned tenants. Empty for `owner` and for access to all tenants. */
  tenant_ids: Array<string>;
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
