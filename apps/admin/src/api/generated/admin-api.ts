/*
 * Generated from openapi/admin.yaml (OathID Admin API 0.1.0, server commit 1697ef400a440f2e07b3107d9ccc93d9e9d1e41a)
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
  /**
   * - `combined`: one form for sign-in and registration, with rate limits
   *   against account enumeration.
   * - `uniform`: the responses for a known and an unknown identifier have the
   *   same status, body and time. The `sign_in` flow does not register: an
   *   unknown identifier gets the same `code` or `password` step, and OathID
   *   refuses each code and each password. The `registration` flow sends the email
   *   `account_exists` to a known address in place of a code, and shows the
   *   same `code` step.
   *
   * The rate limits and the risk engine apply with the two values.
   */
  sign_in_form?: "combined" | "uniform";
  /**
   * The minimum length of a new password (NIST SP 800-63B-4). The maximum
   * length is 128 characters. OathID normalizes a password with Unicode NFKC,
   * and counts the length in code points after the normalization.
   */
  password_min_length?: number;
  /**
   * The regions that can get an SMS, as ISO 3166-1 alpha-2 codes. The default
   * is an empty list: no region. OathID finds the region of a phone number
   * from the full number, because a calling code can have more than one
   * region (`+1`). A phone number of a different region gets the node message
   * `error.phone_country`. While the list is empty, a flow definition cannot
   * have the method `sms_code`. While a flow definition of the tenant has the
   * method `sms_code`, an empty list gets `400` with the problem
   * `validation_failed`.
   */
  sms_countries?: Array<string>;
  hooks?: HookSettings;
  /**
   * The module of each slot of the interface catalog: the slot name to the
   * module ID. A slot without a value uses its built-in module. A response
   * gives each slot with its module. `docs/reference/interface-catalog.md`
   * lists the slots and their interfaces.
   *
   * The module must be in the binary and implement the interface of the
   * slot. The key driver (`keys.driver`) of a tenant cannot change after the
   * creation of the tenant. Else the response is `validation_failed` with
   * the pointer `/settings/modules/<slot>` and one of these codes:
   *
   * - `not_found`: the binary has no module with the ID.
   * - `invalid`: the slot does not exist, or the module implements a
   *   different interface.
   * - `not_permitted`: the request changes the key driver.
   */
  modules?: Record<string, string>;
  /**
   * The configuration of the module of each slot of the interface catalog:
   * the slot name to a JSON object. Each module gives a JSON Schema for its
   * configuration. A missing configuration is an empty object. A module
   * without a schema accepts only an empty object. The built-in modules have
   * no configuration. A response gives each stored configuration.
   *
   * The configuration must not contain a secret value.
   *
   * OathID examines the configuration of a slot when the configuration or
   * the module of the slot changes. Thus a change of the module of a slot
   * can make a change of its configuration necessary. A merge patch with `null`
   * for a slot removes its configuration. If the configuration is not
   * correct, the response is `validation_failed` with a pointer that starts
   * with `/settings/module_config/<slot>` and one of these codes:
   *
   * - `invalid`: the slot does not exist, the slot has no module, or the
   *   configuration does not agree with the schema of the module. The
   *   pointer gives the location in the configuration.
   * - `not_found`: the binary has no module of the slot.
   */
  module_config?: Record<string, Record<string, unknown> | null>;
};

/** The hooks of the tenant. `api/openapi/hooks.yaml` gives the request and response bodies. */
export type HookSettings = {
  before_registration?: HookConfig;
  after_registration?: HookConfig;
  before_token?: HookConfig;
  /**
   * The request of this hook contains a password, thus its `url` must use
   * `https`. In place of `url`, `module` = `directory` makes OathID do the
   * check of the password with a bind to the directory module of the tenant
   * (`ModuleHookConfig`).
   */
  migrate_credential?: ({
    url: string;
    timeout_ms?: number;
    failure_policy?: "fail_closed" | "fail_open";
    /**
     * The Standard Webhooks secret: `whsec_` and 16 to 64 bytes in standard
     * Base64. It is required when you add a hook. OathID never returns it.
     * A merge patch without `secret` keeps the stored secret.
     */
    secret?: string;
  }) | ModuleHookConfig;
};

