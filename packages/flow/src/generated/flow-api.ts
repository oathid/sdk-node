/*
 * Generated from openapi/flow.yaml (OathID Flow API 0.1.0, server commit b2e440e9af4936dd4f44ae007c2ccfe5de29515b)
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
  /**
   * Only in the problem `flow_expired` of `POST /v1/links`, if OathID knows the
   * flow of the token: the client of that flow.
   */
  client_id?: string;
  /**
   * Only in the problem `flow_expired` of `POST /v1/links`, if OathID knows the
   * flow of the token: the `return_to` of that flow.
   */
  return_to?: string | null;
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
  /**
   * Browser mode: the URL for the `redirect_to` of the result. Its origin must
   * be an allowed origin or a redirect URI of the client.
   *
   * Native mode: the return URI of an upstream sign-in (a `redirect` node).
   * After the callback of the provider, OathID sends the system browser to this
   * URI with a one-time code. It must be one of the `redirect_uris` of the
   * client: a claimed `https` URI or a private-use URI scheme (RFC 8252,
   * sections 7.1 and 7.2). OathID compares the URI exactly. A native flow
   * without `return_to` has no `redirect` nodes, and its start gets no error.
   * In such a flow, an address of a routed domain gets the node message
   * `error.connection_unavailable` at the step `identifier`.
   */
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
 * - `identifier`: values `identifier` and `method` (`email_code`, `password`,
 *   `sms_code` or `magic_link`), or `passkey`. The button of a method occurs only
 *   if the flow definition has the method. In the `registration` flow, the key of
 *   the button `method` = `password` is `button.password_register`. The key of
 *   the button `method` = `magic_link` is `button.magic_link`. The step of
 *   the `sign_in` and `registration` flows also has one `redirect` node for each
 *   enabled connection of the tenant with `button` = `true`. Browser mode and
 *   native mode have these nodes, but a native flow without `return_to` has no
 *   `redirect` nodes. The methods of the flow give the input `identifier`:
 *   - Email methods only: `input_type` `email`, label `field.identifier`, node
 *     message `error.identifier_invalid`.
 *   - `sms_code` only: `input_type` `tel`, label `field.identifier_phone`, hint
 *     `hint.identifier_phone`, node message `error.phone_invalid`.
 *   - Email methods and `sms_code`: `input_type` `text`, label
 *     `field.identifier_any`, hint `hint.identifier_phone`, node message
 *     `error.identifier_any_invalid`.
 *
 *   `attributes.autocomplete` of the input is `username webauthn` in the
 *   `sign_in` flow. In the `registration` flow, it is `email`, `tel` or
 *   `username`, for the three rows in the same sequence. A phone number has the
 *   E.164 format: `+`, then 7 to 15 digits. OathID removes spaces, hyphens, dots
 *   and parentheses before the check. A phone number of a region that is not in
 *   the tenant setting `sms_countries` gets the node message
 *   `error.phone_country`.
 *
 *   Domain routing: an email address with a domain of a connection (the
 *   connection member `domains`) goes to that connection, for each method. The
 *   flow then goes to the step `connection`. OathID converts the domain of the
 *   email address to lowercase IDNA ASCII before the match, as it stores the
 *   domains of the connections. Then it matches the domain exactly, without
 *   subdomains. The routing also applies with `sign_in_form` = `uniform`: the
 *   step shows the domain rule, not the account. A disabled connection routes no
 *   domain: the step `identifier` continues as for an address without a
 *   connection. A native flow without `return_to` has no `redirect` nodes. In
 *   such a flow, an address of a routed domain gets the node message
 *   `error.connection_unavailable` ("This app cannot open the sign-in of your
 *   organization."). The flow stays at the step `identifier`.
 *
 *   After an upstream sign-in that did not complete, the step can have one of
 *   these step messages. Each has the context value `name`, the name of the
 *   connection.
 *   - `error.connection_account_exists`: an identity with the email address
 *     exists. OathID never links an account automatically. In the `sign_in`
 *     flow, the flow keeps the result of the upstream sign-in, and the step also
 *     has the text node `connection_link_hint` (`info.connection_link_hint`,
 *     context `name`). After a sign-in with a method of the identity (and the
 *     second factor, if the identity has one), the step `link_connection`
 *     follows. After this message from the connection of an email domain, the
 *     domain routing does not apply in this flow. Thus the person can sign in
 *     with a method of the identity.
 *   - `error.connection_failed`: a failure at the provider or at the callback.
 *   - `error.connection_traits_missing`: the releases with the step `profile` do
 *     not send it. The key stays, because UIs of earlier releases know it.
 * - `connection`: the domain routing, after the submit of the step
 *   `identifier`. Nodes: the text node `connection_domain`
 *   (`info.connection_domain`, context `name`), the `redirect` node `connection`
 *   of the connection, and the button `action` = `back`
 *   (`button.change_identifier`). Value `action` = `back`. The UI opens the `url`
 *   of the `redirect` node without a click only in the response of the submit of
 *   the step `identifier`. When the UI reads the flow at this step at a
 *   different time (for example after the "Back" button of the browser), it
 *   shows the step and waits for a click. If the browser does not open the URL,
 *   the person can click the node.
 * - `connection_return`: native mode only. The start URL of a `redirect` node
 *   sets this step, and the app waits for the return URI with `flow` and `code`
 *   (see `GET /v1/connections/{connection_id}/callback`). Nodes: the text node
 *   `connection_wait` (`info.connection_wait`, context `name`), the hidden
 *   inputs `code` (label `field.code`) and `code_verifier` (label
 *   `field.code_verifier`), and the button `action` = `cancel`
 *   (`button.use_other_method`). Values `code` and `code_verifier`, or `action`
 *   = `cancel`. `code_verifier` is the PKCE verifier of the `code_challenge` of
 *   the start of the flow. OathID compares the verifier with the challenge
 *   (S256). If the two values are correct, the flow continues: the next step, or
 *   the result `authorization_code`. Else the flow returns to the step
 *   `identifier` with the step message `error.connection_failed`. After `action`
 *   = `cancel`, the flow returns to the step `identifier`. A different app cannot
 *   use a stolen code, because it does not have the verifier.
 * - `profile`: in the `sign_in` and `registration` flows, after a sign-in or a
 *   registration. The step occurs if the identity does not have a necessary trait
 *   of the identity schema of the flow definition. The keyword
 *   `required` of the schema gives the necessary traits. The member
 *   `profile_step` of the flow definition sets when the step occurs. An upstream
 *   registration with a missing trait always gets the step: OathID makes the
 *   identity only after the step. Nodes: the text node `profile_intro`
 *   (`info.profile`), one input `traits.<name>` for each missing necessary trait,
 *   and the button `action` = `submit` (`button.continue`). Values: the
 *   `traits.*` inputs (with `action` = `submit`).
 *
 *   The label key of the input `traits.<name>` is `field.<name>`, as in the
 *   settings group `profile`. Its text is the `title` of the trait in the schema,
 *   else the name. The schema of the trait gives the `input_type`:
 *   - `string` with `format: email`: `email`
 *   - `string` with `format: phone`: `tel`
 *   - Each other `string`: `text`
 *   - `integer`: `text` with `attributes.inputmode` = `numeric`
 *   - `number`: `text` with `attributes.inputmode` = `decimal`
 *   - `boolean`: `checkbox`
 *
 *   OathID converts the text value of a `number` or `integer` trait to a number
 *   before the schema check. A value that is not a number gets
 *   `error.traits_invalid`.
 *
 *   The Admin API refuses a necessary trait of the type `object` or `array`
 *   in the schema of a `sign_in` or `registration` flow definition. The identity
 *   schema validates the values. An
 *   incorrect value gets the node message `error.traits_invalid`. A trait of
 *   this step can be an identifier, for example a second email address. That
 *   identifier stays unverified until the person proves it with a code.
 * - `link_connection`: in the `sign_in` flow, after the message
 *   `error.connection_account_exists` and a sign-in with a method of the
 *   identity. Nodes: the text node `link_connection` (`info.connection_link`,
 *   context `name` and `account`), the button `action` = `link`
 *   (`button.connection_link`, context `name`) and the button `action` = `skip`
 *   (`button.skip`). `account` is the email address or the user name that the
 *   provider gave for the provider account. Values `action` = `link` or `action`
 *   = `skip`. After `link`, the identity gets the credential of the type
 *   `connection`, and the flow continues. If the flow has a next step, that step
 *   gets the success message `success.connection_linked` (context `name`).
 * - `password`: after `method` = `password`, for a known identifier. An unknown
 *   identifier also gets this step with the tenant setting `sign_in_form` =
 *   `uniform`, or if the tenant has the hook `migrate_credential`. Nodes: the
 *   hidden input `identifier`, the input `password` (`autocomplete` =
 *   `current-password`), and the buttons `action` = `submit` and `action` =
 *   `back`. Values `password` (with `action` = `submit`), or `action` = `back`.
 *   An incorrect password gives the step message `error.password_invalid`. An
 *   unknown identifier gives the same message.
 *
 *   For an unknown identifier with the hook `migrate_credential`, the risk engine
 *   evaluates the submit, then the hook runs:
 *   - `migrate`: OathID makes the identity, and the sign-in continues.
 *   - `reject`: the step message `error.password_invalid`.
 *   - `not_found`: with `sign_in_form` = `combined`, the flow continues as a
 *     registration (the step `code`, then `password_create`). With
 *     `sign_in_form` = `uniform`, the step message `error.password_invalid`.
 *   - A failure of the hook with `fail_open`: as `not_found`. With
 *     `fail_closed`: the step message `error.sign_in_unavailable`.
 * - `password_create`: a new password. Nodes: the hidden input `identifier`, the
 *   input `password` (`autocomplete` = `new-password`, `minlength`, `maxlength`
 *   and the hint `hint.password_length`), and the button `action` = `submit`.
 *   Values `password` (with `action` = `submit`). The node messages of
 *   `password` are `error.password_length` (context `min` and `max`),
 *   `error.password_breached` and `error.password_identifier`. OathID
 *   normalizes the password with Unicode NFKC, and counts the length in code
 *   points after the normalization. This step comes after the code to the new
 *   identifier, if the person selected `password`. It occurs in the `sign_in`
 *   flow with a registration and in the `registration` flow.
 *
 *   The hidden input `identifier` of the steps `password` and `password_create`
 *   has the label of the input `identifier` of the `identifier` step. Its `value`
 *   is the normalized identifier, and its `autocomplete` is `username`. It lets a
 *   password manager keep the identifier and the password as a pair. A UI shows
 *   it as a read-only username field. The server ignores its value at the submit.
 * - `code`: values `code` (with `action` = `submit` or without `action`), or
 *   `action` with the value `resend`. For an SMS code, the text node
 *   `info.code_sent` has the masked phone number in the context value `address`.
 *   It shows the country code and the last two digits only, for example
 *   `+44 •••••••• 00`. For the method `magic_link`, the text node uses
 *   `info.link_sent` (context `address`): the email has a sign-in link and the
 *   code. The link and the code are one credential: when the person uses one,
 *   the other stops (see `POST /v1/links`). In native mode, the button `method`
 *   = `magic_link` also occurs, but the email has the code only, and the text
 *   node uses `info.code_sent`.
 * - `passkey_enroll`: values `passkey`, or `action` with the value `skip`.
 * - `second_factor`: after a first factor, if the identity has a second
 *   factor (an authenticator app or a security key), or if the flow must get a
 *   higher `acr` value. Values `passkey` (a passkey or a security key), or
 *   `method` = `totp` with `totp_code`, or `method` = `recovery_code`, or
 *   `method` = `email_code`. Each method is a group of nodes. If no method can
 *   give the requested `acr`, the step has only a text node with the message
 *   `error.acr_unavailable` and the button `action` = `cancel`. The email code
 *   goes only to a verified email address of the identity. A code to an
 *   unverified address is not a factor.
 *
 *   An identifier from an import, from an operator or of unknown source can have
 *   the unverified state. The step also comes after a correct code or sign-in
 *   link to such an identifier, if the identity has a credential or a verified
 *   identifier. A link to a connection is also a credential. That code is not a
 *   factor. The step first offers only the first factors of the identity: a
 *   passkey, the email code and the button `method` = `password` (group
 *   `password`). After a first factor, the step offers the second factors as
 *   usual.
 *
 *   That button goes to the step `password`, where the button `action` =
 *   `back` returns to this step. When the factors are sufficient, the code
 *   proves the identifier, and the flow continues. An identity without a
 *   credential and without a verified identifier signs in with the code alone.
 * - `recovery_code`: values `recovery_code` (with `action` = `submit`), or
 *   `action` = `back`.
 * - `consent`: an authorization request of a client without the first-party
 *   flag, if the person did not give consent for each requested scope. One text
 *   node for each scope. Values `action` = `accept` or `action` = `deny`. After
 *   `deny`, the client gets the OAuth error `access_denied`.
 *
 * The `registration` flow and the `verification` flow have these rules for an
 * unverified identifier from an import, from an operator or of unknown source:
 *
 * - `registration`: the identifier is unknown if its identity is active and
 *   has a credential or a verified identifier. After the code, the new
 *   identity gets the identifier, and the earlier identity loses it. The
 *   sign-in link of such a registration works only in the browser of the flow.
 *   In a different browser, `POST /v1/links` gives `410` with the problem
 *   `flow_expired`.
 * - `verification`: the code proves the identifier only with an active session
 *   of the identity. The requests of the steps `identifier` and `code` must
 *   have that session. Else the flow sends no code to the identifier.
 *
 * Steps of the `recovery` flow: `identifier` (values `identifier` and `method` =
 * `email_code` or `recovery_code`), `code`, `recovery_code`, `second_factor`,
 * `password_create` and `passkey_enroll`. The step `password_create` is the
 * password reset. It comes after the code and the second factor, if the `sign_in`
 * flow of the tenant has the method `password`. It also has the button `action` =
 * `skip`.
 *
 * Steps of the `settings` flow:
 *
 * - `settings`: the overview. Groups `profile`, `email`, `passkey`,
 *   `security_key`, `totp`, `recovery_codes`, `password`, `connection`, `consent`
 *   and `delete`. The values are one of these:
 *   - `action` = `save_profile` with the `traits.*` inputs
 *   - `action` = `change_email` with `email`
 *   - `passkey` or `security_key` (a new credential)
 *   - `action` = `add_totp`
 *   - `action` = `set_password` or `action` = `change_password`
 *   - `remove_credential` = the credential ID
 *   - `action` = `new_recovery_codes`
 *   - `revoke_consent` = the client ID
 *   - `action` = `delete_account`
 *   - `action` = `done`
 *
 *   After each change, the flow stays at this step with a message of the type
 *   `success`. The group `password` occurs only if the `sign_in` flow of the
 *   tenant has the method `password`. It has the text node of the password
 *   credential (`info.credential`), the button `action` = `set_password` (if the
 *   identity has no password) or `action` = `change_password`, and the button
 *   `remove_credential`. After a new password, the message is
 *   `success.password_saved`.
 *
 *   The group `connection` has the text node of each credential of the type
 *   `connection` (`info.credential`) with its button `remove_credential`. In
 *   browser mode, it also has one `redirect` node `link_connection`
 *   (`button.connection_link`, context `name`) for each enabled connection with
 *   `button` = `true` that the identity does not have. That node opens the start
 *   URL of the connection. A native `settings` flow has no `link_connection`
 *   node: a native app links a connection on the account page in a browser. The
 *   removal of a link works in the two modes. The recent sign-in rule of record
 *   0023 applies to a link and a removal. After the callback of the provider,
 *   OathID sends the browser to `{ui_url}/account?flow={flow_id}`, and the step
 *   gets the success message `success.connection_linked`. If the subject of the
 *   provider belongs to a different identity, the step gets the step message
 *   `error.connection_linked_other` (context `name`). The removal of the last
 *   sign-in method gets `error.last_method`. A removed link stops the sign-in
 *   through that provider for the identity. The next sign-in with the same
 *   subject is a new registration.
 * - `step_up`: if the last authentication of the session is older than the
 *   maximum age of the tenant. The step comes before these actions:
 *   - A change of a credential or an identifier
 *   - The link of a connection
 *   - The deletion of the account
 *
 *   The nodes of the `step_up` flow, also the button `method` = `password` and
 *   the `redirect` nodes of the connections in the same condition. If the
 *   identity has a second factor, a password or a connection does not satisfy
 *   the recent sign-in of the `settings` flow. A password with an email code also
 *   does not. After the authentication, OathID applies the change. For a link,
 *   the flow returns to the step `settings`, and the person selects the link
 *   again. After the callback of a connection, OathID sends the browser to
 *   `{ui_url}/account?flow={flow_id}`. A native `settings` flow has no
 *   `redirect` nodes in this step.
 * - `totp_enroll`: an `image` node with the QR code, the key as text, and the
 *   input `totp_code`. Values `totp_code` (with `action` = `submit`), or
 *   `action` = `cancel`.
 * - `password_create`: after `action` = `set_password` or `action` =
 *   `change_password`. Nodes and values as in the `password_create` step of the
 *   registration, and also the button `action` = `cancel`.
 * - `recovery_codes`: a text node with the new codes in `values`. OathID shows
 *   the codes only one time. Value `action` = `done`.
 * - `delete_account`: a text node, the required checkbox input `confirm`, and
 *   the buttons `action` = `delete` and `action` = `cancel`. After `delete`
 *   with `confirm` = `true`, the result is `signed_out`.
 * - `code`: the code to the new email address. Values as in the `code` step of
 *   the sign-in, and also `action` = `cancel`.
 *
 * Steps of the `step_up` flow: `step_up` (values as in `second_factor`, and
 * `action` = `cancel`), `code`, `recovery_code` and `password`. The step
 * `step_up` also has the button `method` = `password` if the identity has a
 * password and only a recent sign-in is necessary. A recent sign-in is
 * `max_age` or the rule of record 0023, without an `acr` above
 * `urn:oathid:aal1`. That button goes to the step `password`. There, the button
 * `action` = `back` returns to the step `step_up`.
 *
 * In the same condition, the step `step_up` also has one `redirect` node
 * `connection` (group `connection`) for each enabled OpenID Connect connection
 * of the identity (the type `oidc`). An OAuth 2.0 or SAML 2.0 connection has no
 * node. The start adds `max_age=0` to the authorization request. The ID token
 * must have an `auth_time` after the start (a clock difference of 1 minute is
 * permitted), and the account at the provider must belong to the identity. Else
 * the step gets the step message `error.connection_failed`. After the callback,
 * OathID sends the browser to `{ui_url}/step-up?flow={flow_id}`. In native mode,
 * the flow must have `return_to`, and the step `connection_return` follows the
 * start.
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
export type Node = InputNode | ButtonNode | PasskeyNode | TextNode | ImageNode | RedirectNode;

/**
 * Optional. The group of the node. A UI can show each group as one section, for
 * example in the `settings` step. A node without a group belongs to the default
 * group. Values: `profile`, `email`, `passkey`, `security_key`, `totp`,
 * `recovery_code`, `recovery_codes`, `password`, `connection`, `consent`,
 * `delete`. Other values can occur in a subsequent release.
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
  /**
   * Optional. An instruction for the field, for example the length of a new
   * password. The UI shows it with the label, before an error occurs, and links
   * it to the field with `aria-describedby`.
   */
  hint?: Label;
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

/**
 * A link to an upstream provider: social sign-in, OIDC or SAML 2.0. These steps
 * have `redirect` nodes, in browser mode and in native mode. A native flow
 * without `return_to` has no `redirect` nodes.
 *
 * - `identifier` of the `sign_in` and `registration` flows: one node `connection`
 *   for each enabled connection of the tenant with `button` = `true`.
 * - `connection` (the domain routing): one node `connection`.
 * - `step_up` (also in the `settings` flow), group `connection`: one node
 *   `connection` for each enabled OpenID Connect connection of the identity, if
 *   only a recent sign-in is necessary. The start adds `max_age=0`, and the ID
 *   token must have an `auth_time` after the start. A native `settings` flow has
 *   no such node.
 * - `settings`, group `connection`, browser mode only: one node
 *   `link_connection` for each enabled connection with `button` = `true` that
 *   the identity does not have.
 *
 * A SAML 2.0 connection has nodes in browser mode only.
 *
 * In browser mode, the UI opens `url` in the same window, as a top-level `GET`.
 * In native mode, the app opens `url` in the system browser (RFC 8252). The node
 * is not a value of a submit.
 */
export type RedirectNode = {
  type: "redirect";
  /** `connection`, or `link_connection` in the `settings` flow. */
  name: string;
  group?: NodeGroup;
  /** The connection ID. */
  value: string;
  /**
   * The start URL, an `https` URL with the issuer URL of the tenant as its base:
   * `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`. In native mode,
   * the URL also has the query parameter `start`, with the same value in each
   * `redirect` node of the flow. The UI accepts only an
   * `https` URL, and `http` on `localhost`.
   */
  url: string;
  /** The provider, for the icon. A UI shows a generic icon for a value that it does not know. */
  provider: "google" | "apple" | "microsoft" | "facebook" | "github" | "oidc" | "oauth2" | "saml";
  /**
   * The node `connection`: the key `button.connection` ("Continue with
   * {name}"). The node `link_connection`: the key `button.connection_link`
   * ("Link {name}"). The context value `name` is the name of the connection.
   */
  label: Label;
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

export type LinkRequest = {
  /** The token from the fragment of the URL of the link page (`#token=`). */
  token: string;
  /**
   * If `true`, OathID uses the token and moves the flow to this browser. Else
   * the response is a preview, and the token stays valid.
   */
  confirm?: boolean;
};

/** The response without `confirm` = `true`. The token stays valid. */
export type LinkPreview = {
  /** The masked email address of the flow. */
  address: string;
  flow_type: FlowType;
  /**
   * The client of the flow of the token, or `null` if the flow has none. With
   * `client_id` and `return_to`, the link page can start a new sign-in, for
   * example after a reload.
   */
  client_id?: string | null;
  /** The `return_to` of the flow of the token, or `null` if the flow has none. */
  return_to?: string | null;
};

/**
 * The response after `confirm` = `true`. Read the flow at the UI path of its
 * type.
 */
export type LinkResult = {
  flow_id: string;
  flow_type: FlowType;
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
