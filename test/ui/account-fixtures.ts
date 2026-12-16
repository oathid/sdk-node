import type { Page, Route } from '@playwright/test';
import { passwordCreate, passwordStep, settingsTotpEnroll as baseSettingsTotpEnroll, PASSWORD_ERRORS } from './flow-fixtures';
import { ACCOUNT_URL } from './servers';

/*
 * Mocks of the settings flow and the session endpoints for the tests of the account page.
 * The nodes, keys and texts follow the Flow API contract of Preview 2 (the step `settings`).
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

export interface Credential {
  id: string;
  type: 'passkey' | 'security_key' | 'totp' | 'password' | 'connection';
  name: string;
  created_at: string;
  /** The connection of a credential of the type `connection`. */
  connection_id?: string;
}

/** An enabled connection of the tenant with a button (Preview 3). */
export interface Connection {
  id: string;
  name: string;
  provider: string;
}

export interface Consent {
  client_id: string;
  client_name: string;
  scopes: string[];
}

export interface AccountState {
  name: string;
  email: string;
  credentials: Credential[];
  consents: Consent[];
  recoveryCodesLeft: number;
  /** The settings step also has the group `security_key` (oathid/sdk-node#70). */
  securityKeys?: boolean;
  /** The settings step also has the group `password`: the sign_in flow has the method `password` (Preview 3). */
  passwords?: boolean;
  /**
   * The connections of the tenant. The step `settings` also has the group `connection`: the
   * linked accounts (the credentials of the type `connection`) and "Link {name}" for each
   * other connection (Preview 3).
   */
  connections?: Connection[];
}

/** The start URL of a connection in the `settings` flow of these mocks. */
export function linkStartUrl(connectionId: string): string {
  return `${ACCOUNT_URL}/v1/flows/flw_set/connections/${connectionId}`;
}

/* The group `connection` of the step `settings`: each linked account with "Remove", then "Link {name}" for each other connection. */
function connectionNodes(state: AccountState) {
  if (!state.connections) {
    return [];
  }
  const linked = new Set(state.credentials.filter((c) => c.type === 'connection').map((c) => c.connection_id));
  return [
    ...credentialNodes(state, 'connection'),
    ...state.connections
      .filter((c) => !linked.has(c.id))
      .map((c) => ({
        type: 'redirect',
        name: 'link_connection',
        value: c.id,
        group: 'connection',
        url: linkStartUrl(c.id),
        provider: c.provider,
        label: { key: 'button.connection_link', text: `Link ${c.name}`, context: { name: c.name } },
        messages: [],
      })),
  ];
}

/** The password of the mocks of the account page. A different value is an incorrect password. */
export const ACCOUNT_PASSWORD = 'correct-horse-battery-staple';

/* The group `password` of the settings step: the password with "Remove" and "Change the password", or "Set a password". */
function passwordNodes(state: AccountState) {
  if (!state.passwords) {
    return [];
  }
  const button = (value: string, key: string, text: string) => ({ type: 'button', name: 'action', value, group: 'password', label: { key, text }, messages: [] });
  return state.credentials.some((c) => c.type === 'password')
    ? [...credentialNodes(state, 'password'), button('change_password', 'button.password_change', 'Change the password')]
    : [button('set_password', 'button.password_set', 'Set a password')];
}

export function defaultState(): AccountState {
  return {
    name: 'Ada',
    email: 'ada@example.com',
    credentials: [
      { id: 'crd_1', type: 'passkey', name: 'MacBook Pro', created_at: '1 Dec 2026' },
      { id: 'crd_2', type: 'passkey', name: 'Pixel 9', created_at: '5 Dec 2026' },
    ],
    consents: [{ client_id: 'cli_notes', client_name: 'Notes', scopes: ['openid', 'email'] }],
    recoveryCodesLeft: 8,
  };
}

const message = (key: string, text: string, type = 'success', context?: Record<string, unknown>) => ({ key, text, type, ...(context ? { context } : {}) });

