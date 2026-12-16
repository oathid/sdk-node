import { ACCOUNT_URL } from './servers';

/* Flow objects for the tests of the account app. They follow section 3 of the API design. */

import { deflateSync } from 'node:zlib';

export const conditionalOptions = {
  challenge: 'Y2hhbGxlbmdl',
  rpId: 'localhost',
  allowCredentials: [],
  userVerification: 'preferred',
};

export function signInIdentifier(extra: Record<string, unknown> = {}) {
  return {
    id: 'flw_signin',
    type: 'sign_in',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    expires_at: '2026-12-13T23:35:00Z',
    csrf_token: 'Y3NyZi1zaWduaW4',
    client_id: 'cli_sample',
    step: {
      name: 'identifier',
      nodes: [
        {
          type: 'input',
          name: 'identifier',
          input_type: 'email',
          required: true,
          label: { key: 'field.identifier', text: 'Email address' },
          attributes: { autocomplete: 'username webauthn' },
          messages: [],
        },
        { type: 'passkey', name: 'passkey', ceremony: 'get', mediation: 'conditional', options: conditionalOptions, messages: [] },
        {
          type: 'button',
          name: 'method',
          value: 'email_code',
          label: { key: 'button.email_code', text: 'Email me a code' },
        },
      ],
      messages: [],
    },
    result: null,
    ...extra,
  };
}

