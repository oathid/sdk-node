/**
 * Types of the OathID Flow API, version 1.
 *
 * These types follow the API design page. Clients must ignore unknown fields,
 * thus each object type permits more members.
 */

/**
 * The flow types. Release 0.1 has `sign_in`, `registration` and `verification`. Preview 2 adds
 * `recovery`, `settings`, `step_up` and `logout`.
 */
export type FlowType =
  | 'sign_in'
  | 'registration'
  | 'verification'
  | 'recovery'
  | 'settings'
  | 'step_up'
  | 'logout'
  | (string & {});

/** Browser mode uses a cookie and a CSRF token. Native mode uses a flow token and PKCE. */
export type FlowMode = 'browser' | 'native';

export type FlowState = 'active' | 'completed' | 'failed' | 'expired' | (string & {});

/** A text for the person. The UI uses `key` to find a translation, and `text` is the English default. */
export interface Label {
  key: string;
  text: string;
  /** Values for the placeholders in the text, if the server sends them. */
  context?: Record<string, unknown>;
  [extra: string]: unknown;
}

/** A message of a node or of a step. */
export interface Message extends Label {
  /** The kind of message. The server can send `error`, `info` or `success`. */
  type?: 'error' | 'info' | 'success' | (string & {});
}

interface NodeBase {
  type: string;
  name?: string;
  label?: Label;
  attributes?: Record<string, string>;
  messages?: Message[];
  /**
   * The group of the node, for example `profile` or `passkey` in a `settings` flow.
   * A UI can show one section for each group.
   */
  group?: string;
  [extra: string]: unknown;
}

export type InputType =
  | 'text'
  | 'email'
  | 'tel'
  | 'password'
  | 'code'
  | 'checkbox'
  | 'hidden'
  | (string & {});

/** A field. */
export interface InputNode extends NodeBase {
  type: 'input';
  name: string;
  input_type: InputType;
  required?: boolean;
  /** A value to show in the field, for example the identifier. */
  value?: string | boolean | null;
  /**
   * An instruction for the field, for example the length of a new password. The UI shows it
   * with the label, and links it to the field with `aria-describedby`.
   */
  hint?: Label;
}

/** A submit button with a name and a value. */
export interface ButtonNode extends NodeBase {
  type: 'button';
  name: string;
  value: string;
}

/** A WebAuthn ceremony. `options` is in the JSON form of WebAuthn Level 3. */
export interface PasskeyNode extends NodeBase {
  type: 'passkey';
  name: string;
  /** `get` for `navigator.credentials.get()`, `create` for `navigator.credentials.create()`. */
  ceremony?: 'get' | 'create' | (string & {});
  mediation?: 'conditional' | 'optional' | 'required' | 'silent' | (string & {});
  options: PasskeyCreationOptionsJSON | PasskeyRequestOptionsJSON;
}

/** A message for the person, for example "We sent a code to a...@example.com". */
export interface TextNode extends NodeBase {
  type: 'text';
  text?: Message;
  /** Values that the person must keep, for example the recovery codes. OathID shows them one time. */
  values?: string[];
}

/**
 * An image, for example the QR code of a TOTP secret.
 * `label` is the text alternative. `value` is the content of the image as text, for a
 * person who cannot scan the image, for example the TOTP secret.
 */
export interface ImageNode extends NodeBase {
  type: 'image';
  name: string;
  /** A `data:image/...` URL or an `https` URL. */
  src: string;
  /** The width in CSS pixels. */
  width?: number;
  /** The height in CSS pixels. */
  height?: number;
  /** The content of the image as text, for example the TOTP secret. */
  value?: string;
  /** The label of `value`. */
  value_label?: Label;
}

/**
 * The provider of a `redirect` node, for the icon. A UI shows a generic icon for a value that
 * it does not know.
 */
export type RedirectProvider =
  | 'google'
  | 'apple'
  | 'microsoft'
  | 'facebook'
  | 'github'
  | 'oidc'
  | 'oauth2'
  | 'saml'
  | (string & {});

/**
 * A link to an upstream provider: social sign-in, OIDC or SAML 2.0. The steps `identifier` and
 * `connection` of the `sign_in` and `registration` flows have the node `connection`. The group
 * `connection` of the `settings` step has the node `link_connection`, in browser mode only.
 * In browser mode, the UI opens `url` in the same window, as a top-level `GET`. In native mode,
 * the app opens `url` in the system browser. A native flow without `return_to` has no
 * `redirect` nodes. The node is not a value of a submit.
 */
