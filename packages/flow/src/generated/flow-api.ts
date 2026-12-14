/*
 * Generated from openapi/flow.yaml (OathID Flow API 0.1.0, server commit 3bb3894bb23814e22c3b6b56bc122977b69e9e09)
 * by scripts/generate-api-types.ts. Do not change this file by hand.
 */

/** Problem Details (RFC 9457) with the members `code` and `trace_id`. */
export type Problem = {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  /** A stable code. Each code has a doc page at its `type` URL. */
  code: string;
  trace_id?: string;
  errors?: Array<FieldError>;
  /**
   * Only in the problem `reauthentication_required`: the maximum age of the last
   * authentication of the session, in seconds (the tenant value
   * `reauthentication_max_age_seconds`). Start a `step_up` flow with this
   * `max_age`.
   */
  max_age?: number;
};

export type FieldError = {
  /** A JSON Pointer (RFC 6901) to the field. */
  pointer: string;
  code: string;
  detail?: string;
};

/**
 * - `sign_in`: sign in, with registration through the same identifier step.
 * - `registration`: registration only.
 * - `verification`: do a check of an email address.
 * - `recovery`: get access back to an account with an email code to a verified
 *   address or with a recovery code. After the recovery, the flow offers a new
 *   passkey.
 * - `settings`: change the profile, the email address, the credentials, the
 *   recovery codes and the consents. It starts only with the current session.
 * - `step_up`: add an authentication method to the current session, for example
 *   for a higher `acr` value (RFC 9470). It starts only with the current session.
 * - `logout`: the confirmation of a sign-out. Only the end session endpoint
 *   starts it, if the request has no `id_token_hint`. Browser mode only.
 */
export type FlowType = "sign_in" | "registration" | "verification" | "recovery" | "settings" | "step_up" | "logout";

export type FlowMode = "browser" | "native";

export type StartFlowRequest = {
  type: FlowType;
  mode?: FlowMode;
  client_id: string;
  /** Browser mode. The URL for the `redirect_to` of the result. Its origin must be an allowed origin or a redirect URI of the client. */
  return_to?: string;
  /**
   * Optional. The preferred locale of the person (BCP 47), for example `fr-CA`.
   * The server selects the locale of the flow in this sequence: the OIDC
   * parameter `ui_locales` (flows from the authorize endpoint), this field, the
   * `Accept-Language` header, the default locale of the tenant.
   */
  locale?: string;
  /** Native mode only, and then it is required. The PKCE challenge. */
  code_challenge?: string;
  code_challenge_method?: "S256";
  /** Native mode. The scopes of the authorization code, separated by spaces. */
  scope?: string;
  /** Native mode. The `state` value of the `authorization_code` result. */
  state?: string;
  /** Native mode. The `nonce` claim of the ID token. */
  nonce?: string;
  /** Native mode. If the app sends it, the token request must send the same value. */
  redirect_uri?: string;
  /**
   * Optional, for the `sign_in` and `step_up` flows. The requested `acr` values,
   * separated by spaces, in the sequence of preference, as the OIDC parameter
   * `acr_values`. Examples: `urn:oathid:aal1`, `urn:oathid:aal2`. The flow adds
   * the steps that give the first value that the person can get. If the
   * person cannot get a value, the step (`second_factor` in a `sign_in`
   * flow, `step_up` in a `step_up` flow) has only the text node with the
   * message `error.acr_unavailable` and the button `action` = `cancel`.
   */
  acr_values?: string;
  /**
   * Optional, for the `step_up` flow. The maximum age of the last
   * authentication of the session, in seconds, as the OIDC parameter
   * `max_age`. OathID validates the value. In a `step_up` flow, the person
   * always authenticates again. Only the authorize endpoint uses `max_age`:
   * it starts a `step_up` flow if the session is older.
   */
  max_age?: number;
};

