import { ACCOUNT_URL } from './servers';

/* Flow objects for the tests of the account app. They follow section 3 of the API design. */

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

/* A QR-code-like SVG image as a base64 data URL, for the tests of the image node. */
function qrImage(): string {
  const cells: string[] = [];
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      if ((x * 7 + y * 13 + x * y) % 3 === 0) {
        cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21" shape-rendering="crispEdges"><rect width="21" height="21" fill="#fff"/><g fill="#000">${cells.join('')}</g></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

/* A TOTP enrollment step (Flow API 1.0): the image node with the QR code and the secret, the code field and a submit button. */
export function totpEnroll() {
  return {
    id: 'flw_totp',
    type: 'sign_in',
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi10b3Rw',
    client_id: 'cli_sample',
    step: {
      name: 'totp_enroll',
      nodes: [
        { type: 'text', name: 'totp_intro', text: { key: 'text.totp_intro', text: 'Scan the QR code with your authenticator app.', type: 'info' } },
        {
          type: 'image',
          name: 'totp_qr',
          src: qrImage(),
          width: 200,
          height: 200,
          label: { key: 'image.totp_qr', text: 'QR code for your authenticator app' },
          value: 'JBSWY3DPEHPK3PXP',
          value_label: { key: 'label.totp_secret', text: 'Setup key' },
          messages: [],
        },
        {
          type: 'input',
          name: 'code',
          input_type: 'code',
          required: true,
          label: { key: 'field.totp_code', text: 'Code from the app' },
          attributes: { maxlength: '6' },
          messages: [],
        },
        { type: 'button', name: 'action', value: 'submit', label: { key: 'button.totp_confirm', text: 'Confirm' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

/* The identifier step with two upstream providers (Flow API 1.0: the redirect node). */
export function signInWithProviders(base = ACCOUNT_URL) {
  const identifier = signInIdentifier();
  const redirect = (id: string, name: string) => ({
    type: 'redirect',
    name: `upstream_${id}`,
    url: `${base}/upstream/${id}?flow=flw_signin`,
    provider: { id, name },
    label: { key: 'button.redirect', text: `Continue with ${name}`, context: { provider: name } },
    messages: [],
  });
  return {
    ...identifier,
    step: { ...identifier.step, nodes: [...identifier.step.nodes, redirect('google', 'Google'), redirect('github', 'GitHub')] },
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
      { type: 'button', name: 'action', value: 'back', label: { key: 'button.back', text: 'Use a different method' }, messages: [] },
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