/* The code step of flow.yaml: a text, the code field and a resend button. The server sends no submit button. */
export function signInCode(withError = false) {
  return {
    id: 'flw_signin',
    type: 'sign_in',
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi1zaWduaW4',
    client_id: 'cli_sample',
    step: {
      name: 'code',
      nodes: [
        { type: 'text', name: 'code_sent', text: { key: 'text.code_sent', text: 'We sent a code to a...@example.com.', type: 'info' } },
        {
          type: 'input',
          name: 'code',
          input_type: 'code',
          required: true,
          label: { key: 'field.code', text: 'Code' },
          attributes: { maxlength: '6' },
          messages: withError ? [{ key: 'error.code.invalid', text: 'The code is not correct.', type: 'error' }] : [],
        },
        { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

export function registration() {
  return {
    id: 'flw_reg',
    type: 'registration',
    state: 'active',
    csrf_token: 'Y3NyZi1yZWc',
    step: {
      name: 'profile',
      nodes: [
        {
          type: 'input',
          name: 'traits.email',
          input_type: 'email',
          required: true,
          label: { key: 'field.email', text: 'Email address' },
          messages: [],
        },
        {
          type: 'input',
          name: 'traits.name',
          input_type: 'text',
          required: false,
          label: { key: 'field.name', text: 'Name' },
          attributes: { autocomplete: 'name' },
          messages: [],
        },
        {
          type: 'input',
          name: 'consent',
          input_type: 'checkbox',
          required: true,
          label: { key: 'field.consent', text: 'I accept the terms of use.' },
          messages: [],
        },
        { type: 'input', name: 'csrf_hint', input_type: 'hidden', value: 'x1' },
        {
          type: 'passkey',
          name: 'passkey',
          options: {
            rp: { id: 'localhost', name: 'OathID' },
            user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'Ada' },
            challenge: 'Y2hhbGxlbmdl',
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          },
          messages: [],
        },
        { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
      ],
      messages: [],
    },
    result: null,
  };
}

export function verification() {
  return {
    id: 'flw_ver',
    type: 'verification',
    state: 'active',
    csrf_token: 'Y3NyZi12ZXI',
    step: {
      name: 'code',
      nodes: [
        { type: 'text', text: { key: 'text.verification_sent', text: 'We sent a code to ada@example.com.' } },
        { type: 'input', name: 'code', input_type: 'code', required: true, label: { key: 'field.code', text: 'Code' }, messages: [] },
        { type: 'button', name: 'action', value: 'submit', label: { key: 'button.verify', text: 'Continue' } },
      ],
      messages: [{ key: 'info.verification', text: 'Type the code from the email.', type: 'info' }],
    },
    result: null,
  };
}

export function completed() {
  return {
    id: 'flw_signin',
    type: 'sign_in',
    state: 'completed',
    step: null,
    result: { type: 'session', redirect_to: null },
  };
}

export function problem(code: string, status: number) {
  return {
    type: `https://docs.oathid.dev/errors/${code}`,
    title: 'The request failed.',
    status,
    code,
    trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
  };
}

/* The passkey_enroll step of flow.yaml: a text, a passkey node to create a passkey, and a skip button. */
export function passkeyEnroll() {
  return {
    id: 'flw_signin',
    type: 'sign_in',
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi1zaWduaW4',
    client_id: 'cli_sample',
    step: {
      name: 'passkey_enroll',
      nodes: [
        { type: 'text', name: 'passkey_offer', text: { key: 'text.passkey_offer', text: 'Sign in faster next time with a passkey.', type: 'info' } },
        {
          type: 'passkey',
          name: 'passkey',
          ceremony: 'create',
          mediation: 'optional',
          options: {
            rp: { id: 'localhost', name: 'OathID' },
            user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'ada@example.com' },
            challenge: 'ZW5yb2xs',
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          },
          messages: [],
        },
        { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

/* A TOTP enrollment step in a sign_in flow: the nodes of the step totp_enroll of the contract (see settingsTotpEnroll). */
export function totpEnroll() {
  return { ...settingsTotpEnroll(), id: 'flw_totp', type: 'sign_in', csrf_token: 'Y3NyZi10b3Rw' };
}

/*
 * The identifier step with two connections (Preview 3 contract): one redirect node for each
 * connection, after the other nodes. The start URL has the issuer URL as its base:
 * `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`.
 */
export function signInWithProviders(base = ACCOUNT_URL) {
  const identifier = signInIdentifier();
  const redirect = (provider: string, name: string) => ({
    type: 'redirect',
    name: 'connection',
    value: `con_${provider}`,
    url: `${base}/v1/flows/flw_signin/connections/con_${provider}`,
    provider,
    label: { key: 'button.connection', text: `Continue with ${name}`, context: { name } },
    messages: [],
  });
  return {
    ...identifier,
    step: { ...identifier.step, nodes: [...identifier.step.nodes, redirect('google', 'Google'), redirect('saml', 'Acme Corp')] },
  };
}

/*
 * The consent step of a third-party client (Flow API, Preview 2): a text with the client
 * name in `context`, one text node for each requested scope, and the buttons `action` =
 * `accept` and `action` = `deny`. A scope of a tenant has the key `scope.custom`.
 */
export function consent(scopes: string[] = ['openid', 'profile', 'email']) {
  const standard: Record<string, string> = {
    openid: 'Your account ID',
    profile: 'Your name and profile',
    email: 'Your email address',
    phone: 'Your phone number',
    offline_access: 'Access when you do not use the app',
  };
  return {
    id: 'flw_consent',
    type: 'sign_in',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    csrf_token: 'Y3NyZi1jb25zZW50',
    client_id: 'cli_acme',
    step: {
      name: 'consent',
      nodes: [
        {
          type: 'text',
          name: 'consent_request',
          text: {
            key: 'info.consent_request',
            text: 'Acme Notes wants access to your account.',
            type: 'info',
            context: { client_name: 'Acme Notes', client_id: 'cli_acme' },
          },
          messages: [],
        },
        ...scopes.map((scope) => ({
          type: 'text',
          name: `scope.${scope}`,
          text: standard[scope]
            ? { key: `scope.${scope}`, text: standard[scope], type: 'info' }
            : { key: 'scope.custom', text: `Access to ${scope}`, type: 'info', context: { scope } },
          messages: [],
        })),
        { type: 'button', name: 'action', value: 'accept', label: { key: 'button.accept', text: 'Allow' }, messages: [] },
        { type: 'button', name: 'action', value: 'deny', label: { key: 'button.deny', text: 'Deny' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

/*
 * The steps of the recovery flow (the Flow API contract of Preview 2): the identifier, then
 * the step `code` or `recovery_code`, then `passkey_enroll` with a passkey node (ceremony
 * create) and a skip button.
 */
function recoveryFlow(step: unknown) {
  return {
    id: 'flw_rec',
    type: 'recovery',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    expires_at: '2026-12-14T23:35:00Z',
    csrf_token: 'Y3NyZi1yZWM',
    client_id: 'cli_sample',
    return_to: `${ACCOUNT_URL}/recovered`,
    step,
    result: null,
  };
}

export function recoveryIdentifier() {
  return recoveryFlow({
    name: 'identifier',
    nodes: [
      {
        type: 'input',
        name: 'identifier',
        input_type: 'email',
        required: true,
        label: { key: 'field.identifier', text: 'Email address' },
        attributes: { autocomplete: 'username' },
        messages: [],
      },
      { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' }, messages: [] },
      {
        type: 'button',
        name: 'method',
        value: 'recovery_code',
        label: { key: 'button.use_recovery_code', text: 'Use a recovery code' },
        messages: [],
      },
    ],
    messages: [],
  });
}

export function recoveryCode(withError = false) {
  return recoveryFlow({
    name: 'code',
    nodes: [
      { type: 'text', name: 'code_sent', text: { key: 'text.code_sent', text: 'We sent a code to a...@example.com.', type: 'info' } },
      {
        type: 'input',
        name: 'code',
        input_type: 'code',
        required: true,
        label: { key: 'field.code', text: 'Code' },
        attributes: { maxlength: '6', autocomplete: 'one-time-code' },
        messages: withError ? [{ key: 'error.code_invalid', text: 'The code is not correct.', type: 'error' }] : [],
      },
      { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' }, messages: [] },
    ],
    messages: [],
  });
}

export function recoveryCodeStep() {
  return recoveryFlow({
    name: 'recovery_code',
    nodes: [
      {
        type: 'input',
        name: 'recovery_code',
        input_type: 'text',
        required: true,
        label: { key: 'field.recovery_code', text: 'Recovery code' },
        attributes: { autocomplete: 'off' },
        messages: [],
      },
      { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
      { type: 'button', name: 'action', value: 'back', label: { key: 'button.use_other_method', text: 'Use a different method' }, messages: [] },
    ],
    messages: [],
  });
}

export function recoveryPasskey() {
  return recoveryFlow({
    name: 'passkey_enroll',
    nodes: [
      {
        type: 'text',
        name: 'passkey_offer',
        text: {
          key: 'info.recovery_passkey_offer',
          text: 'Your account is recovered. Add a passkey to sign in next time.',
          type: 'info',
        },
      },
      {
        type: 'passkey',
        name: 'passkey',
        ceremony: 'create',
        mediation: 'optional',
        options: {
          rp: { id: 'localhost', name: 'OathID' },
          user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'ada@example.com' },
          challenge: 'cmVjb3Zlcnk',
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
          authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        },
        messages: [],
      },
      { type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' }, messages: [] },
    ],
    messages: [],
  });
}

export function recoveryCompleted(redirectTo: string | null = `${ACCOUNT_URL}/recovered`) {
  return {
    id: 'flw_rec',
    type: 'recovery',
    state: 'completed',
    client_id: 'cli_sample',
    step: null,
    result: { type: 'session', redirect_to: redirectTo },
  };
}

/*
 * The screens of the second factors, the recovery codes and step-up (oathid/sdk-node#8).
 * They follow the Preview 2 contract of the Flow API: no new node types. The nodes have
 * `group`. The `groups` option removes it, because the screens must work without it.
 */

interface MfaOptions {
  /** Keep the `group` of the nodes. Default true. */
  groups?: boolean;
}

/** A flow of a type with one step. */
function flowWithStep(id: string, type: string, name: string, nodes: Array<Record<string, unknown>>, options: MfaOptions = {}) {
  return {
    id,
    type,
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi1tZmE',
    client_id: 'cli_sample',
    step: {
      name,
      nodes: options.groups === false ? nodes.map(({ group: _group, ...node }) => node) : nodes,
      messages: [],
    },
    result: null,
  };
}

/* A CRC-32 for the PNG chunks. */
function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/* A QR-code-like PNG image (21 x 21 cells, 4 px for each cell) as a base64 data URL. The contract permits only PNG. */
function qrPng(): string {
  const cells = 21;
  const scale = 4;
  const size = cells * scale;
  const rows: Buffer[] = [];
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(size + 1);
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / scale);
      const cy = Math.floor(y / scale);
      row[x + 1] = (cx * 7 + cy * 13 + cx * cy) % 3 === 0 ? 0 : 255;
    }
    rows.push(row);
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; /* bit depth */
  header[9] = 0; /* grayscale */
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

export const TOTP_SECRET = 'JBSWY3DPEHPK3PXP';

/* The step totp_enroll of the settings flow. */
export function settingsTotpEnroll() {
  return flowWithStep('flw_settings', 'settings', 'totp_enroll', [
    {
      type: 'image',
      name: 'totp_qr',
      src: qrPng(),
      width: 200,
      height: 200,
      label: { key: 'image.totp_qr', text: 'QR code with the key for the authenticator app' },
      value: TOTP_SECRET,
      value_label: { key: 'label.totp_secret', text: 'Setup key' },
      messages: [],
    },
    {
      type: 'input',
      name: 'totp_code',
      input_type: 'code',
      required: true,
      label: { key: 'field.totp_code', text: 'Code from the authenticator app' },
      attributes: { autocomplete: 'one-time-code', maxlength: '6' },
      messages: [],
    },
    { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
    { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' }, messages: [] },
  ]);
}

export const RECOVERY_CODES = [
  '7kq2-m9xd-p4wn-8rtc',
  'h3zb-6ylf-c8vj-2qse',
  'n5ga-4ukw-r9td-3xmb',
  'w2lh-7efp-y6pc-5njr',
  'b8sd-1qwe-k3rt-9zxa',
  'f4gh-6jkl-m2nb-7vcx',
  'q9we-3rty-u5io-1pas',
  'd7fg-8hjk-l4zx-2cvb',
  'n6mq-5wer-t1yu-8iop',
  'a3sd-9fgh-j7kl-4zxc',
];

/* The step recovery_codes of the settings flow: a text node with the codes in `values`, and "I saved the codes". */
export function recoveryCodes() {
  return flowWithStep('flw_settings', 'settings', 'recovery_codes', [
    {
      type: 'text',
      name: 'recovery_codes',
      text: { key: 'info.recovery_codes', text: 'Keep these recovery codes in a safe place. Each code works one time.', type: 'info' },
      values: [...RECOVERY_CODES],
    },
    { type: 'button', name: 'action', value: 'done', label: { key: 'button.recovery_codes_saved', text: 'I saved the codes' }, messages: [] },
  ]);
}

/* The nodes of the methods of the second factor: a passkey or a security key, a TOTP code, a recovery code. */
function secondFactorNodes(allowCredentials: Array<{ id: string; type: string }>): Array<Record<string, unknown>> {
  return [
    {
      type: 'passkey',
      name: 'passkey',
      group: 'passkey',
      ceremony: 'get',
      mediation: 'optional',
      label: { key: 'button.security_key', text: 'Use a passkey or a security key' },
      options: { challenge: 'c3RlcC11cC1jaGFsbGVuZ2U', rpId: 'localhost', allowCredentials, userVerification: 'preferred' },
      messages: [],
    },
    {
      type: 'input',
      name: 'totp_code',
      group: 'totp',
      input_type: 'code',
      required: true,
      label: { key: 'field.totp_code', text: 'Code from the authenticator app' },
      attributes: { autocomplete: 'one-time-code', maxlength: '6' },
      messages: [],
    },
    { type: 'button', name: 'method', value: 'totp', group: 'totp', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
    {
      type: 'button',
      name: 'method',
      value: 'recovery_code',
      group: 'recovery_code',
      label: { key: 'button.use_recovery_code', text: 'Use a recovery code' },
      messages: [],
    },
  ];
}

/* The step second_factor of a sign_in flow. */
export function secondFactor(options: MfaOptions = {}) {
  return flowWithStep(
    'flw_signin',
    'sign_in',
    'second_factor',
    [
      { type: 'text', name: 'second_factor_intro', text: { key: 'info.second_factor', text: 'Confirm the sign-in with a second method.', type: 'info' } },
      ...secondFactorNodes([]),
    ],
    options,
  );
}

/* The step recovery_code after the button "Use a recovery code". */
export function recoveryCodeEntry() {
  return flowWithStep('flw_signin', 'sign_in', 'recovery_code', [
    {
      type: 'input',
      name: 'recovery_code',
      input_type: 'text',
      required: true,
      label: { key: 'field.recovery_code', text: 'Recovery code' },
      attributes: { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' },
      messages: [],
    },
    { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
    { type: 'button', name: 'action', value: 'back', label: { key: 'button.use_other_method', text: 'Use a different method' }, messages: [] },
  ]);
}

const backToApp = { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.back_to_app', text: 'Back to the app' }, messages: [] };

/* The step step_up of a step_up flow: the nodes of the second factor, an intro text and "Back to the app". */
export function stepUp(allowCredentials: Array<{ id: string; type: string }> = [], options: MfaOptions = {}) {
  return flowWithStep(
    'flw_stepup',
    'step_up',
    'step_up',
    [
      { type: 'text', name: 'step_up_intro', text: { key: 'info.step_up', text: 'Confirm that it is you to continue.', type: 'info' } },
      ...secondFactorNodes(allowCredentials),
      backToApp,
    ],
    options,
  );
}

/* The step step_up when no method of the person can give the level that the app asks for. */
export function stepUpUnavailable() {
  return flowWithStep('flw_stepup', 'step_up', 'step_up', [
    {
      type: 'text',
      name: 'step_up_unavailable',
      text: {
        key: 'error.acr_unavailable',
        text: 'You cannot confirm the sign-in at the level that the app asks for. Add a passkey or an authenticator app in your account settings.',
        type: 'error',
      },
    },
    backToApp,
  ]);
}

/*
 * The step `logout` of the logout flow (the Flow API contract of Preview 2, record 0023):
 * the text `logout_request`, the text `logout_client` only if the end session request
 * named a client, and the buttons `action` = `logout` and `action` = `cancel`. As the
 * server does, the text of `logout_client` is the template with `client_name` in
 * `context`, and a flow without a client has no `client_id`.
 */
export const LOGOUT_CSRF = 'Y3NyZi1sb2dvdXQ';

export function logout(withClient = true) {
  return {
    id: 'flw_logout',
    type: 'logout',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    expires_at: '2026-12-14T23:35:00Z',
    csrf_token: LOGOUT_CSRF,
    ...(withClient ? { client_id: 'cli_acme' } : {}),
    step: {
      name: 'logout',
      nodes: [
        {
          type: 'text',
          name: 'logout_request',
          text: { key: 'info.logout_request', text: 'Do you want to sign out?', type: 'info' },
          messages: [],
        },
        ...(withClient
          ? [
              {
                type: 'text',
                name: 'logout_client',
                text: {
                  key: 'info.logout_client',
                  text: '{client_name} asks to sign you out.',
                  type: 'info',
                  context: { client_name: 'Acme Notes' },
                },
                messages: [],
              },
            ]
          : []),
        { type: 'button', name: 'action', value: 'logout', label: { key: 'button.logout', text: 'Sign out' }, messages: [] },
        { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

/* The results of the logout flow: `signed_out` after "Sign out", `redirect` with `redirect_to` = `null` after "Cancel". */
export function logoutCompleted(result: { type: 'signed_out' | 'redirect'; redirect_to: string | null }, withClient = true) {
  return { ...logout(withClient), state: 'completed', step: null, result };
}

/*
 * The passwords and the SMS codes (Preview 3 contract, part A). The input `identifier` gets
 * its input type, its label and its hint from the methods of the flow. The steps `password`
 * and `password_create` have the hidden input `identifier` with `autocomplete` = `username`.
 */

export const PHONE_HINT = { key: 'hint.identifier_phone', text: 'Use the international format, for example +44 20 7946 0000.' };

const IDENTIFIER_INPUTS = {
  email: { input_type: 'email', label: { key: 'field.identifier', text: 'Email address' } },
  tel: { input_type: 'tel', label: { key: 'field.identifier_phone', text: 'Phone number' }, hint: PHONE_HINT },
  text: { input_type: 'text', label: { key: 'field.identifier_any', text: 'Email address or phone number' }, hint: PHONE_HINT },
} as const;

export type IdentifierInput = keyof typeof IDENTIFIER_INPUTS;

const methodButtons = {
  email_code: { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' }, messages: [] },
  password: { type: 'button', name: 'method', value: 'password', label: { key: 'button.password', text: 'Sign in with a password' }, messages: [] },
  password_register: {
    type: 'button',
    name: 'method',
    value: 'password',
    label: { key: 'button.password_register', text: 'Register with a password' },
    messages: [],
  },
  sms_code: { type: 'button', name: 'method', value: 'sms_code', label: { key: 'button.sms_code', text: 'Text me a code' }, messages: [] },
  magic_link: {
    type: 'button',
    name: 'method',
    value: 'magic_link',
    label: { key: 'button.magic_link', text: 'Email me a sign-in link' },
    messages: [],
  },
} as const;

export interface MethodsOptions {
  /** The input type of the identifier. The default comes from the methods. */
  input?: IdentifierInput;
  /** The node messages of the identifier input. */
  messages?: unknown[];
  /** The flow type. The registration flow has the key `button.password_register`. */
  type?: 'sign_in' | 'registration';
}

/** The identifier step with the buttons of the methods, in the sequence of the methods. */
export function identifierWithMethods(methods: Array<'email_code' | 'password' | 'sms_code' | 'magic_link'>, options: MethodsOptions = {}) {
  const email = methods.includes('email_code') || methods.includes('password') || methods.includes('magic_link');
  const sms = methods.includes('sms_code');
  const input = options.input ?? (email && sms ? 'text' : sms ? 'tel' : 'email');
  const type = options.type ?? 'sign_in';
  const autocomplete = type === 'sign_in' ? 'username webauthn' : { email: 'email', tel: 'tel', text: 'username' }[input];
  const base = signInIdentifier();
  return {
    ...base,
    id: type === 'sign_in' ? 'flw_signin' : 'flw_reg',
    type,
    return_to: `${ACCOUNT_URL}/signed-in`,
    step: {
      name: 'identifier',
      nodes: [
        { type: 'input', name: 'identifier', required: true, ...IDENTIFIER_INPUTS[input], attributes: { autocomplete }, messages: options.messages ?? [] },
        ...methods.map((m) => (m === 'password' && type === 'registration' ? methodButtons.password_register : methodButtons[m])),
      ],
      messages: [],
    },
  };
}

/** The hidden input `identifier` of the steps `password` and `password_create`. */
export function usernameInput(value = 'ada@example.com', input: IdentifierInput = 'email') {
  return {
    type: 'input',
    name: 'identifier',
    input_type: 'hidden',
    required: false,
    value,
    label: IDENTIFIER_INPUTS[input].label,
    attributes: { autocomplete: 'username' },
    messages: [],
  };
}

function flowOf(id: string, type: string, step: unknown) {
  return {
    id,
    type,
    mode: 'browser',
    state: 'active',
    locale: 'en',
    csrf_token: 'Y3NyZi1wYXNzd29yZA',
    client_id: 'cli_sample',
    return_to: `${ACCOUNT_URL}/signed-in`,
    step,
    result: null,
  };
}

/** The step `password` of a flow: the username field, the password field, "Sign in" and "Use a different method". */
export function passwordStep(options: { id?: string; type?: string; messages?: unknown[]; username?: string } = {}) {
  return flowOf(options.id ?? 'flw_signin', options.type ?? 'sign_in', {
    name: 'password',
    nodes: [
      usernameInput(options.username ?? 'ada@example.com'),
      {
        type: 'input',
        name: 'password',
        input_type: 'password',
        required: true,
        label: { key: 'field.password', text: 'Password' },
        attributes: { autocomplete: 'current-password' },
        messages: [],
      },
      { type: 'button', name: 'action', value: 'submit', label: { key: 'button.sign_in', text: 'Sign in' }, messages: [] },
      { type: 'button', name: 'action', value: 'back', label: { key: 'button.use_other_method', text: 'Use a different method' }, messages: [] },
    ],
    messages: options.messages ?? [],
  });
}

export const PASSWORD_LENGTH = { min: 15, max: 128 };

export const PASSWORD_ERRORS = {
  length: { key: 'error.password_length', text: 'Use 15 to 128 characters.', type: 'error', context: PASSWORD_LENGTH },
  breached: {
    key: 'error.password_breached',
    text: 'This password is in a list of breached passwords. Use a different password.',
    type: 'error',
  },
  identifier: { key: 'error.password_identifier', text: 'Do not use your email address or phone number in the password.', type: 'error' },
} as const;

/**
 * The step `password_create`: the username field, the new password with the length and the
 * hint, and "Continue". The recovery flow adds "Not now", the settings flow adds "Cancel".
 */
export function passwordCreate(options: { id?: string; type?: string; errors?: unknown[] } = {}) {
  const type = options.type ?? 'sign_in';
  const extra =
    type === 'recovery'
      ? [{ type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' }, messages: [] }]
      : type === 'settings'
        ? [{ type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' }, messages: [] }]
        : [];
  return flowOf(options.id ?? 'flw_signin', type, {
    name: 'password_create',
    nodes: [
      usernameInput(),
      {
        type: 'input',
        name: 'password',
        input_type: 'password',
        required: true,
        label: { key: 'field.new_password', text: 'New password' },
        hint: { key: 'hint.password_length', text: 'Use 15 to 128 characters.', context: PASSWORD_LENGTH },
        attributes: { autocomplete: 'new-password', minlength: '15', maxlength: '128' },
        messages: options.errors ?? [],
      },
      { type: 'button', name: 'action', value: 'submit', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
      ...extra,
    ],
    messages: [],
  });
}

/** The step `code` after "Text me a code": the masked phone number and the code field. */
export function smsCode(withError = false) {
  return flowOf('flw_signin', 'sign_in', {
    name: 'code',
    nodes: [
      {
        type: 'text',
        name: 'code_sent',
        text: { key: 'info.code_sent', text: 'We sent a code to +44 •••••••• 00.', type: 'info', context: { address: '+44 •••••••• 00' } },
      },
      {
        type: 'input',
        name: 'code',
        input_type: 'code',
        required: true,
        label: { key: 'field.code', text: 'Code' },
        attributes: { autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: '6' },
        messages: withError ? [{ key: 'error.code_invalid', text: 'The code is not correct.', type: 'error' }] : [],
      },
      { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' }, messages: [] },
    ],
    messages: [],
  });
}

/** The step `step_up` of a step_up flow that also offers the password (record 0032, item 51). */
export function stepUpWithPassword() {
  const flow = stepUp();
  const nodes = flow.step.nodes;
  const cancel = nodes.at(-1)!;
  return {
    ...flow,
    step: {
      ...flow.step,
      nodes: [
        ...nodes.slice(0, -1),
        { type: 'button', name: 'method', value: 'password', group: 'password', label: { key: 'button.password', text: 'Sign in with a password' }, messages: [] },
        cancel,
      ],
    },
  };
}

/** A completed flow of the type, with a session and the return URL. */
export function completedFlow(id: string, type: string, redirectTo: string | null = null) {
  return { id, type, state: 'completed', client_id: 'cli_sample', step: null, result: { type: 'session', redirect_to: redirectTo } };
}

/*
 * The magic links (Preview 3 contract, part B). After "Email me a sign-in link", the step
 * `code` has the text `info.link_sent`: the email has a link and a code.
 */
export function magicLinkCode() {
  return flowOf('flw_signin', 'sign_in', {
    name: 'code',
    nodes: [
      {
        type: 'text',
        name: 'code_sent',
        text: {
          key: 'info.link_sent',
          text: 'We sent a sign-in link and a code to a...@example.com.',
          type: 'info',
          context: { address: 'a...@example.com' },
        },
      },
      {
        type: 'input',
        name: 'code',
        input_type: 'code',
        required: true,
        label: { key: 'field.code', text: 'Code' },
        attributes: { autocomplete: 'one-time-code', inputmode: 'numeric', maxlength: '6' },
        messages: [],
      },
      { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' }, messages: [] },
    ],
    messages: [],
  });
}

/** The token of the link page in the tests. It must never occur in a URL, a request URL, a storage or the console. */
export const LINK_TOKEN = 'dGVzdC1saW5rLXRva2VuLTI1Ni1iaXRzLW9mLXJhbmRvbQ';
