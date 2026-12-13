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