export type Flow = {
  id: string;
  type: FlowType;
  mode: FlowMode;
  state: "active" | "completed" | "failed" | "expired";
  client_id?: string;
  return_to?: string | null;
  /**
   * The locale of the flow (BCP 47). The UI uses it for `lang`, `dir` and the
   * translation files. The emails of the flow use it, with English as the
   * fallback.
   */
  locale: string;
  issued_at?: string;
  expires_at: string;
  /** Browser mode only. Send it in the `X-OathID-CSRF` header of each submit. */
  csrf_token?: string;
  /** Native mode only, and only in the response of `startFlow`. */
  flow_token?: string;
  step: Step | null;
  result: Result | null;
};

/**
 * The current step. The value keys of a submit are the node names. A step has
 * one primary button: the first button of the step or of a group.
 *
 * Steps of the `sign_in`, `registration` and `verification` flows:
 *
 * - `identifier`: values `identifier` and `method` (`email_code`), or `passkey`.
 * - `code`: values `code` (with `action` = `submit` or without `action`), or
 *   `action` with the value `resend`.
 * - `passkey_enroll`: values `passkey`, or `action` with the value `skip`.
 * - `second_factor`: after a first factor, if the identity has a second
 *   factor (an authenticator app or a security key), or if the flow must get a
 *   higher `acr` value. Values `passkey` (a passkey or a security key), or
 *   `method` = `totp` with `totp_code`, or `method` = `recovery_code`, or
 *   `method` = `email_code`. Each method is a group of nodes. If no method can
 *   give the requested `acr`, the step has only a text node with the message
 *   `error.acr_unavailable` and the button `action` = `cancel`.
 * - `recovery_code`: values `recovery_code` (with `action` = `submit`), or
 *   `action` = `back`.
 * - `consent`: an authorization request of a client without the first-party
 *   flag, if the person did not give consent for each requested scope. One text
 *   node for each scope. Values `action` = `accept` or `action` = `deny`. After
 *   `deny`, the client gets the OAuth error `access_denied`.
 *
 * Steps of the `recovery` flow: `identifier` (values `identifier` and `method` =
 * `email_code` or `recovery_code`), `code`, `recovery_code`, `second_factor`
 * and `passkey_enroll`.
 *
 * Steps of the `settings` flow:
 *
 * - `settings`: the overview. Groups `profile`, `email`, `passkey`,
 *   `security_key`, `totp`, `recovery_codes`, `consent` and `delete`. Values:
 *   `action` = `save_profile` with the `traits.*` inputs, `action` =
 *   `change_email` with `email`, `passkey` or `security_key` (a new
 *   credential), `action` = `add_totp`, `remove_credential` = the credential
 *   ID, `action` = `new_recovery_codes`, `revoke_consent` = the client ID,
 *   `action` = `delete_account`, or `action` = `done`. After each change, the
 *   flow stays at this step with a message of the type `success`.
 * - `step_up`: before a change of a credential or an identifier, and before
 *   the deletion of the account, if the last authentication of the session is
 *   older than the maximum age of the tenant. The nodes of the `step_up` flow.
 *   After the authentication, OathID applies the change.
 * - `totp_enroll`: an `image` node with the QR code, the key as text, and the
 *   input `totp_code`. Values `totp_code` (with `action` = `submit`), or
 *   `action` = `cancel`.
 * - `recovery_codes`: a text node with the new codes in `values`. OathID shows
 *   the codes only one time. Value `action` = `done`.
 * - `delete_account`: a text node, the required checkbox input `confirm`, and
 *   the buttons `action` = `delete` and `action` = `cancel`. After `delete`
 *   with `confirm` = `true`, the result is `signed_out`.
 * - `code`: the code to the new email address. Values as in the `code` step of
 *   the sign-in, and also `action` = `cancel`.
 *
 * Steps of the `step_up` flow: `step_up` (values as in `second_factor`, and
 * `action` = `cancel`), `code` and `recovery_code`.
 *
 * Steps of the `logout` flow: `logout`, with a text node and the buttons
 * `action` = `logout` and `action` = `cancel`. After `logout`, the result is
 * `signed_out`. After `cancel`, the result is `redirect` with `redirect_to` =
 * `null`, and the session stays.
 */