function credentialNodes(state: AccountState, type: Credential['type']) {
  return state.credentials
    .filter((c) => c.type === type)
    .flatMap((c) => [
      {
        type: 'text',
        name: `credential.${c.id}`,
        group: type,
        text: {
          key: 'info.credential',
          text: `${c.name}, added on ${c.created_at}`,
          context: { credential_id: c.id, type, name: c.name, created_at: c.created_at, last_used_at: null },
        },
        messages: [],
      },
      {
        type: 'button',
        name: 'remove_credential',
        value: c.id,
        group: type,
        label: { key: 'button.remove', text: 'Remove' },
        messages: [],
      },
    ]);
}

/** The step `settings` of the settings flow. */
export function settingsFlow(state: AccountState = defaultState(), messages: unknown[] = []) {
  return {
    id: 'flw_set',
    type: 'settings',
    mode: 'browser',
    state: 'active',
    locale: 'en',
    csrf_token: 'Y3NyZi1zZXQ',
    client_id: 'cli_sample',
    return_to: null,
    step: {
      name: 'settings',
      nodes: [
        {
          type: 'input',
          name: 'traits.name',
          input_type: 'text',
          group: 'profile',
          value: state.name,
          label: { key: 'field.name', text: 'Name' },
          attributes: { autocomplete: 'name' },
          messages: [],
        },
        { type: 'button', name: 'action', value: 'save_profile', group: 'profile', label: { key: 'button.save', text: 'Save' }, messages: [] },
        {
          type: 'input',
          name: 'email',
          input_type: 'email',
          group: 'email',
          value: state.email,
          label: { key: 'field.new_email', text: 'New email address' },
          messages: [],
        },
        {
          type: 'button',
          name: 'action',
          value: 'change_email',
          group: 'email',
          label: { key: 'button.change_email', text: 'Change the email address' },
          messages: [],
        },
        ...credentialNodes(state, 'passkey'),
        {
          type: 'passkey',
          name: 'passkey',
          group: 'passkey',
          ceremony: 'create',
          mediation: 'optional',
          label: { key: 'button.passkey_create', text: 'Add a passkey' },
          options: {
            rp: { id: 'localhost', name: 'OathID' },
            user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'Ada' },
            challenge: 'c2V0dGluZ3M',
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
            authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
          },
          messages: [],
        },
        ...(state.securityKeys
          ? [
              ...credentialNodes(state, 'security_key'),
              {
                type: 'passkey',
                name: 'security_key',
                group: 'security_key',
                ceremony: 'create',
                mediation: 'optional',
                label: { key: 'button.security_key_create', text: 'Add a security key' },
                options: {
                  rp: { id: 'localhost', name: 'OathID' },
                  user: { id: 'dXNlcg', name: 'ada@example.com', displayName: 'Ada' },
                  challenge: 'c2VjdXJpdHlrZXk',
                  pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
                  authenticatorSelection: { residentKey: 'discouraged', userVerification: 'preferred' },
                },
                messages: [],
              },
            ]
          : []),
        ...credentialNodes(state, 'totp'),
        { type: 'button', name: 'action', value: 'add_totp', group: 'totp', label: { key: 'button.totp_add', text: 'Add an authenticator app' }, messages: [] },
        {
          type: 'text',
          name: 'recovery_codes_left',
          group: 'recovery_codes',
          text: { key: 'info.recovery_codes_left', text: `${state.recoveryCodesLeft} recovery codes are left.`, context: { count: state.recoveryCodesLeft } },
          messages: [],
        },
        {
          type: 'button',
          name: 'action',
          value: 'new_recovery_codes',
          group: 'recovery_codes',
          label: { key: 'button.recovery_codes_new', text: 'Make new recovery codes' },
          messages: [],
        },
        ...passwordNodes(state),
        ...connectionNodes(state),
        ...state.consents.flatMap((c) => [
          {
            type: 'text',
            name: `consent.${c.client_id}`,
            group: 'consent',
            text: {
              key: 'info.consent',
              text: `${c.client_name} has access to: ${c.scopes.join(', ')}`,
              context: { client_id: c.client_id, client_name: c.client_name, scopes: c.scopes },
            },
            messages: [],
          },
          { type: 'button', name: 'revoke_consent', value: c.client_id, group: 'consent', label: { key: 'button.revoke', text: 'Revoke' }, messages: [] },
        ]),
        {
          type: 'text',
          name: 'delete_info',
          group: 'delete',
          text: { key: 'info.delete_account', text: 'You can delete your account and all its data.' },
          messages: [],
        },
        {
          type: 'button',
          name: 'action',
          value: 'delete_account',
          group: 'delete',
          label: { key: 'button.delete_account', text: 'Delete the account' },
          messages: [],
        },
        { type: 'button', name: 'action', value: 'done', label: { key: 'button.done', text: 'Done' }, messages: [] },
      ],
      messages,
    },
    result: null,
  };
}

