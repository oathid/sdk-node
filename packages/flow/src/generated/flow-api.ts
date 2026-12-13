/*
 * Generated from openapi/flow.yaml (OathID Flow API 0.1.0, server commit afb1981dc2c449ef33dac847cdaed8a476c05147)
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
};

export type FieldError = {
  /** A JSON Pointer (RFC 6901) to the field. */
  pointer: string;
  code: string;
  detail?: string;
};

export type FlowType = "sign_in" | "registration" | "verification";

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
 * The current step. The step names of release 0.1:
 *
 * - `identifier`: values `identifier` and `method` (`email_code`), or `passkey`.
 * - `code`: values `code` (with `action` = `submit` or without `action`), or
 *   `action` with the value `resend`. The first button of the step is the
 *   primary button (`action` = `submit`).
 * - `passkey_enroll`: values `passkey`, or `action` with the value `skip`.
 */
export type Step = {
  name: string;
  nodes: Array<Node>;
  messages: Array<Message>;
};

export type Node = InputNode | ButtonNode | PasskeyNode | TextNode;

export type InputNode = {
  type: "input";
  name: string;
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
  value: string;
  label: Label;
  messages?: Array<Message>;
};

export type PasskeyNode = {
  type: "passkey";
  name: string;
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
  text: Message;
  messages?: Array<Message>;
};

export type Label = {
  key: string;
  /** The default text in English. */
  text: string;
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
   * The values of the step, by node name. A `passkey` value is the JSON form
   * of the `PublicKeyCredential` (`PublicKeyCredential.toJSON()`).
   */
  values: {
    [key: string]: unknown;
  };
};

export type Result = RedirectResult | SessionResult | AuthorizationCodeResult;

/** Browser mode. Send the browser to `redirect_to`, for example the authorize endpoint. A `verification` flow also gives this result. */
export type RedirectResult = {
  type: "redirect";
  redirect_to: string | null;
};

/** Browser mode. The response set the session cookie. `redirect_to` is the `return_to` value. */
export type SessionResult = {
  type: "session";
  session_id: string;
  redirect_to: string | null;
};

/** Native mode. Get tokens at `/oauth2/token` with the grant `authorization_code` and the PKCE verifier. */
export type AuthorizationCodeResult = {
  type: "authorization_code";
  code: string;
  state?: string | null;
};

export type Session = {
  id: string;
  identity: SessionIdentity;
  authenticated_at: string;
  expires_at: string;
  amr: Array<string>;
  acr: string;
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

export type ThemeDocument = {
  /** The theme ID, or `default` for the built-in theme. */
  id: string;
  name?: string;
  /** Design tokens. The UI applies each token as the CSS custom property `--oathid-{name}`. */
  tokens: Record<string, string>;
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
};