export type Step = {
  name: string;
  nodes: Array<Node>;
  messages: Array<Message>;
};

/**
 * A UI node. A UI shows the node types that it knows. A new node type occurs
 * only when the tenant enables the feature that uses it.
 */
export type Node = InputNode | ButtonNode | PasskeyNode | TextNode | ImageNode;

/**
 * Optional. The group of the node. A UI can show each group as one section, for
 * example in the `settings` step. A node without a group belongs to the default
 * group. Values: `profile`, `email`, `passkey`, `security_key`, `totp`,
 * `recovery_code`, `recovery_codes`, `consent`, `delete`. Other values can
 * occur in a subsequent release.
 */
export type NodeGroup = string;

export type InputNode = {
  type: "input";
  name: string;
  group?: NodeGroup;
  input_type: "text" | "email" | "tel" | "password" | "code" | "checkbox" | "hidden";
  required: boolean;
  /** A value to show in the field, for example the identifier. */
  value?: string;
  label: Label;
  /** HTML attributes for the field, for example `autocomplete`, `maxlength` or `pattern`. */
  attributes?: Record<string, string>;
  messages: Array<Message>;
};

export type ButtonNode = {
  type: "button";
  name: string;
  group?: NodeGroup;
  value: string;
  label: Label;
  messages?: Array<Message>;
};

export type PasskeyNode = {
  type: "passkey";
  name: string;
  group?: NodeGroup;
  /** `get` for `navigator.credentials.get()`, `create` for `navigator.credentials.create()`. */
  ceremony: "get" | "create";
  mediation: "conditional" | "optional" | "required";
  /**
   * The JSON form of `PublicKeyCredentialRequestOptions` (`get`) or
   * `PublicKeyCredentialCreationOptions` (`create`), as in WebAuthn Level 3.
   * Use `PublicKeyCredential.parseRequestOptionsFromJSON()` or
   * `parseCreationOptionsFromJSON()`.
   */
  options: {
    [key: string]: unknown;
  };
  label?: Label;
  messages: Array<Message>;
};

export type TextNode = {
  type: "text";
  name: string;
  group?: NodeGroup;
  text: Message;
  /**
   * Optional. Values that the person must keep, for example the recovery codes.
   * A UI shows them as a list that the browser does not translate, with a
   * copy button.
   */
  values?: Array<string>;
  messages?: Array<Message>;
};

/**
 * An image, for example the QR code of the key of an authenticator app. The
 * `label` is the text alternative (the `alt` text).
 */
export type ImageNode = {
  type: "image";
  name: string;
  group?: NodeGroup;
  /** A `data:` URL. OathID sends `image/png`. */
  src: string;
  width?: number;
  height?: number;
  label: Label;
  /**
   * Optional. The content of the image as text, for a person who cannot scan
   * it. For the QR code of an authenticator app: the key in base32.
   */
  value?: string;
  value_label?: Label;
  messages: Array<Message>;
};

export type Label = {
  key: string;
  /** The default text in English, with the values of `context` in it. */
  text: string;
  /**
   * Optional. Values for the `{name}` placeholders of the translated text, for
   * example `{"client_name":"Shop"}`.
   */
  context?: {
    [key: string]: unknown;
  };
};

export type Message = {
  key: string;
  /** The default text in English. */
  text: string;
  type: "info" | "error" | "success";
  /** Values for the placeholders of the text, for example `{"address":"a...@example.com"}`. */
  context?: {
    [key: string]: unknown;
  };
};

export type SubmitRequest = {
  /** The name of the current step. */
  step: string;
  /**
   * The values of the step, by node name. A value of a `passkey` node (for
   * example `passkey` or `security_key`) is the JSON form of the
   * `PublicKeyCredential` (`PublicKeyCredential.toJSON()`). A button sends
   * its `name` with its `value`.
   */
  values: {
    [key: string]: unknown;
  };
};

export type Result = RedirectResult | SessionResult | AuthorizationCodeResult | SignedOutResult;