/** The TOTP enrollment step of the settings flow, in the flow of these mocks. */
export function settingsTotpEnroll() {
  return { ...baseSettingsTotpEnroll(), id: 'flw_set', csrf_token: 'Y3NyZi1zZXQ', client_id: 'cli_sample' };
}

/** The deletion confirmation step of the settings flow. */
export function deleteAccountStep(withError = false) {
  return {
    id: 'flw_set',
    type: 'settings',
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi1zZXQ',
    client_id: 'cli_sample',
    step: {
      name: 'delete_account',
      nodes: [
        {
          type: 'text',
          name: 'delete_warning',
          text: { key: 'info.delete_warning', text: 'OathID deletes your account and all its data. You cannot undo this.', type: 'info' },
          messages: [],
        },
        {
          type: 'input',
          name: 'confirm',
          input_type: 'checkbox',
          required: true,
          label: { key: 'field.confirm_delete', text: 'I want to delete my account' },
          messages: withError ? [message('error.confirm_required', 'Select the box to confirm.', 'error')] : [],
        },
        { type: 'button', name: 'action', value: 'delete', label: { key: 'button.delete', text: 'Delete' }, messages: [] },
        { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' }, messages: [] },
      ],
      messages: [],
    },
    result: null,
  };
}

/** The flow after the deletion: the result `signed_out`. */
export function accountDeleted() {
  return { id: 'flw_set', type: 'settings', state: 'completed', client_id: 'cli_sample', step: null, result: { type: 'signed_out', redirect_to: null } };
}

const DESKTOP_FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0';
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36';
const WINDOWS_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0';

/** A list of sessions. The first is the current session. */
export function sessionItems(count: number) {
  const agents = [DESKTOP_FIREFOX, ANDROID_CHROME, WINDOWS_EDGE, null];
  return Array.from({ length: count }, (_, i) => ({
    id: `ses_${i + 1}`,
    current: i === 0,
    created_at: `2026-12-0${i + 1}T08:00:00Z`,
    authenticated_at: `2026-12-0${i + 1}T08:00:00Z`,
    expires_at: '2026-12-31T08:00:00Z',
    amr: i === 1 ? ['otp'] : ['hwk', 'user'],
    acr: i === 1 ? 'urn:oathid:aal1' : 'urn:oathid:aal2',
    device: { user_agent: agents[i % agents.length], ip_address: i === 3 ? null : `192.0.2.${10 + i}` },
  }));
}

/** A list of known devices (GET /v1/devices). The first is the device of this browser. */
export function deviceItems(count: number) {
  const agents = [ANDROID_CHROME, DESKTOP_FIREFOX, WINDOWS_EDGE, null];
  return Array.from({ length: count }, (_, i) => ({
    id: `dvc_${i + 1}`,
    current: i === 0,
    created_at: `2026-11-0${(i % 9) + 1}T08:00:00Z`,
    last_used_at: `2026-12-0${(i % 9) + 1}T08:00:00Z`,
    user_agent: agents[i % agents.length] ?? null,
  }));
}

export interface Recorded {
  submits: Array<{ step: string; values: Record<string, unknown> }>;
  revoked: Array<{ id: string; csrf: string | null }>;
  /** The DELETE requests of /v1/devices/{device_id}. */
  revokedDevices: Array<{ id: string; csrf: string | null }>;
  signOuts: Array<{ csrf: string | null }>;
  starts: unknown[];
  exports: number;
  /** The connection IDs of the start URLs of "Link {name}" that the page opened. */
  links: string[];
  /** The start URLs of the step `step_up` that the page opened: the flow and the connection. */
  stepUpStarts: Array<{ flow: string; connection: string }>;
}

export interface AccountMockOptions {
  state?: AccountState;
  /** The flow that `GET /v1/flows/{id}` returns first. The default is the step `settings`. */
  flow?: unknown;
  /** The sessions of `GET /v1/sessions`. */
  sessions?: ReturnType<typeof sessionItems>;
  /** The page size of `GET /v1/sessions`. */
  pageSize?: number;
  /** The known devices of `GET /v1/devices`. The default is three devices. */
  devices?: ReturnType<typeof deviceItems>;
  /** The page size of `GET /v1/devices`. */
  devicePageSize?: number;
  /** `GET /v1/devices` returns this status with a problem, for example 500. */
  devicesStatus?: number;
  /** `POST /v1/flows` returns 401 (no session). */
  unauthenticated?: boolean;
  /** `GET /v1/session/export` returns 403 `reauthentication_required` until a step_up flow completes. */
  exportNeedsStepUp?: boolean;
  /** "Set a password" and "Change the password" go to the step `step_up` of the settings flow first (no recent sign-in). */
  passwordNeedsStepUp?: boolean;
  /** The start URL of "Link {name}" goes to the step `step_up` of the `settings` flow first (no recent sign-in). */
  linkNeedsStepUp?: boolean;
  /** The removal of a credential goes to the step `step_up` first. After the step-up, the mock removes the credential. */
  removeNeedsStepUp?: boolean;
  /** The result of the link: `linked` (default), or `linked_other` (the provider account belongs to a different identity). */
  linkResult?: 'linked' | 'linked_other';
  /** Each removal gets the step message `error.last_method`. */
  lastMethod?: boolean;
  /**
   * The OIDC connections of the identity. The step `step_up` of the `settings` flow and of
   * the `step_up` flow has a redirect node for each. Its start URL goes to the provider of
   * the mock. The callback sends the browser back to the UI path of the flow, as OathID does
   * (Preview 3, server release 0.29.0).
   */
  stepUpConnections?: Connection[];
  /**
   * The result of the step-up at the provider: `ok` (default), or `failed` (the step
   * `step_up` gets `error.connection_failed`). The mock reads it at each callback, thus a
   * test can change it between two attempts.
   */
  stepUpConnectionResult?: 'ok' | 'failed';
}

/** The start URL of a connection in a flow of these mocks: `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`. */
export function connectionStartUrl(flowId: string, connectionId: string): string {
  return `${ACCOUNT_URL}/v1/flows/${flowId}/connections/${connectionId}`;
}

/**
 * The contents of the step `step_up`. `connections`: one redirect node `connection` in the
 * group `connection` for each OIDC connection of the identity (Preview 3, server release
 * 0.29.0). `totp`: the code from the authenticator app (default true). `messages`: the step
 * messages, for example `error.connection_failed` after a return from the provider.
 */
export interface StepUpOptions {
  connections?: Connection[];
  totp?: boolean;
  messages?: unknown[];
}

/* The nodes of the step `step_up`, in the sequence of the server: the intro, the methods of the identity, the connections, and the button cancel. */
function stepUpNodes(flowId: string, { connections = [], totp = true }: StepUpOptions, password = false) {
  return [
    { type: 'text', name: 'step_up_intro', text: { key: 'info.step_up', text: 'Confirm that it is you to continue.', type: 'info' }, messages: [] },
    ...(totp
      ? [
          {
            type: 'input',
            name: 'totp_code',
            input_type: 'code',
            group: 'totp',
            required: true,
            label: { key: 'field.totp_code', text: 'Code from the authenticator app' },
            messages: [],
          },
          { type: 'button', name: 'method', value: 'totp', group: 'totp', label: { key: 'button.continue', text: 'Continue' }, messages: [] },
        ]
      : []),
    ...(password
      ? [{ type: 'button', name: 'method', value: 'password', group: 'password', label: { key: 'button.password', text: 'Sign in with a password' }, messages: [] }]
      : []),
    /* A redirect node has no member messages (the schema of the node). */
    ...connections.map((c) => ({
      type: 'redirect',
      name: 'connection',
      value: c.id,
      group: 'connection',
      url: connectionStartUrl(flowId, c.id),
      provider: c.provider,
      label: { key: 'button.connection', text: `Continue with ${c.name}`, context: { name: c.name } },
    })),
    { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.back_to_app', text: 'Back to the app' }, messages: [] },
  ];
}

/** The step `step_up` of the `settings` flow: a code from the authenticator app or the password (record 0032, item 51), and the connections. */
export function settingsStepUp(options: StepUpOptions = {}) {
  const flow = stepUpFlow(options);
  return {
    ...flow,
    id: 'flw_set',
    type: 'settings',
    csrf_token: 'Y3NyZi1zZXQ',
    step: { ...flow.step, nodes: stepUpNodes('flw_set', options, true) },
  };
}

/** The step `step_up` of a step_up flow: a code from the authenticator app, and the connections. */
export function stepUpFlow(options: StepUpOptions = {}) {
  return {
    id: 'flw_up',
    type: 'step_up',
    mode: 'browser',
    state: 'active',
    csrf_token: 'Y3NyZi11cA',
    client_id: 'cli_sample',
    step: {
      name: 'step_up',
      nodes: stepUpNodes('flw_up', options),
      messages: options.messages ?? [],
    },
    result: null,
  };
}

/* The provider of the step-up through a connection. It is not real: its host is in the reserved domain "example" (RFC 2606). */
const PROVIDER = 'https://idp.example';

/* A page that replaces its location with a URL, as a 303 does. WebKit cannot fulfill a request with a redirect status. */
const replaceWith = (url: string) => ({
  status: 200,
  contentType: 'text/html',
  body: `<!doctype html><html lang="en"><title>Redirect</title><script>location.replace(${JSON.stringify(url)})</script></html>`,
});

/* The name of the step of a flow of these mocks, or undefined. */
function stepName(flow: unknown): string | undefined {
  return (flow as { step?: { name?: string } | null } | null)?.step?.name;
}

const notFound = () => ({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ status: 404, code: 'not_found', title: 'Not found.' }) });