export interface RedirectNode extends NodeBase {
  type: 'redirect';
  /** The node name: `connection`, or `link_connection` in the `settings` flow. */
  name: string;
  /** The connection ID, for example `con_01JF7A`. */
  value: string;
  /**
   * The start URL: `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`. In native mode,
   * the URL also has the query parameter `start`.
   */
  url: string;
  provider: RedirectProvider;
  /**
   * The key `button.connection` ("Continue with {name}"), or `button.connection_link`
   * ("Link {name}") for the node `link_connection`. The name of the connection is in
   * `context.name`.
   */
  label?: Label;
}

/** A node type that this SDK does not know. A UI must ignore it. */
export interface UnknownNode extends NodeBase {
  type: string;
}

export type FlowNode = InputNode | ButtonNode | PasskeyNode | TextNode | ImageNode | RedirectNode;

export interface Step {
  name: string;
  nodes: Array<FlowNode | UnknownNode>;
  messages?: Message[];
  [extra: string]: unknown;
}

export interface RedirectResult {
  type: 'redirect';
  /** A `verification` flow can give this result without a URL. */
  redirect_to: string | null;
  [extra: string]: unknown;
}

export interface SessionResult {
  type: 'session';
  session_id?: string;
  redirect_to?: string | null;
  [extra: string]: unknown;
}

export interface AuthorizationCodeResult {
  type: 'authorization_code';
  code: string;
  state?: string | null;
  [extra: string]: unknown;
}

/**
 * The session ended: after the account deletion of a `settings` flow, or after the sign-out
 * of a `logout` flow. `redirect_to` is the `return_to` value, the registered
 * `post_logout_redirect_uri`, or `null`.
 */
export interface SignedOutResult {
  type: 'signed_out';
  redirect_to: string | null;
  [extra: string]: unknown;
}

export type FlowResult = RedirectResult | SessionResult | AuthorizationCodeResult | SignedOutResult;

/** The flow object. */
export interface Flow {
  id: string;
  type: FlowType;
  mode?: FlowMode;
  state: FlowState;
  issued_at?: string;
  expires_at?: string;
  /** Browser mode: send this value in the `X-OathID-CSRF` header of each submit. */
  csrf_token?: string;
  /** Native mode: send this value in the `X-OathID-Flow-Token` header of each request. */
  flow_token?: string;
  client_id?: string | null;
  return_to?: string | null;
  /** The locale of the flow (BCP 47), for example `fr-CA`. The UI sets `lang` and `dir` from it. */
  locale?: string | null;
  step?: Step | null;
  result?: FlowResult | null;
  [extra: string]: unknown;
}

/** The body of `POST /v1/flows`. */
export interface StartFlowRequest {
  type: FlowType;
  mode?: FlowMode;
  /** The Flow API requires the client ID. */
  client_id: string;
  return_to?: string;
  /** The preferred locale of the person (BCP 47). The server selects the locale of the flow. */
  locale?: string;
  /** Native mode: the PKCE challenge. The SDK adds it if you do not. */
  code_challenge?: string;
  code_challenge_method?: 'S256';
  /** Native mode: the scopes of the authorization code, separated by spaces. */
  scope?: string;
  /** Native mode: the `state` of the `authorization_code` result. */
  state?: string;
  /** Native mode: the `nonce` claim of the ID token. */
  nonce?: string;
  /** Native mode: if the app sends it, the token request must send the same value. */
  redirect_uri?: string;
  /** `sign_in` and `step_up`: the requested `acr` values, separated by spaces, for example `urn:oathid:aal2`. */
  acr_values?: string;
  /** `sign_in` and `step_up`: the maximum age of the authentication in seconds. */
  max_age?: number;
  [extra: string]: unknown;
}

/** The values of a step submit. The keys are node names. */
export type SubmitValues = Record<string, unknown>;

export interface Identifier {
  type: 'email' | 'phone' | (string & {});
  value: string;
  verified: boolean;
  [extra: string]: unknown;
}

export interface Identity {
  id: string;
  traits?: Record<string, unknown>;
  identifiers?: Identifier[];
  [extra: string]: unknown;
}

export interface Session {
  id: string;
  identity?: Identity;
  authenticated_at?: string;
  expires_at?: string;
  amr?: string[];
  acr?: string;
  /** Browser mode: send this value in the `X-OathID-CSRF` header of the session `DELETE` requests. */
  csrf_token?: string;
  [extra: string]: unknown;
}

/** The device of a session. The server does not parse the user agent. Each value can be null. */
export interface SessionDevice {
  /** The `User-Agent` header of the sign-in. */
  user_agent?: string | null;
  /** The IP address of the sign-in. */
  ip_address?: string | null;
  [extra: string]: unknown;
}