/**
 * Send the browser to `redirect_to`, for example the authorize endpoint. The
 * `verification` and `settings` flows give this result in the two modes, with
 * the `return_to` value or `null`.
 */
export type RedirectResult = {
  type: "redirect";
  redirect_to: string | null;
};

/**
 * Browser mode. The response set the session cookie. `redirect_to` is the
 * `return_to` value. The `recovery` and `step_up` flows also give this result,
 * if they did not start at the authorize endpoint.
 */
export type SessionResult = {
  type: "session";
  session_id: string;
  redirect_to: string | null;
};

/**
 * The session ended, and the response removed the session cookie. The `logout`
 * flow gives this result after the confirmation, with the registered
 * `post_logout_redirect_uri` of the client or `null`. The `settings` flow gives
 * it after the deletion of the account, with the `return_to` value or `null`.
 */
export type SignedOutResult = {
  type: "signed_out";
  redirect_to: string | null;
};

/** Native mode. Get tokens at `/oauth2/token` with the grant `authorization_code` and the PKCE verifier. */
export type AuthorizationCodeResult = {
  type: "authorization_code";
  code: string;
  state?: string | null;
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

export type Session = {
  id: string;
  identity: SessionIdentity;
  authenticated_at: string;
  expires_at: string;
  amr: Array<string>;
  acr: string;
  /**
   * Browser mode only (the session comes from the session cookie). Send it in
   * the header `X-OathID-CSRF` with `DELETE /v1/session` and
   * `DELETE /v1/sessions/{session_id}`. It does not change during the session.
   */
  csrf_token?: string;
};

export type SessionIdentity = {
  id: string;
  traits: {
    [key: string]: unknown;
  };
  identifiers: Array<{
    type: "email" | "phone";
    value: string;
    verified: boolean;
  }>;
};

export type SessionSummary = {
  id: string;
  /** True for the session of this request. */
  current: boolean;
  authenticated_at: string;
  created_at: string;
  expires_at: string;
  amr: Array<string>;
  acr: string;
  device: {
    /** The User-Agent header of the request that made the session. */
    user_agent: string | null;
    /** The client IP address of the request that made the session. */
    ip_address: string | null;
  };
};

export type SessionList = {
  data: Array<SessionSummary>;
  /** If `null`, the list has no more items. */
  next_cursor: string | null;
};

/** A known device of the identity. The list never shows the device cookie. */
export type DeviceSummary = {
  id: string;
  /** True for the device of the device cookie of this request. */
  current: boolean;
  created_at: string;
  /** The last sign-in or email code with this device. */
  last_used_at: string;
  /** The User-Agent header of the last sign-in with this device. */
  user_agent: string | null;
};

/** One page of known devices. */
export type DeviceList = {
  data: Array<DeviceSummary>;
  /** If `null`, the list has no more items. */
  next_cursor: string | null;
};

export type ThemeDocument = {
  /** The theme ID, or `default` for the built-in theme. */
  id: string;
  name?: string;
  /** Design tokens. The UI applies each token as the CSS custom property `--oathid-{name}`. */
  tokens: Record<string, string>;
  /**
   * The tokens for the dark color scheme, with the same names as `tokens`. The
   * member is absent if the theme has no dark set. In the dark scheme, a
   * token that is not in this set has the built-in dark value of the UI.
   */
  tokens_dark?: Record<string, string>;
  logo_url?: string | null;
  legal_links?: Array<{
    key: string;
    text?: string;
    url: string;
  }>;
  languages?: Array<string>;
  /** Text overrides, by language and then by label or message key. */
  texts?: Record<string, Record<string, string>>;
};

export type Health = {
  status: "ok" | "unavailable";
  checks?: Record<string, string>;
  /**
   * Optional. Problems of the configuration that do not change the status.
   * `x_forwarded_for_ignored`: the process got X-Forwarded-For from a loopback,
   * private or link-local peer that is not in `OATHID_TRUSTED_PROXIES`, and
   * ignored it. The metric `oathid_forwarded_header_ignored_total` counts these
   * requests.
   */
  warnings?: Array<string>;
};