/** The message `error.connection_failed` of a connection. */
export function connectionFailed(name: string) {
  return message('error.connection_failed', `The sign-in with ${name} did not complete. Try again or use a different method.`, 'error', { name });
}

/**
 * Mock the settings flow and the session endpoints. The mock changes the state as the
 * server does, and records the requests.
 */
export async function mockAccountApi(page: Page, options: AccountMockOptions = {}): Promise<Recorded> {
  const state = options.state ?? defaultState();
  let sessions = options.sessions ?? sessionItems(3);
  const pageSize = options.pageSize ?? 20;
  let devices = options.devices ?? deviceItems(3);
  const devicePageSize = options.devicePageSize ?? 20;
  let current: unknown = options.flow ?? settingsFlow(state);
  const recorded: Recorded = { submits: [], revoked: [], revokedDevices: [], signOuts: [], starts: [], exports: 0, links: [], stepUpStarts: [] };
  /* The step-up of the `settings` flow is done (linkNeedsStepUp and removeNeedsStepUp). */
  let settingsSteppedUp = false;
  /* The credential of a removal that waits for the step-up. */
  let pendingRemoval: string | null = null;
  let steppedUp = !options.exportNeedsStepUp;
  let stepUpReturn: string | null = null;
  const stepUpConnections = options.stepUpConnections ?? [];
  /* The step `step_up` of the `settings` flow, with the connections of the identity. */
  const settingsStepUpStep = (messages: unknown[] = []) => settingsStepUp({ connections: stepUpConnections, messages });
  /* The state of the step_up flow `flw_up`. */
  let stepUpCurrent: unknown = stepUpFlow({ connections: stepUpConnections });
  /* As the server: after the step-up of the `settings` flow, OathID applies the pending change. */
  const afterSettingsStepUp = () => {
    settingsSteppedUp = true;
    if (!pendingRemoval) {
      return settingsFlow(state);
    }
    const removed = pendingRemoval;
    pendingRemoval = null;
    state.credentials = state.credentials.filter((c) => c.id !== removed);
    return settingsFlow(state, [message('success.credential_removed', 'The credential is removed.')]);
  };
  /* The `step_up` flow is completed: the result sends the browser to the `return_to` of its start. */
  const stepUpCompleted = () => {
    steppedUp = true;
    return { id: 'flw_up', type: 'step_up', state: 'completed', step: null, result: { type: 'session', redirect_to: stepUpReturn } };
  };

  await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
  await page.route(/\/v1\/flows(\?.*)?$/, (route) => {
    const start = route.request().postDataJSON() as { type?: string; return_to?: string };
    recorded.starts.push(start);
    if (start.type === 'step_up') {
      stepUpReturn = start.return_to ?? null;
      stepUpCurrent = stepUpFlow({ connections: stepUpConnections });
      return route.fulfill(json(stepUpCurrent, 201));
    }
    if (options.unauthenticated) {
      return route.fulfill({
        status: 401,
        contentType: 'application/problem+json',
        body: JSON.stringify({ type: 'about:blank', title: 'You are not signed in.', status: 401, code: 'unauthenticated' }),
      });
    }
    return route.fulfill(json(current, 201));
  });
  await page.route(/\/v1\/flows\/[^/]+$/, (route) =>
    route.fulfill(json(route.request().url().endsWith('/flw_up') ? stepUpCurrent : current)),
  );
  await page.route('**/v1/flows/*/submit', (route) => {
    const body = route.request().postDataJSON() as { step: string; values: Record<string, unknown> };
    recorded.submits.push(body);
    const v = body.values;
    let next: unknown;
    const settingsFlowSubmit = route.request().url().includes('/flw_set/');
    const fail = (flow: unknown) => {
      current = flow;
      return route.fulfill(json(flow, 400));
    };
    if (settingsFlowSubmit && body.step === 'step_up') {
      next = v.method === 'password' ? passwordStep({ id: 'flw_set', type: 'settings' }) : afterSettingsStepUp();
    } else if (settingsFlowSubmit && body.step === 'password') {
      if (v.action === 'back') {
        next = settingsStepUpStep();
      } else if (v.password !== ACCOUNT_PASSWORD) {
        return fail(
          passwordStep({ id: 'flw_set', type: 'settings', messages: [message('error.password_invalid', 'The identifier or the password is not correct.', 'error')] }),
        );
      } else {
        next = passwordCreate({ id: 'flw_set', type: 'settings' });
      }
    } else if (settingsFlowSubmit && body.step === 'password_create') {
      if (v.action === 'cancel') {
        next = settingsFlow(state);
      } else if (String(v.password ?? '').length < 15) {
        return fail(passwordCreate({ id: 'flw_set', type: 'settings', errors: [PASSWORD_ERRORS.length] }));
      } else {
        state.credentials = state.credentials.filter((c) => c.type !== 'password');
        state.credentials.push({ id: 'crd_pw', type: 'password', name: 'Password', created_at: '15 Dec 2026' });
        next = settingsFlow(state, [message('success.password_saved', 'The password is saved.')]);
      }
    } else if (body.step === 'step_up') {
      stepUpCurrent = stepUpCompleted();
      return route.fulfill(json(stepUpCurrent));
    }
    if (body.step === 'settings') {
      if (v.action === 'save_profile') {
        state.name = String(v['traits.name'] ?? '');
        next = settingsFlow(state, [message('success.profile_saved', 'The profile is saved.')]);
      } else if (v.passkey) {
        state.credentials.push({ id: 'crd_new', type: 'passkey', name: 'New passkey', created_at: '14 Dec 2026' });
        next = settingsFlow(state, [message('success.credential_added', 'The credential is added.')]);
      } else if (typeof v.remove_credential === 'string' && options.lastMethod) {
        return fail(settingsFlow(state, [message('error.last_method', 'You cannot remove your last sign-in method.', 'error')]));
      } else if (typeof v.remove_credential === 'string' && options.removeNeedsStepUp && !settingsSteppedUp) {
        pendingRemoval = v.remove_credential;
        next = settingsStepUpStep();
      } else if (typeof v.remove_credential === 'string') {
        state.credentials = state.credentials.filter((c) => c.id !== v.remove_credential);
        next = settingsFlow(state, [message('success.credential_removed', 'The credential is removed.')]);
      } else if (typeof v.revoke_consent === 'string') {
        state.consents = state.consents.filter((c) => c.client_id !== v.revoke_consent);
        next = settingsFlow(state, [message('success.consent_revoked', 'The consent is revoked.')]);
      } else if (v.action === 'set_password' || v.action === 'change_password') {
        next = options.passwordNeedsStepUp ? settingsStepUpStep() : passwordCreate({ id: 'flw_set', type: 'settings' });
      } else if (v.action === 'add_totp') {
        next = settingsTotpEnroll();
      } else if (v.action === 'delete_account') {
        next = deleteAccountStep();
      } else {
        next = settingsFlow(state);
      }
    } else if (body.step === 'totp_enroll') {
      if (v.action === 'submit') {
        state.credentials.push({ id: 'crd_totp', type: 'totp', name: 'Authenticator app', created_at: '14 Dec 2026' });
        next = settingsFlow(state, [message('success.credential_added', 'The credential is added.')]);
      } else {
        next = settingsFlow(state);
      }
    } else if (body.step === 'delete_account') {
      if (v.action === 'cancel') {
        next = settingsFlow(state);
      } else if (v.confirm === true && v.action === 'delete') {
        next = accountDeleted();
      } else {
        next = deleteAccountStep(true);
        current = next;
        return route.fulfill(json(next, 400));
      }
    }
    current = next;
    return route.fulfill(json(next));
  });
  /*
   * The start URL of "Link {name}", a top-level GET. As the server (record 0032, item 30): the
   * flow goes to the step `step_up` without a recent sign-in, else the mock links the
   * connection. Then the server sends the browser back to the account page with the flow
   * (303). The WebKit of Playwright cannot fulfill a request with a redirect status. Thus
   * the mock gives a page that replaces its location with the account page.
   */
  await page.route(/\/v1\/flows\/flw_set\/connections\/[^/?]+$/, (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    if (stepName(current) === 'step_up') {
      /* The flow is at the step step_up: the start URL of a connection of the step-up. */
      return startStepUp(route, 'flw_set', id);
    }
    recorded.links.push(id);
    const connection = state.connections?.find((c) => c.id === id);
    if (!connection) {
      return route.fulfill(notFound());
    }
    const name = { name: connection.name };
    if (options.linkNeedsStepUp && !settingsSteppedUp) {
      current = settingsStepUpStep();
    } else if (options.linkResult === 'linked_other') {
      current = settingsFlow(state, [message('error.connection_linked_other', `This ${connection.name} account belongs to a different account.`, 'error', name)]);
    } else {
      state.credentials.push({ id: `crd_${id}`, type: 'connection', connection_id: id, name: connection.name, created_at: '2026-12-15T12:00:00Z' });
      current = settingsFlow(state, [message('success.connection_linked', `${connection.name} is linked.`, 'success', name)]);
    }
    const back = JSON.stringify(`${ACCOUNT_URL}/account?flow=flw_set`);
    return route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><title>Provider</title><script>location.replace(${back})</script>` });
  });
  /*
   * The step-up through a connection (Preview 3, server release 0.29.0). The start URL of a
   * redirect node of the step `step_up` sends the browser to the provider. A connection that
   * is not a connection of the identity gives 404, as the server. The provider page has a link
   * to the callback. The callback gives the result of the step-up to the flow, and sends the
   * browser to the UI path of the flow: `/account?flow=` or `/step-up?flow=`.
   */
  function startStepUp(route: Route, flowId: string, connectionId: string) {
    if (!stepUpConnections.some((c) => c.id === connectionId)) {
      return route.fulfill(notFound());
    }
    recorded.stepUpStarts.push({ flow: flowId, connection: connectionId });
    const query = new URLSearchParams({ connection: connectionId, state: flowId, max_age: '0' });
    return route.fulfill(replaceWith(`${PROVIDER}/authorize?${query}`));
  }
  await page.route(/\/v1\/flows\/flw_up\/connections\/[^/?]+$/, (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    return stepName(stepUpCurrent) === 'step_up' ? startStepUp(route, 'flw_up', id) : route.fulfill(notFound());
  });
  await page.route(`${PROVIDER}/**`, (route) => {
    const params = new URL(route.request().url()).searchParams;
    const callback = `${ACCOUNT_URL}/v1/connections/${params.get('connection')}/callback?code=abc&state=${params.get('state')}`;
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><title>Provider</title><main><h1>Provider</h1><a href="${callback.replace(/&/g, '&amp;')}">Approve</a></main></html>`,
    });
  });
  /* As the server: the state must name a flow at the step step_up, else the callback gives 404. */
  await page.route('**/v1/connections/*/callback**', (route) => {
    const url = new URL(route.request().url());
    const id = decodeURIComponent(url.pathname.split('/').at(-2) ?? '');
    const connection = stepUpConnections.find((c) => c.id === id);
    const state = url.searchParams.get('state');
    const ok = options.stepUpConnectionResult !== 'failed';
    if (connection && state === 'flw_up' && stepName(stepUpCurrent) === 'step_up') {
      stepUpCurrent = ok ? stepUpCompleted() : stepUpFlow({ connections: stepUpConnections, messages: [connectionFailed(connection.name)] });
      return route.fulfill(replaceWith(`${ACCOUNT_URL}/step-up?flow=flw_up`));
    }
    if (connection && state === 'flw_set' && stepName(current) === 'step_up') {
      current = ok ? afterSettingsStepUp() : settingsStepUpStep([connectionFailed(connection.name)]);
      return route.fulfill(replaceWith(`${ACCOUNT_URL}/account?flow=flw_set`));
    }
    return route.fulfill(notFound());
  });
  await page.route(/\/v1\/sessions(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    const start = Number(url.searchParams.get('cursor') ?? '0');
    const size = Number(url.searchParams.get('limit') ?? pageSize);
    const data = sessions.slice(start, start + size);
    const nextCursor = start + size < sessions.length ? String(start + size) : null;
    return route.fulfill(json({ data, next_cursor: nextCursor }));
  });
  await page.route(/\/v1\/sessions\/[^/?]+$/, async (route: Route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    recorded.revoked.push({ id, csrf: await route.request().headerValue('x-oathid-csrf') });
    if (!sessions.some((s) => s.id === id)) {
      return route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ status: 404, code: 'not_found', title: 'Not found.' }) });
    }
    sessions = sessions.filter((s) => s.id !== id);
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route(/\/v1\/devices(\?.*)?$/, (route) => {
    if (options.devicesStatus) {
      const status = options.devicesStatus;
      const code = status === 404 ? 'not_found' : 'internal';
      return route.fulfill({ status, contentType: 'application/problem+json', body: JSON.stringify({ status, code, title: 'Error.' }) });
    }
    const url = new URL(route.request().url());
    const start = Number(url.searchParams.get('cursor') ?? '0');
    const size = Number(url.searchParams.get('limit') ?? devicePageSize);
    const data = devices.slice(start, start + size);
    const nextCursor = start + size < devices.length ? String(start + size) : null;
    return route.fulfill(json({ data, next_cursor: nextCursor }));
  });
  /* As the server: an unknown or revoked device gives 404. */
  await page.route(/\/v1\/devices\/[^/?]+$/, async (route: Route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '');
    recorded.revokedDevices.push({ id, csrf: await route.request().headerValue('x-oathid-csrf') });
    if (!devices.some((d) => d.id === id)) {
      return route.fulfill({ status: 404, contentType: 'application/problem+json', body: JSON.stringify({ status: 404, code: 'not_found', title: 'Not found.' }) });
    }
    devices = devices.filter((d) => d.id !== id);
    return route.fulfill({ status: 204, body: '' });
  });
  await page.route(/\/v1\/session\/export$/, (route) => {
    recorded.exports++;
    if (!steppedUp) {
      return route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        body: JSON.stringify({ status: 403, code: 'reauthentication_required', title: 'Sign in again.', max_age: 300 }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Content-Disposition': 'attachment; filename="oathid-export.json"' },
      body: JSON.stringify({ traits: { name: state.name } }),
    });
  });
  await page.route(/\/v1\/session$/, async (route: Route) => {
    if (route.request().method() === 'DELETE') {
      recorded.signOuts.push({ csrf: await route.request().headerValue('x-oathid-csrf') });
      return route.fulfill({ status: 204, body: '' });
    }
    return route.fulfill(json({ id: 'ses_1', identity: { id: 'idn_1' }, amr: ['hwk', 'user'], acr: 'urn:oathid:aal2', csrf_token: 'c2Vzc2lvbi1jc3Jm' }));
  });
  return recorded;
}