export type HookConfig = ({
  /**
   * The URL of the hook. The outbound rule applies to each call: OathID refuses
   * a loopback, link-local, private or other special address, also after the
   * DNS lookup. The operator configuration `OATHID_OUTBOUND_ALLOWED_NETWORKS`
   * lets OathID call a private network. Some addresses stay blocked, for
   * example the metadata addresses of the clouds and the link-local
   * addresses. OathID does not follow a redirect. Read
   * [Permit outbound connections to private networks](https://github.com/oathid/oathid/blob/main/docs/how-to/outbound-networks.md).
   */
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

/**
 * A `migrate_credential` hook without a URL. OathID does the check of the
 * password with the module of the tenant. The results are the results of the
 * hook:
 *
 * - A correct password gives `migrate` with the traits of the mapping of the
 *   module. No identifier of the new identity has the verified state.
 * - An incorrect password gives `reject`.
 * - An unknown identifier gives `not_found`.
 * - A different error gives the failure policy.
 *
 * The hook is possible only with a module in the slot `directory`. Else the
 * response is `validation_failed` with the pointer
 * `/settings/hooks/migrate_credential/module`. The hook has no `secret`:
 * OathID ignores a secret.
 */
export type ModuleHookConfig = {
  /** `directory`: a bind to the directory module of the tenant. */
  module: "directory";
  timeout_ms?: number;
  failure_policy?: "fail_closed" | "fail_open";
};

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  domain?: string | null;
  issuer: string;
  ui_url: string;
  settings: TenantSettings;
  /**
   * Read only. Only the read of one tenant (`GET /tenants/{tenant_id}`) gives
   * this member: the codes of the problems of the configuration of the tenant. The admin UI shows each code
   * with the key `warning.<code>`.
   *
   * - `breached_passwords_missing`: a flow definition of the tenant has the
   *   method `password`, and no bundle of the type `breached_passwords` is
   *   loaded. Key `warning.breached_passwords_missing`: "Passwords are on, but
   *   no list of breached passwords is loaded."
   * - `migrate_credential_timing`: the tenant has the hook `migrate_credential`
   *   and the tenant setting `sign_in_form` = `uniform`. The time of the hook call can
   *   show that an identifier is not in the store. Key
   *   `warning.migrate_credential_timing`: "The migrate_credential hook can
   *   show that an account does not exist, because the sign-in form is
   *   uniform."
   * - `sms_smpp_plaintext`: the tenant uses the module `sms.smpp` with `tls`
   *   = `false`. The system ID and the password go over the link without
   *   encryption. Key `warning.sms_smpp_plaintext`: "The SMPP connector
   *   sends the password without encryption."
   *
   * Other codes can occur in a subsequent release.
   */
  warnings?: Array<string>;
  created_at: string;
  updated_at: string;
};

/**
 * The summary of a tenant, for the role `support_agent`. It has only these
 * members: no `settings`, no `warnings`, no `domain` and no times. A subsequent
 * release does not add a member without a change of the roles.
 */
export type TenantSummary = {
  id: string;
  slug: string;
  name: string;
  issuer: string;
  ui_url: string;
};

export type TenantCreate = {
  slug: string;
  name: string;
  /**
   * The host (and optional port) of the tenant. If set and `issuer` is not set,
   * the issuer is `https://{domain}`. OathID stores the canonical form: lower
   * case, the IDNA ASCII form and no dot at the end.
   *
   * A host that ends in a number must be an IPv4 address in the dotted decimal
   * form. The port cannot be the default port of the scheme of the issuer
   * (`443` with `https`, `80` with `http`), because a browser does not send
   * that port. The host without the port cannot be a host of a different
   * tenant (its domain or its issuer), because browsers do not separate cookies
   * by port. Else the request gives the code `taken`. If the key of the request
   * has the role `owner`, the `detail` of the field error ends with the ID of
   * a tenant that holds the host. If tenants without a domain share the host,
   * the detail names one of them. For each other role, the detail has no
   * tenant ID.
   */
  domain?: string | null;
  /**
   * The issuer URL. It is required if `domain` is not set. A tenant without a
   * domain must have an issuer that ends with `/t/{slug}`. The host of the
   * issuer must be in the canonical form (lower case, IDNA ASCII form, no dot
   * at the end). It cannot be a host of a different tenant with a domain, and
   * for a tenant with a domain it cannot be a host of a different tenant (the
   * code `taken`). Tenants without a domain can share a host. The issuer can
   * be on a host that is not the domain, for example behind a proxy. The field
   * error `taken` names a holder of the host as for `domain`.
   */
  issuer?: string;
  /** The URL of the user-facing UI. The default is the issuer URL. */
  ui_url?: string;
  settings?: TenantSettings;
};

export type TenantUpdate = {
  name?: string;
  /** Only the role `owner` can change it. The rules of `TenantCreate` apply. */
  domain?: string | null;
  /** Only the role `owner` can change it. The rules of `TenantCreate` apply. */
  issuer?: string;
  ui_url?: string;
  settings?: TenantSettings;
};

export type TenantList = {
  /** The tenants. The role `support_agent` gets a `TenantSummary` for each tenant. */
  data: Array<Tenant | TenantSummary>;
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
  /**
   * The scopes that the client can get. A removal or an addition of a scope
   * also removes it from the active refresh tokens, the codes and the consents
   * of the client. Thus a refresh after the removal gives tokens
   * without the scope, also when the client gets the scope again. An access
   * token keeps its scopes until it expires. If the client has the grant
   * `refresh_token`, a removal of `offline_access` revokes the refresh tokens
   * of the client.
   */
  scopes?: Array<string>;
  /**
   * `none` is for public clients with PKCE. `client_secret_basic` sends the
   * client secret in the HTTP Basic authorization header. `client_secret_post`
   * sends `client_id` and `client_secret` in the form body. A client must use
   * the method of its registration.
   */
  token_endpoint_auth_method?: "none" | "client_secret_basic" | "client_secret_post" | "private_key_jwt";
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
   * scopes. A refresh can ask for fewer scopes. A removal or an addition of a
   * scope of the client removes that scope from each consent for the client.
   * A consent without scopes is revoked. An empty value or `null` in a merge
   * patch sets the default.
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
  /**
   * The scopes that the client can get. A removal or an addition of a scope
   * also removes it from the active refresh tokens, the codes and the consents
   * of the client. Thus a refresh after the removal gives tokens
   * without the scope, also when the client gets the scope again. An access
   * token keeps its scopes until it expires. If the client has the grant
   * `refresh_token`, a removal of `offline_access` revokes the refresh tokens
   * of the client.
   */
  scopes?: Array<string>;
  /**
   * `none` is for public clients with PKCE. `client_secret_basic` sends the
   * client secret in the HTTP Basic authorization header. `client_secret_post`
   * sends `client_id` and `client_secret` in the form body. A client must use
   * the method of its registration.
   */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "client_secret_post" | "private_key_jwt";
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
   * scopes. A refresh can ask for fewer scopes. A removal or an addition of a
   * scope of the client removes that scope from each consent for the client.
   * A consent without scopes is revoked. An empty value or `null` in a merge
   * patch sets the default.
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
  /**
   * The scopes that the client can get. A removal or an addition of a scope
   * also removes it from the active refresh tokens, the codes and the consents
   * of the client. Thus a refresh after the removal gives tokens
   * without the scope, also when the client gets the scope again. An access
   * token keeps its scopes until it expires. If the client has the grant
   * `refresh_token`, a removal of `offline_access` revokes the refresh tokens
   * of the client.
   */
  scopes?: Array<string>;
  /**
   * `none` is for public clients with PKCE. `client_secret_basic` sends the
   * client secret in the HTTP Basic authorization header. `client_secret_post`
   * sends `client_id` and `client_secret` in the form body. A client must use
   * the method of its registration.
   */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "client_secret_post" | "private_key_jwt";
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
   * scopes. A refresh can ask for fewer scopes. A removal or an addition of a
   * scope of the client removes that scope from each consent for the client.
   * A consent without scopes is revoked. An empty value or `null` in a merge
   * patch sets the default.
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
  /**
   * The scopes that the client can get. A removal or an addition of a scope
   * also removes it from the active refresh tokens, the codes and the consents
   * of the client. Thus a refresh after the removal gives tokens
   * without the scope, also when the client gets the scope again. An access
   * token keeps its scopes until it expires. If the client has the grant
   * `refresh_token`, a removal of `offline_access` revokes the refresh tokens
   * of the client.
   */
  scopes?: Array<string>;
  /**
   * `none` is for public clients with PKCE. `client_secret_basic` sends the
   * client secret in the HTTP Basic authorization header. `client_secret_post`
   * sends `client_id` and `client_secret` in the form body. A client must use
   * the method of its registration.
   */
  token_endpoint_auth_method: "none" | "client_secret_basic" | "client_secret_post" | "private_key_jwt";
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
   * scopes. A refresh can ask for fewer scopes. A removal or an addition of a
   * scope of the client removes that scope from each consent for the client.
   * A consent without scopes is revoked. An empty value or `null` in a merge
   * patch sets the default.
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

/**
 * One line of the NDJSON body of an identity import: one identity. The identity
 * schema validates the traits.
 */
export type IdentityImportLine = {
  traits: {
    [key: string]: unknown;
  };
  identifiers: Array<{
    type: "email" | "phone";
    /** An email address, or a phone number in the E.164 format. */
    value: string;
    verified: boolean;
  }>;
  /** Optional. The password of the identity. */
  credentials?: Array<{
    type: "password";
    /**
     * A password hash in the PHC string format or the bcrypt format: it
     * starts with `$argon2id$`, `$pbkdf2-sha256$`, `$scrypt$`, `$2a$`,
     * `$2b$` or `$2y$`.
     */
    hash: string;
  }>;
};

/**
 * The JSON body of an identity import from a source of the tenant, in place of
 * the NDJSON body.
 */
export type IdentityImportSource = {
  /**
   * `directory`: the accounts of the directory module of the tenant (the slot
   * `directory`).
   */
  source: "directory";
};

/** One line with an error. It contains no value from the file. */
export type IdentityImportError = {
  /** The line number in the file. The first line is 1. */
  line: number;
  code: string;
  /** The field of the line with the error. */
  field?: string;
};

/** An identity import job. */
export type IdentityImport = {
  id: string;
  state: "queued" | "running" | "completed" | "failed";
  /** The number of lines. */
  total: number;
  /** The number of lines that made an identity. */
  passed: number;
  /** The number of lines with an error. */
  failed: number;
  /** The number of lines whose identifiers all belong to one identity that exists. */
  skipped: number;
  /** The first 100 errors. */
  errors: Array<IdentityImportError>;
  /** `true` if the job has more than 100 errors. */
  errors_truncated: boolean;
  created_at: string;
  completed_at: string | null;
};

export type IdentityImportList = {
  data: Array<IdentityImport>;
  next_cursor: NextCursor;
};

export type Credential = {
  id: string;
  /**
   * `password`: a password hash. `connection`: the link to the account of the
   * person at an upstream provider. The secret of a credential never occurs in
   * a response.
   */
  type: "passkey" | "security_key" | "totp" | "recovery_codes" | "password" | "connection";
  /**
   * The type `connection` only. The ID of the connection. A read does not give
   * the subject of the provider.
   */
  connection_id?: string;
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
    /** `passkey`, `security_key`, `totp`, `recovery_codes`, `password` or `connection`. Other values can occur in a subsequent release. */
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
   * `"x-oathid": {"identifier": "email"}` is an email identifier. A string
   * property with `"x-oathid": {"identifier": "phone"}` is a phone identifier:
   * OathID keeps the phone number in the E.164 format. The keyword
   * `required` of the schema marks the necessary traits. The step `profile` of
   * the Flow API shows an input for each necessary trait that the identity does
   * not have.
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
   * `"x-oathid": {"identifier": "email"}` is an email identifier. A string
   * property with `"x-oathid": {"identifier": "phone"}` is a phone identifier:
   * OathID keeps the phone number in the E.164 format. The keyword
   * `required` of the schema marks the necessary traits. The step `profile` of
   * the Flow API shows an input for each necessary trait that the identity does
   * not have.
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
   * The sign-in methods of the flow, in the sequence of the UI: `passkey`,
   * `email_code`, `password`, `sms_code` and `magic_link`. A tenant enables a
   * method when it adds the method, thus `password`, `sms_code` and
   * `magic_link` are off by default. While the tenant setting `sms_countries` is
   * empty, the method `sms_code` gets `400` with the problem
   * `validation_failed`. For the method `sms_code`, the identity schema of
   * the flow definition must also have a phone identifier trait. Else the
   * response is `400` with the problem `validation_failed` and the pointer
   * `/methods`. The method `magic_link` sends an email with a sign-in
   * link and a code. For the `settings` flow: the credentials that a person can
   * manage, `passkey`, `security_key`, `totp` and `recovery_code`. For the
   * `recovery` flow: the recovery methods, `email_code` and `recovery_code`.
   */
  methods: Array<"passkey" | "email_code" | "security_key" | "totp" | "recovery_code" | "password" | "sms_code" | "magic_link">;
  /**
   * `sign_in` and `registration` only. When the step `profile` occurs. The
   * keyword `required` of the identity schema marks the necessary traits.
   *
   * - `missing_traits`: after each sign-in and each registration, if the
   *   identity does not have a necessary trait of the schema of the flow
   *   definition.
   * - `registration`: after a registration only.
   *
   * An upstream registration that does not give a necessary trait always gets
   * the step. The step shows a trait of the type `string`, `number`, `integer`
   * or `boolean`. It converts the text value of a `number` or `integer` trait
   * to a number before the schema check. The schema of a `sign_in` or
   * `registration` flow definition must not have a necessary trait of the type
   * `object` or `array`. Else the response is `400` with the problem
   * `validation_failed` and the pointer `/schema_id`.
   */
  profile_step?: "missing_traits" | "registration";
  /** `sign_in` only. If `true`, an unknown identifier starts a registration. */
  registration_enabled?: boolean;
  /** After a registration, `offer` adds the step `passkey_enroll`. */
  passkey_enrollment?: "offer" | "skip";
  schema_id?: string;
};

export type FlowDefinition = {
  enabled: boolean;
  /**
   * The sign-in methods of the flow, in the sequence of the UI: `passkey`,
   * `email_code`, `password`, `sms_code` and `magic_link`. A tenant enables a
   * method when it adds the method, thus `password`, `sms_code` and
   * `magic_link` are off by default. While the tenant setting `sms_countries` is
   * empty, the method `sms_code` gets `400` with the problem
   * `validation_failed`. For the method `sms_code`, the identity schema of
   * the flow definition must also have a phone identifier trait. Else the
   * response is `400` with the problem `validation_failed` and the pointer
   * `/methods`. The method `magic_link` sends an email with a sign-in
   * link and a code. For the `settings` flow: the credentials that a person can
   * manage, `passkey`, `security_key`, `totp` and `recovery_code`. For the
   * `recovery` flow: the recovery methods, `email_code` and `recovery_code`.
   */
  methods: Array<"passkey" | "email_code" | "security_key" | "totp" | "recovery_code" | "password" | "sms_code" | "magic_link">;
  /**
   * `sign_in` and `registration` only. When the step `profile` occurs. The
   * keyword `required` of the identity schema marks the necessary traits.
   *
   * - `missing_traits`: after each sign-in and each registration, if the
   *   identity does not have a necessary trait of the schema of the flow
   *   definition.
   * - `registration`: after a registration only.
   *
   * An upstream registration that does not give a necessary trait always gets
   * the step. The step shows a trait of the type `string`, `number`, `integer`
   * or `boolean`. It converts the text value of a `number` or `integer` trait
   * to a number before the schema check. The schema of a `sign_in` or
   * `registration` flow definition must not have a necessary trait of the type
   * `object` or `array`. Else the response is `400` with the problem
   * `validation_failed` and the pointer `/schema_id`.
   */
  profile_step?: "missing_traits" | "registration";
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

/**
 * The members of a connection that an update can change.
 *
 * Server-side calls: OathID calls the URLs of the connection, for example the
 * discovery of `issuer`, `idp_metadata_url`, the token endpoint and the userinfo
 * endpoint. Tenant staff give these URLs. OathID uses `https` only. The outbound
 * rule applies to each call: OathID refuses a loopback, link-local, private or
 * other special address (IPv4 and IPv6).
 *
 * The dialer of each TCP connection examines the address, not only the result of
 * the DNS lookup. Thus OathID also refuses an address from DNS rebinding and a
 * redirect to a blocked address. The operator configuration
 * `OATHID_OUTBOUND_ALLOWED_NETWORKS` (a list of CIDR prefixes) lets OathID use a
 * private network, for example an internal provider at an air-gapped site. Some
 * addresses stay blocked, for example the metadata addresses of the clouds and
 * the link-local addresses. Read
 * [Permit outbound connections to private networks](https://github.com/oathid/oathid/blob/main/docs/how-to/outbound-networks.md).
 */
export type ConnectionFields = {
  /** The name of the connection for the button "Continue with {name}". */
  name?: string;
  /**
   * Each enabled connection with `button` = `true` occurs in the `sign_in` and
   * `registration` flows of the tenant. No member of a flow definition selects
   * connections. A disabled connection gives no `redirect` node, and its
   * callback gives `error.connection_failed`.
   */
  enabled?: boolean;
  /**
   * If `true`, the step `identifier` of the Flow API has a `redirect` node for
   * the connection. If `false`, only the email domains of `domains` go to the
   * connection. A connection without a button and without a domain gets `400`
   * with the problem `validation_failed` and the pointer `/button`.
   */
  button?: boolean;
  /**
   * Email domains. The Admin API stores each domain in lowercase, in the IDNA
   * ASCII form. In the step `identifier` of the Flow API, an email address with
   * one of these domains goes to this connection, for each method. OathID
   * matches the domain exactly, without subdomains. A disabled connection
   * routes no domain. A domain belongs to one connection of the tenant only: a
   * domain of a different connection gets `409` with the problem `conflict`.
   * Only the Admin API can add a domain.
   * A connection has a maximum of 100 domains. A connection of the type `saml`
   * is for browser flows only (record 0032, item 81): in a native flow, an
   * address of its domain gets `error.connection_unavailable`.
   */
  domains?: Array<string>;
  /**
   * If `true`, an email address that the provider marks as verified becomes a
   * verified identifier. Else the address becomes an unverified identifier.
   * The default is `true` for the presets `google` and `apple`, and `false` for
   * each other connection. Some providers give an email claim that the account
   * holder can change, for example multi-tenant applications of Microsoft
   * Entra ID.
   *
   * An unverified identifier that a connection added gives no sign-in with a
   * code, a link or a password. It does not stop a registration of the same
   * address. When a person proves the address with a code, OathID removes the
   * unverified identifier from the other identity, and writes an audit event.
   * Thus two identities can have the same unverified address. A sign-in finds
   * an identity only through a verified identifier, or through an unverified
   * identifier that no connection added.
   */
  trust_email_verified?: boolean;
  /** OIDC and OAuth 2. The client ID at the provider. */
  client_id?: string;
  /**
   * OIDC and OAuth 2. The client secret at the provider. OathID never returns
   * it: a read gives `client_secret_set`. A merge patch without
   * `client_secret` keeps the stored secret.
   */
  client_secret?: string;
  /** OIDC. The issuer of the provider for the discovery. */
  issuer?: string;
  /** OAuth 2, and OIDC without discovery. */
  authorization_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  token_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  userinfo_endpoint?: string;
  /** The scopes of the authorization request. */
  scopes?: Array<string>;
  /**
   * An object from a trait to a claim or a SAML attribute. The identity schema
   * validates the traits.
   */
  mapping?: Record<string, string>;
  saml?: ConnectionSaml;
  apple?: ConnectionApple;
};

/** SAML 2.0 only. Give `idp_metadata_url` or `idp_metadata_xml`. */
export type ConnectionSaml = {
  /** The URL of the metadata of the identity provider. */
  idp_metadata_url?: string;
  /** The metadata document of the identity provider. */
  idp_metadata_xml?: string;
  /**
   * The entity ID of the identity provider. The entity ID of OathID as the
   * service provider is `saml_metadata_url`.
   */
  entity_id?: string;
};

/** The preset `apple` only. The values for the client secret JWT. */
export type ConnectionApple = {
  team_id?: string;
  key_id?: string;
  /**
   * The private key in PEM format. OathID never returns it: a read gives
   * `private_key_set`. A merge patch without `private_key` keeps the stored key.
   */
  private_key?: string;
  /** `true` if the connection has a private key. */
  private_key_set?: boolean;
};

export type ConnectionCreate = {
  /** The name of the connection for the button "Continue with {name}". */
  name: string;
  /**
   * Each enabled connection with `button` = `true` occurs in the `sign_in` and
   * `registration` flows of the tenant. No member of a flow definition selects
   * connections. A disabled connection gives no `redirect` node, and its
   * callback gives `error.connection_failed`.
   */
  enabled: boolean;
  /**
   * If `true`, the step `identifier` of the Flow API has a `redirect` node for
   * the connection. If `false`, only the email domains of `domains` go to the
   * connection. A connection without a button and without a domain gets `400`
   * with the problem `validation_failed` and the pointer `/button`.
   */
  button?: boolean;
  /**
   * Email domains. The Admin API stores each domain in lowercase, in the IDNA
   * ASCII form. In the step `identifier` of the Flow API, an email address with
   * one of these domains goes to this connection, for each method. OathID
   * matches the domain exactly, without subdomains. A disabled connection
   * routes no domain. A domain belongs to one connection of the tenant only: a
   * domain of a different connection gets `409` with the problem `conflict`.
   * Only the Admin API can add a domain.
   * A connection has a maximum of 100 domains. A connection of the type `saml`
   * is for browser flows only (record 0032, item 81): in a native flow, an
   * address of its domain gets `error.connection_unavailable`.
   */
  domains?: Array<string>;
  /**
   * If `true`, an email address that the provider marks as verified becomes a
   * verified identifier. Else the address becomes an unverified identifier.
   * The default is `true` for the presets `google` and `apple`, and `false` for
   * each other connection. Some providers give an email claim that the account
   * holder can change, for example multi-tenant applications of Microsoft
   * Entra ID.
   *
   * An unverified identifier that a connection added gives no sign-in with a
   * code, a link or a password. It does not stop a registration of the same
   * address. When a person proves the address with a code, OathID removes the
   * unverified identifier from the other identity, and writes an audit event.
   * Thus two identities can have the same unverified address. A sign-in finds
   * an identity only through a verified identifier, or through an unverified
   * identifier that no connection added.
   */
  trust_email_verified?: boolean;
  /** OIDC and OAuth 2. The client ID at the provider. */
  client_id?: string;
  /**
   * OIDC and OAuth 2. The client secret at the provider. OathID never returns
   * it: a read gives `client_secret_set`. A merge patch without
   * `client_secret` keeps the stored secret.
   */
  client_secret?: string;
  /** OIDC. The issuer of the provider for the discovery. */
  issuer?: string;
  /** OAuth 2, and OIDC without discovery. */
  authorization_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  token_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  userinfo_endpoint?: string;
  /** The scopes of the authorization request. */
  scopes?: Array<string>;
  /**
   * An object from a trait to a claim or a SAML attribute. The identity schema
   * validates the traits.
   */
  mapping?: Record<string, string>;
  saml?: ConnectionSaml;
  apple?: ConnectionApple;
  type: ConnectionType;
  preset?: ConnectionPreset;
};

export type ConnectionUpdate = ConnectionFields;

export type Connection = {
  /** The name of the connection for the button "Continue with {name}". */
  name: string;
  /**
   * Each enabled connection with `button` = `true` occurs in the `sign_in` and
   * `registration` flows of the tenant. No member of a flow definition selects
   * connections. A disabled connection gives no `redirect` node, and its
   * callback gives `error.connection_failed`.
   */
  enabled: boolean;
  /**
   * If `true`, the step `identifier` of the Flow API has a `redirect` node for
   * the connection. If `false`, only the email domains of `domains` go to the
   * connection. A connection without a button and without a domain gets `400`
   * with the problem `validation_failed` and the pointer `/button`.
   */
  button: boolean;
  /**
   * Email domains. The Admin API stores each domain in lowercase, in the IDNA
   * ASCII form. In the step `identifier` of the Flow API, an email address with
   * one of these domains goes to this connection, for each method. OathID
   * matches the domain exactly, without subdomains. A disabled connection
   * routes no domain. A domain belongs to one connection of the tenant only: a
   * domain of a different connection gets `409` with the problem `conflict`.
   * Only the Admin API can add a domain.
   * A connection has a maximum of 100 domains. A connection of the type `saml`
   * is for browser flows only (record 0032, item 81): in a native flow, an
   * address of its domain gets `error.connection_unavailable`.
   */
  domains: Array<string>;
  /**
   * If `true`, an email address that the provider marks as verified becomes a
   * verified identifier. Else the address becomes an unverified identifier.
   * The default is `true` for the presets `google` and `apple`, and `false` for
   * each other connection. Some providers give an email claim that the account
   * holder can change, for example multi-tenant applications of Microsoft
   * Entra ID.
   *
   * An unverified identifier that a connection added gives no sign-in with a
   * code, a link or a password. It does not stop a registration of the same
   * address. When a person proves the address with a code, OathID removes the
   * unverified identifier from the other identity, and writes an audit event.
   * Thus two identities can have the same unverified address. A sign-in finds
   * an identity only through a verified identifier, or through an unverified
   * identifier that no connection added.
   */
  trust_email_verified: boolean;
  /** OIDC and OAuth 2. The client ID at the provider. */
  client_id?: string;
  /**
   * OIDC and OAuth 2. The client secret at the provider. OathID never returns
   * it: a read gives `client_secret_set`. A merge patch without
   * `client_secret` keeps the stored secret.
   */
  client_secret?: string;
  /** OIDC. The issuer of the provider for the discovery. */
  issuer?: string;
  /** OAuth 2, and OIDC without discovery. */
  authorization_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  token_endpoint?: string;
  /** OAuth 2, and OIDC without discovery. */
  userinfo_endpoint?: string;
  /** The scopes of the authorization request. */
  scopes?: Array<string>;
  /**
   * An object from a trait to a claim or a SAML attribute. The identity schema
   * validates the traits.
   */
  mapping?: Record<string, string>;
  saml?: ConnectionSaml;
  apple?: ConnectionApple;
  id: string;
  type: ConnectionType;
  preset: ConnectionPreset;
  /** `true` if the connection has a client secret. */
  client_secret_set: boolean;
  /**
   * The redirect URI of the connection at the provider:
   * `{issuer}/v1/connections/{connection_id}/callback`.
   */
  callback_url: string;
  /**
   * The type `saml` only. The URL of the service provider metadata of OathID
   * for the connection: `{issuer}/v1/connections/{connection_id}/saml/metadata`.
   * It is also the entity ID of OathID as the service provider.
   */
  saml_metadata_url?: string;
  created_at: string;
  updated_at: string;
};

export type ConnectionType = "oidc" | "oauth2" | "saml";

/** A preset gives the values of a known provider. `null` for a generic connection. */
export type ConnectionPreset = "google" | "apple" | "microsoft" | "facebook" | "github" | null;

export type ConnectionList = {
  data: Array<Connection>;
  next_cursor: NextCursor;
};

/** A module of the binary. The item has no configuration value and no secret. */
export type Module = {
  /** The module ID. */
  id: string;
  /**
   * The slot of the interface catalog that selects the module, for example
   * `sms.provider`. `null` for a module without a slot, for example a social
   * connector.
   */
  slot: string | null;
  /** The display name of the module. */
  name: string;
  /** The interface ID of the module (the package, the Go interface and the version). */
  interface: string;
  /**
   * `true` for the built-in module of a slot: a tenant without a value for the
   * slot in `settings.modules` uses it.
   */
  built_in: boolean;
  /**
   * `false` if the deployment refuses the module, for example `sms.console`
   * outside the `dev` role. The admin app then does not offer the module.
   */
  permitted: boolean;
  /**
   * The JSON Schema (draft 2020-12) of the configuration of the module, or
   * `null` if the module has no configuration. A member that names a tenant
   * secret has `"x-oathid-secret": true`. Its value is the name of a secret of
   * `/tenants/{tenant_id}/secrets`, never a secret value.
   *
   * A member that gives an endpoint of the module has `"x-oathid-host": true`.
   * It is a member of the root `properties` with the type `string`. Its value
   * is an absolute URL with a host, or a host with an optional port. The host
   * of the value is the only host that the module can call for that tenant,
   * in addition to the declared hosts of the module. Outside the `dev` role, a
   * URL with the scheme `http` gets `400 validation_failed`.
   */
  config_schema: {
    [key: string]: unknown;
  } | null;
};

export type ModuleList = {
  data: Array<Module>;
  next_cursor: NextCursor;
};

export type TenantSecretWrite = {
  /**
   * The secret value, a maximum of 8 KiB (8192 bytes of the UTF-8 value).
   * `maxLength` counts characters, thus it is the exact limit only for ASCII
   * text: a longer value in bytes gets `400 validation_failed` with the code
   * `too_long`. OathID encrypts the value with the master key and never returns
   * it.
   */
  value: string;
};

/** A secret of the tenant, without its value. */
export type TenantSecret = {
  name: string;
  created_at: string;
  /** The time of the last change of the value. */
  updated_at: string;
};

export type TenantSecretList = {
  data: Array<TenantSecret>;
  next_cursor: NextCursor;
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
  /**
   * The URL of the webhook. The outbound rule applies to each delivery: OathID
   * refuses a loopback, link-local, private or other special address, also
   * after the DNS lookup. The operator configuration
   * `OATHID_OUTBOUND_ALLOWED_NETWORKS` lets OathID call a private network.
   * Some addresses stay blocked, for example the metadata addresses of the
   * clouds and the link-local addresses. OathID does not follow a redirect.
   * Read
   * [Permit outbound connections to private networks](https://github.com/oathid/oathid/blob/main/docs/how-to/outbound-networks.md).
   */
  url: string;
  event_types: Array<EventType>;
  enabled?: boolean;
  description?: string;
};

export type WebhookUpdate = {
  /** The URL of the webhook. The outbound rule of the `url` of `WebhookCreate` applies. */
  url?: string;
  event_types?: Array<EventType>;
  enabled?: boolean;
  description?: string;
};

export type Webhook = {
  /**
   * The URL of the webhook. The outbound rule applies to each delivery: OathID
   * refuses a loopback, link-local, private or other special address, also
   * after the DNS lookup. The operator configuration
   * `OATHID_OUTBOUND_ALLOWED_NETWORKS` lets OathID call a private network.
   * Some addresses stay blocked, for example the metadata addresses of the
   * clouds and the link-local addresses. OathID does not follow a redirect.
   * Read
   * [Permit outbound connections to private networks](https://github.com/oathid/oathid/blob/main/docs/how-to/outbound-networks.md).
   */
  url: string;
  event_types: Array<EventType>;
  enabled: boolean;
  description?: string;
  id: string;
  created_at: string;
  updated_at: string;
};

export type WebhookWithSecret = {
  /**
   * The URL of the webhook. The outbound rule applies to each delivery: OathID
   * refuses a loopback, link-local, private or other special address, also
   * after the DNS lookup. The operator configuration
   * `OATHID_OUTBOUND_ALLOWED_NETWORKS` lets OathID call a private network.
   * Some addresses stay blocked, for example the metadata addresses of the
   * clouds and the link-local addresses. OathID does not follow a redirect.
   * Read
   * [Permit outbound connections to private networks](https://github.com/oathid/oathid/blob/main/docs/how-to/outbound-networks.md).
   */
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
  /**
   * The assigned tenants of the key. `["*"]` gives access to all tenants, also
   * to a tenant that is newer than the key. An `owner` key has an empty list
   * and access to all tenants because of its role. For a different role, an
   * empty list gives no tenant.
   */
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
  /**
   * The assigned tenants of the key. `["*"]` gives access to all tenants, also
   * to a tenant that is newer than the key. An `owner` key has an empty list
   * and access to all tenants because of its role. For a different role, an
   * empty list gives no tenant.
   */
  tenant_ids: Array<string>;
};

export type ApiKeyCreate = {
  name: string;
  role: Role;
  /**
   * The tenants of the key:
   *
   * - For the roles `tenant_admin`, `support_agent` and `auditor`, give at
   *   least one tenant ID, or `["*"]` for access to all tenants. `"*"` must be
   *   the only item. An empty or missing list gives `400 validation_failed`
   *   with the code `required`. `"*"` with a tenant ID gives the code
   *   `not_permitted`.
   * - For the role `owner`, do not give a tenant. An owner key has access to
   *   all tenants because of its role. A list with an item gives the code
   *   `not_permitted`.
   */
  tenant_ids?: Array<string>;
};

export type ApiKeyWithSecret = {
  id: string;
  name: string;
  role: Role;
  /**
   * The assigned tenants of the key. `["*"]` gives access to all tenants, also
   * to a tenant that is newer than the key. An `owner` key has an empty list
   * and access to all tenants because of its role. For a different role, an
   * empty list gives no tenant.
   */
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