/** An item of `GET /v1/sessions`: one session of the signed-in person. */
export interface SessionItem {
  id: string;
  /** True for the session of this request. */
  current: boolean;
  created_at: string;
  authenticated_at: string;
  last_used_at?: string | null;
  expires_at: string;
  /** The authentication methods (RFC 8176), for example `["hwk", "user"]`. */
  amr: string[];
  acr: string;
  device: SessionDevice;
  [extra: string]: unknown;
}

/** A page of `GET /v1/sessions`. `next_cursor` is null on the last page. */
export interface SessionPage {
  data: SessionItem[];
  next_cursor: string | null;
  [extra: string]: unknown;
}

/**
 * An item of `GET /v1/devices`: one known device of the signed-in person. A known device
 * is a browser with a device cookie of the identity. The list never gives the device cookie.
 */
export interface DeviceItem {
  /** The device ID, with the prefix `dvc_`. */
  id: string;
  /** True for the device of the device cookie of this request (this browser). */
  current: boolean;
  created_at: string;
  /** The last sign-in or email code with this device. */
  last_used_at: string;
  /** The `User-Agent` header of the last sign-in with this device. The server does not parse it. */
  user_agent: string | null;
  [extra: string]: unknown;
}

/** A page of `GET /v1/devices`. `next_cursor` is null on the last page. */
export interface DevicePage {
  data: DeviceItem[];
  next_cursor: string | null;
  [extra: string]: unknown;
}

/** A legal link of a theme. `key` is the label key of its text, and `text` is the English default. */
export interface ThemeLink {
  url: string;
  key?: string;
  text?: string;
  label?: Label;
  [extra: string]: unknown;
}

/** The theme document of a client or a tenant. */
export interface Theme {
  /** The theme ID, or `default` for the built-in theme. */
  id?: string;
  name?: string;
  /** Design tokens, for example `{ "color.primary": "#1a56db" }` or nested objects. */
  tokens?: Record<string, unknown>;
  /**
   * The color tokens for the dark color scheme, with the same names as `tokens`. The member
   * is absent if the theme has no dark set. Then the dark colors of OathID apply.
   */
  tokens_dark?: Record<string, unknown>;
  logo_url?: string | null;
  legal_links?: ThemeLink[];
  languages?: string[];
  /** Text overrides by label key, or by language and then by label key. */
  texts?: Record<string, string | Record<string, string>>;
  [extra: string]: unknown;
}

/** A field error of a validation problem. */
export interface FieldError {
  pointer?: string;
  code?: string;
  detail?: string;
  [extra: string]: unknown;
}

/** Problem Details (RFC 9457) with the OathID extension members. */
export interface Problem {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  trace_id?: string;
  errors?: FieldError[];
  /**
   * Only in the problem `reauthentication_required`: the maximum age of the last
   * authentication of the session, in seconds. Start a `step_up` flow with this `max_age`.
   */
  max_age?: number;
  /**
   * Only in the problem `flow_expired` of `POST /v1/links`, if OathID knows the flow of the
   * token: the client of that flow. A new sign-in can start for this client.
   */
  client_id?: string;
  /** Only in the problem `flow_expired` of `POST /v1/links`: the `return_to` of the flow of the token. */
  return_to?: string | null;
  [extra: string]: unknown;
}

/**
 * The preview of the token of a magic link: the response of `POST /v1/links` without
 * `confirm`. The token stays valid. Show only this address, never a value of the URL.
 */
export interface LinkPreview {
  /** The masked email address of the flow, for example `a...@example.com`. */
  address: string;
  flow_type: FlowType;
  /**
   * The client of the flow of the token, or `null` if the flow has none. With `client_id`
   * and `return_to`, the link page can start a new sign-in, for example after a reload.
   * A server before oathid/oathid 0.24.0 does not give this member.
   */
  client_id?: string | null;
  /** The `return_to` of the flow of the token, or `null` if the flow has none. */
  return_to?: string | null;
  [extra: string]: unknown;
}

/**
 * The flow of the token of a magic link: the response of `POST /v1/links` with `confirm`
 * = `true`. The response sets a new flow cookie. Read the flow at the UI path of its type.
 */
export interface LinkResult {
  flow_id: string;
  flow_type: FlowType;
  [extra: string]: unknown;
}

/** An identifier of the identity in a data export. */
export interface ExportIdentifier {
  type: 'email' | 'phone' | (string & {});
  value: string;
  verified: boolean;
  verified_at: string | null;
  created_at: string;
  [extra: string]: unknown;
}

/** A credential of the identity in a data export, without its secret or key material. */
export interface ExportCredential {
  id: string;
  type: 'passkey' | 'security_key' | 'totp' | 'recovery_codes' | (string & {});
  name: string | null;
  transports: string[];
  created_at: string;
  last_used_at: string | null;
  [extra: string]: unknown;
}

/** A session of the identity in a data export. The export also has the revoked and the expired sessions. */
export interface ExportSession {
  id: string;
  created_at: string;
  authenticated_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoke_cause: string | null;
  amr: string[];
  acr: string;
  methods: string[];
  device: SessionDevice;
  [extra: string]: unknown;
}

/** A consent record of the identity in a data export. The export also has the revoked records. */
export interface ExportConsent {
  client_id: string;
  client_name: string;
  purpose: string;
  policy_version: string;
  scopes: string[];
  granted_at: string;
  updated_at: string;
  revoked_at: string | null;
  [extra: string]: unknown;
}

/** A known device of the identity in a data export. The export never gives the device cookie. */
export interface ExportDevice {
  id: string;
  created_at: string;
  last_used_at: string;
  expires_at: string;
  revoked_at: string | null;
  user_agent: string | null;
  [extra: string]: unknown;
}

/** An audit event of the identity in a data export. */
export interface ExportAuditEvent {
  id: string;
  time: string;
  action: string;
  actor: { type: string; id: string | null; [extra: string]: unknown };
  target: { type: string; id: string | null; [extra: string]: unknown };
  cause_codes: string[];
  details: Record<string, unknown>;
  ip_address: string | null;
  [extra: string]: unknown;
}

/**
 * The JSON document of `GET /v1/session/export`: all data of the identity of the session,
 * without secrets. `exportData()` gives this document as a file in `DataExport.data`.
 */
export interface IdentityExport {
  exported_at: string;
  identity: {
    id: string;
    schema_id: string;
    state: string;
    traits: Record<string, unknown>;
    created_at: string;
    updated_at: string;
    [extra: string]: unknown;
  };
  identifiers: ExportIdentifier[];
  credentials: ExportCredential[];
  sessions: ExportSession[];
  consents: ExportConsent[];
  /** The known devices, also the revoked and the expired devices. */
  devices: ExportDevice[];
  audit_events: ExportAuditEvent[];
  [extra: string]: unknown;
}

/* WebAuthn Level 3 JSON forms. These types do not depend on the DOM library. */

export type Base64URLString = string;

export interface PasskeyCredentialDescriptorJSON {
  id: Base64URLString;
  type: 'public-key' | (string & {});
  transports?: string[];
}

export interface PasskeyCreationOptionsJSON {
  rp: { id?: string; name: string };
  user: { id: Base64URLString; name: string; displayName: string };
  challenge: Base64URLString;
  pubKeyCredParams: Array<{ type: 'public-key' | (string & {}); alg: number }>;
  timeout?: number;
  excludeCredentials?: PasskeyCredentialDescriptorJSON[];
  authenticatorSelection?: {
    authenticatorAttachment?: string;
    residentKey?: string;
    requireResidentKey?: boolean;
    userVerification?: string;
  };
  hints?: string[];
  attestation?: string;
  attestationFormats?: string[];
  extensions?: Record<string, unknown>;
}

export interface PasskeyRequestOptionsJSON {
  challenge: Base64URLString;
  timeout?: number;
  rpId?: string;
  allowCredentials?: PasskeyCredentialDescriptorJSON[];
  userVerification?: string;
  hints?: string[];
  extensions?: Record<string, unknown>;
}

export interface RegistrationResponseJSON {
  id: Base64URLString;
  rawId: Base64URLString;
  type: 'public-key' | (string & {});
  authenticatorAttachment?: string | null;
  clientExtensionResults: Record<string, unknown>;
  response: {
    clientDataJSON: Base64URLString;
    attestationObject: Base64URLString;
    authenticatorData?: Base64URLString;
    transports?: string[];
    publicKeyAlgorithm?: number;
    publicKey?: Base64URLString;
  };
}

export interface AuthenticationResponseJSON {
  id: Base64URLString;
  rawId: Base64URLString;
  type: 'public-key' | (string & {});
  authenticatorAttachment?: string | null;
  clientExtensionResults: Record<string, unknown>;
  response: {
    clientDataJSON: Base64URLString;
    authenticatorData: Base64URLString;
    signature: Base64URLString;
    userHandle?: Base64URLString | null;
  };
}

export type PasskeyResponseJSON = RegistrationResponseJSON | AuthenticationResponseJSON;
