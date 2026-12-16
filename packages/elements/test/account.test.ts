import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, ProblemError, StepMismatchError, type DeviceItem, type Flow, type SessionItem, type Step } from '@oathid/flow';
import '../src/index';
import {
  collectValues,
  describeUserAgent,
  hiddenValues,
  resultTextKey,
  stepBlocks,
  stepGroups,
  type OathIDAccountElement,
  type OathIDFlowElement,
} from '../src/index';

const settingsStep = (): Step => ({
  name: 'settings',
  nodes: [
    { type: 'input', name: 'traits.name', input_type: 'text', group: 'profile', label: { key: 'field.name', text: 'Name' }, value: 'Ada' },
    { type: 'input', name: 'state', input_type: 'hidden', value: 's1' },
    { type: 'button', name: 'action', value: 'save_profile', group: 'profile', label: { key: 'button.save', text: 'Save' } },
    { type: 'input', name: 'email', input_type: 'email', group: 'email', label: { key: 'field.new_email', text: 'New email address' }, value: 'ada@example.com' },
    { type: 'button', name: 'action', value: 'change_email', group: 'email', label: { key: 'button.change_email', text: 'Change the email address' } },
    {
      type: 'text',
      name: 'credential.crd_1',
      group: 'passkey',
      text: { key: 'info.credential', text: 'MacBook, added on 1 Dec', context: { name: 'MacBook', created_at: '1 Dec' } },
    },
    { type: 'button', name: 'remove_credential', value: 'crd_1', group: 'passkey', label: { key: 'button.remove', text: 'Remove' } },
    { type: 'input', name: 'traits.nickname', input_type: 'text', group: 'profile', label: { key: 'field.nickname', text: 'Nickname' }, value: 'A' },
    { type: 'text', name: 'delete_info', group: 'delete', text: { key: 'info.delete_account', text: 'You can delete your account and all its data.' } },
    { type: 'button', name: 'action', value: 'delete_account', group: 'delete', label: { key: 'button.delete_account', text: 'Delete the account' } },
    { type: 'button', name: 'action', value: 'done', label: { key: 'button.done', text: 'Done' } },
  ],
  messages: [],
});

const settingsFlow = (extra: Partial<Flow> = {}): Flow => ({
  id: 'flw_set',
  type: 'settings',
  state: 'active',
  csrf_token: 'Y3NyZg',
  client_id: 'cli_sample',
  step: settingsStep(),
  result: null,
  ...extra,
});

const session = (id: string, extra: Partial<SessionItem> = {}): SessionItem => ({
  id,
  current: false,
  created_at: '2026-12-01T08:00:00Z',
  authenticated_at: '2026-12-01T08:00:00Z',
  expires_at: '2026-12-31T08:00:00Z',
  amr: ['hwk', 'user'],
  acr: 'urn:oathid:aal2',
  device: { user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Gecko/20100101 Firefox/140.0', ip_address: '192.0.2.10' },
  ...extra,
});

const device = (id: string, extra: Partial<DeviceItem> = {}): DeviceItem => ({
  id,
  current: false,
  created_at: '2026-11-01T08:00:00Z',
  last_used_at: '2026-12-01T08:00:00Z',
  user_agent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  ...extra,
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('groups of a step', () => {
  it('gives the groups in the order of the first node of each group', () => {
    expect(stepGroups(settingsStep())).toEqual(['profile', 'email', 'passkey', 'delete']);
  });

  it('divides the nodes into blocks, and keeps the nodes without a group at their position', () => {
    const blocks = stepBlocks(settingsStep());
    expect(blocks.map((b) => b.group)).toEqual(['profile', '', 'email', 'passkey', 'delete', '']);
    expect(blocks[0]!.nodes.map((n) => n.name)).toEqual(['traits.name', 'action', 'traits.nickname']);
    expect(blocks[1]!.nodes.map((n) => n.name)).toEqual(['state']);
  });

  it('collects only the inputs of one group, the hidden inputs without a group and the button', () => {
    const step = settingsStep();
    const form = document.createElement('form');
    form.innerHTML = `
      <input name="traits.name" value="Ada Lovelace" />
      <input name="traits.nickname" value="Ada" />
      <input name="email" value="other@example.com" />
      <button name="action" value="save_profile">Save</button>`;
    document.body.append(form);
    const submitter = form.querySelector('button');
    expect(collectValues(step, form, submitter, 'profile')).toEqual({
      'traits.name': 'Ada Lovelace',
      'traits.nickname': 'Ada',
      state: 's1',
      action: 'save_profile',
    });
    /* Without a group, the function reads each input of the step from the form. */
    expect(collectValues(step, form, submitter)).toMatchObject({ email: 'other@example.com' });
    expect(hiddenValues(step, 'passkey')).toEqual({ state: 's1' });
  });
});

describe('result texts', () => {
  it('uses the first key of the chain that exists', () => {
    expect(resultTextKey('settings', { type: 'signed_out', redirect_to: null })).toBe('status.complete.settings.signed_out');
    expect(resultTextKey('logout', { type: 'signed_out', redirect_to: null })).toBe('status.complete.logout.signed_out');
    expect(resultTextKey('recovery', { type: 'signed_out', redirect_to: null })).toBe('status.complete.signed_out');
    expect(resultTextKey('sign_in', { type: 'session' })).toBe('status.complete.session');
    expect(resultTextKey('sign_in', { type: 'future' })).toBe('status.complete.default');
    expect(resultTextKey('sign_in', null)).toBe('status.complete.default');
    expect(resultTextKey('logout', { type: 'signed_out' }, (k) => k === 'status.complete.logout.signed_out')).toBe(
      'status.complete.logout.signed_out',
    );
  });
});

describe('user agent', () => {
  it('finds the browser and the operating system', () => {
    expect(describeUserAgent(session('s').device.user_agent)).toEqual({ browser: 'Firefox', os: 'macOS' });
    expect(describeUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile Safari/604.1')).toEqual({
      browser: 'Safari',
      os: 'iOS',
    });
    expect(describeUserAgent(null)).toEqual({});
  });
});

function fakeClient(options: { get?: () => Promise<Flow>; sessions?: SessionItem[]; devices?: DeviceItem[] | (() => Promise<never>) } = {}) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(options.get ?? (async () => settingsFlow()));
  client.theme = vi.fn(async () => ({}));
  client.listSessions = vi.fn(async () => ({ data: options.sessions ?? [], next_cursor: null }));
  const devices = options.devices;
  client.listDevices = vi.fn(typeof devices === 'function' ? devices : async () => ({ data: devices ?? [], next_cursor: null }));
  return client;
}

async function mount(client: FlowClient, attrs: Record<string, string> = { flow: 'flw_set' }) {
  const el = document.createElement('oathid-account') as OathIDAccountElement;
  el.client = client;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  document.body.append(el);
  return el;
}

describe('<oathid-account>', () => {
  it('shows one section with a heading and one form for each group, and the sessions before the deletion', async () => {
    const el = await mount(fakeClient({ sessions: [session('ses_1', { current: true })] }));
    await vi.waitFor(() => expect(el.querySelector('.oathid-session')).not.toBeNull());
    const sections = Array.from(el.querySelectorAll<HTMLElement>('[data-section]')).map((s) => s.dataset.section);
    expect(sections).toEqual(['group:profile', 'group:', 'group:email', 'group:passkey', 'sessions', 'devices', 'export', 'group:delete', 'group:']);
    const headings = Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Profile', 'Email address', 'Passkeys', 'Sessions', 'Known devices', 'Your data', 'Delete your account']);
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Your account');
    expect(el.querySelector('.oathid-session')?.textContent).toContain('Firefox on macOS');
    expect(el.querySelector('.oathid-session')?.textContent).toContain('This device');
    expect(el.querySelector('.oathid-session button')?.textContent?.trim()).toBe('Sign out');
    expect(el.querySelector('[data-section="export"] button')?.textContent?.trim()).toBe('Download your data');
  });

  it('sends only the inputs of the group of the form', async () => {
    const client = fakeClient();
    const submit = vi.fn(async (_f: Flow, _v: Record<string, unknown>) => settingsFlow());
    client.submit = submit as unknown as FlowClient['submit'];
    const el = await mount(client);
    await vi.waitFor(() => expect(el.querySelector('form[data-group="email"]')).not.toBeNull());
    const form = el.querySelector<HTMLFormElement>('form[data-group="email"]')!;
    form.querySelector<HTMLButtonElement>('button[value="change_email"]')!.click();
    await vi.waitFor(() => expect(submit).toHaveBeenCalled());
    expect(submit.mock.calls[0]![1]).toEqual({ email: 'ada@example.com', state: 's1', action: 'change_email' });
  });

  it('goes to the sign-in page with the client ID and return_to after 401', async () => {
    const assign = vi.fn();
    vi.spyOn(globalThis, 'location', 'get').mockReturnValue({
      href: 'https://login.example.com/account?client_id=cli_sample&flow=flw_old',
      assign,
    } as unknown as Location);
    const problem = new ProblemError({ code: 'unauthenticated', status: 401, title: 'No session.' }, 401);
    const el = await mount(fakeClient({ get: async () => Promise.reject(problem) }), { flow: 'flw_old', 'client-id': 'cli_sample' });
    await vi.waitFor(() => expect(assign).toHaveBeenCalled());
    const target = new URL(assign.mock.calls[0]![0] as string);
    expect(target.pathname).toBe('/sign-in');
    expect(target.searchParams.get('client_id')).toBe('cli_sample');
    expect(target.searchParams.get('return_to')).toBe('https://login.example.com/account?client_id=cli_sample');
    await vi.waitFor(() => expect(el.querySelector('a.oathid-button')?.textContent?.trim()).toBe('Sign in'));
  });

  it('shows the deleted account and no account actions after the result signed_out', async () => {
    const el = await mount(
      fakeClient({ get: async () => settingsFlow({ state: 'completed', step: null, result: { type: 'signed_out', redirect_to: null } }) }),
    );
    await vi.waitFor(() => expect(el.textContent).toContain('Your account is deleted.'));
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Account deleted');
    expect(el.querySelectorAll('button, form')).toHaveLength(0);
  });
});

describe('<oathid-account> after the review', () => {
  it('shows the sessions and the export also for a settings step without groups', async () => {
    const plain: Step = { name: 'settings', nodes: settingsStep().nodes.map(({ group: _g, ...n }) => n), messages: [] };
    const el = await mount(fakeClient({ get: async () => settingsFlow({ step: plain }), sessions: [session('ses_1')] }));
    await vi.waitFor(() => expect(el.querySelector('.oathid-session')).not.toBeNull());
    expect(el.querySelector('[data-section="export"] button')).not.toBeNull();
  });

  it('does not show "The change is saved." after a step_mismatch and a reload', async () => {
    const client = fakeClient();
    client.submit = vi.fn(async () => {
      throw new StepMismatchError({ code: 'step_mismatch', status: 409, title: 'Read the flow again.' }, 409);
    }) as unknown as FlowClient['submit'];
    const el = await mount(client);
    await vi.waitFor(() => expect(el.querySelector('form[data-group="profile"]')).not.toBeNull());
    el.querySelector<HTMLButtonElement>('form[data-group="profile"] button[value="save_profile"]')!.click();
    await vi.waitFor(() => expect((client.get as ReturnType<typeof vi.fn>).mock.calls.length).toBe(2));
    await el.updateComplete;
    expect(el.textContent).not.toContain('The change is saved.');
  });

  it('takes a theme text of the result only for the language of the page', async () => {
    const el = await mount(
      fakeClient({ get: async () => settingsFlow({ state: 'completed', step: null, result: { type: 'redirect', redirect_to: null } }) }),
      { flow: 'flw_set', 'no-redirect': '' },
    );
    el.theme = { texts: { fr: { 'status.complete.settings.redirect': 'Terminé.' } } };
    await el.updateComplete;
    expect(el.textContent).toContain('The step is complete.');
    expect(el.textContent).not.toContain('status.complete.settings.redirect');
  });
});

describe('<oathid-flow> with groups', () => {
  it('keeps the rules of the full step in each group form: a code field makes the recovery code button secondary', async () => {
    const step: Step = {
      name: 'second_factor',
      nodes: [
        { type: 'input', name: 'totp_code', input_type: 'code', group: 'totp', label: { key: 'field.totp_code', text: 'Code' } },
        { type: 'button', name: 'method', value: 'totp', group: 'totp', label: { key: 'button.continue', text: 'Continue' } },
        { type: 'button', name: 'method', value: 'recovery_code', group: 'recovery_code', label: { key: 'button.use_recovery_code', text: 'Use a recovery code' } },
      ],
      messages: [],
    };
    const client = fakeClient({ get: async () => ({ ...settingsFlow(), type: 'sign_in', step }) });
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_set');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelectorAll('form').length).toBe(2));
    const recovery = el.querySelector<HTMLButtonElement>('form[data-group="recovery_code"] button')!;
    expect(recovery.dataset.secondary).toBe('true');
    expect(recovery.className).toContain('oathid-button-secondary');
    expect(el.querySelector('form[data-group="totp"] button')?.className).toContain('oathid-button-primary');
  });

  it('gives each group its own form, without headings', async () => {
    const client = fakeClient({
      get: async () => ({ ...settingsFlow(), type: 'sign_in', step: { ...settingsStep(), name: 'second_factor' } }),
    });
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = client;
    el.setAttribute('flow', 'flw_set');
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelectorAll('form').length).toBe(6));
    expect(el.querySelectorAll('h2')).toHaveLength(0);
    expect(client.listSessions).not.toHaveBeenCalled();
  });
});

describe('<oathid-account> known devices', () => {
  const deviceButton = (el: Element, id: string, action: string) =>
    el.querySelector<HTMLButtonElement>(`[data-device="${id}"] button[data-action="${action}"]`);

  it('shows each device with its browser and system, and "This browser" for the current device', async () => {
    const el = await mount(fakeClient({ devices: [device('dvc_1', { current: true }), device('dvc_2', { user_agent: null })] }));
    await vi.waitFor(() => expect(el.querySelectorAll('[data-device]')).toHaveLength(2));
    const [first, second] = Array.from(el.querySelectorAll<HTMLElement>('[data-device]'));
    expect(first!.querySelector('.oathid-device-name')?.textContent?.trim()).toBe('Chrome on Android');
    expect(first!.textContent).toContain('This browser');
    expect(first!.textContent).toContain('Added: Nov 1, 2026');
    expect(second!.querySelector('.oathid-device-name')?.textContent?.trim()).toBe('Unknown device');
    expect(second!.textContent).not.toContain('This browser');
    expect(deviceButton(el, 'dvc_2', 'revoke')?.getAttribute('aria-describedby')).toBe(second!.querySelector('.oathid-device-name')?.id);
  });

  it('revokes a different device at once, and reads the list again', async () => {
    const client = fakeClient({ devices: [device('dvc_1', { current: true }), device('dvc_2')] });
    const revoke = vi.fn(async (_id: string) => undefined);
    client.revokeDevice = revoke;
    const el = await mount(client);
    await vi.waitFor(() => expect(deviceButton(el, 'dvc_2', 'revoke')).not.toBeNull());
    deviceButton(el, 'dvc_2', 'revoke')!.click();
    await vi.waitFor(() => expect(el.querySelector('[data-section="devices"] [role="status"]')?.textContent?.trim()).toBe('The device is revoked.'));
    expect(revoke.mock.calls).toEqual([['dvc_2']]);
    expect(client.listDevices).toHaveBeenCalledTimes(2);
  });

  it('asks for a confirmation before it revokes the device of this browser, and keeps the session', async () => {
    const client = fakeClient({ devices: [device('dvc_1', { current: true })] });
    const revoke = vi.fn(async (_id: string) => undefined);
    const signOut = vi.fn(async () => undefined);
    client.revokeDevice = revoke;
    client.signOut = signOut;
    const el = await mount(client);
    await vi.waitFor(() => expect(deviceButton(el, 'dvc_1', 'revoke')).not.toBeNull());
    deviceButton(el, 'dvc_1', 'revoke')!.click();
    await vi.waitFor(() => expect(el.querySelector('.oathid-device-confirm-text')).not.toBeNull());
    expect(document.activeElement).toBe(el.querySelector('.oathid-device-confirm-text'));
    expect(el.querySelector('.oathid-device-confirm-text')?.textContent).toContain('You stay signed in.');
    expect(revoke).not.toHaveBeenCalled();

    deviceButton(el, 'dvc_1', 'cancel')!.click();
    await vi.waitFor(() => expect(el.querySelector('.oathid-device-confirm-text')).toBeNull());
    expect(document.activeElement).toBe(deviceButton(el, 'dvc_1', 'revoke'));

    deviceButton(el, 'dvc_1', 'revoke')!.click();
    await vi.waitFor(() => expect(deviceButton(el, 'dvc_1', 'confirm')).not.toBeNull());
    deviceButton(el, 'dvc_1', 'confirm')!.click();
    await vi.waitFor(() =>
      expect(el.querySelector('[data-section="devices"] [role="status"]')?.textContent?.trim()).toBe(
        'This browser is not a known device. You stay signed in.',
      ),
    );
    expect(revoke.mock.calls).toEqual([['dvc_1']]);
    expect(signOut).not.toHaveBeenCalled();
  });

  it('removes a revoked device also when the list does not load again, and shows the two messages', async () => {
    const client = fakeClient({ devices: [device('dvc_1', { current: true }), device('dvc_2')] });
    client.revokeDevice = vi.fn(async (_id: string) => undefined);
    const el = await mount(client);
    await vi.waitFor(() => expect(deviceButton(el, 'dvc_2', 'revoke')).not.toBeNull());
    client.listDevices = vi.fn(async () => Promise.reject(new ProblemError({ code: 'internal', status: 500, title: 'Error.' }, 500)));
    deviceButton(el, 'dvc_2', 'revoke')!.click();
    await vi.waitFor(() => expect(el.querySelector('[data-section="devices"] [role="status"]')?.textContent?.trim()).toBe('The device is revoked.'));
    expect(el.querySelector('[data-section="devices"] [role="alert"]')?.textContent?.trim()).toBe('The list of devices did not load. Try again.');
    expect(Array.from(el.querySelectorAll<HTMLElement>('[data-device]')).map((d) => d.dataset.device)).toEqual(['dvc_1']);
  });

  it('removes a revoked session also when the list does not load again, and shows the two messages', async () => {
    const client = fakeClient({ sessions: [session('ses_1', { current: true }), session('ses_2')] });
    client.revokeSession = vi.fn(async (_id: string) => undefined);
    const el = await mount(client);
    await vi.waitFor(() => expect(el.querySelectorAll('.oathid-session')).toHaveLength(2));
    client.listSessions = vi.fn(async () => Promise.reject(new ProblemError({ code: 'internal', status: 500, title: 'Error.' }, 500)));
    el.querySelector<HTMLButtonElement>('[data-session="ses_2"] button')!.click();
    await vi.waitFor(() => expect(el.querySelector('[data-section="sessions"] [role="status"]')?.textContent?.trim()).toBe('The session is ended.'));
    expect(el.querySelector('[data-section="sessions"] [role="alert"]')?.textContent?.trim()).toBe('The list of sessions did not load. Try again.');
    expect(Array.from(el.querySelectorAll<HTMLElement>('[data-session]')).map((d) => d.dataset.session)).toEqual(['ses_1']);
  });

  it('disables "Show more" while a revoke is in progress', async () => {
    const client = fakeClient();
    client.listDevices = vi.fn(async () => ({ data: [device('dvc_1', { current: true }), device('dvc_2')], next_cursor: 'cur_2' }));
    let finish: () => void = () => undefined;
    client.revokeDevice = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const el = await mount(client);
    const more = () => Array.from(el.querySelectorAll<HTMLButtonElement>('[data-section="devices"] > button')).at(-1)!;
    await vi.waitFor(() => expect(more().textContent?.trim()).toBe('Show more'));
    deviceButton(el, 'dvc_2', 'revoke')!.click();
    await vi.waitFor(() => expect(more().getAttribute('aria-disabled')).toBe('true'));
    more().click();
    expect(client.listDevices).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => expect(more().getAttribute('aria-disabled')).toBe('false'));
  });

  it('shows the error state of the devices section for a 404 of the list', async () => {
    const notFound = new ProblemError({ code: 'not_found', status: 404, title: 'Not found.' }, 404);
    const el = await mount(fakeClient({ sessions: [session('ses_1', { current: true })], devices: async () => Promise.reject(notFound) }));
    await vi.waitFor(() => expect(el.querySelector('[data-section="devices"]')?.getAttribute('data-state')).toBe('error'));
    expect(el.querySelector('[data-section="devices"] [role="alert"]')?.textContent?.trim()).toBe('The list of devices did not load. Try again.');
    expect(el.querySelector('[data-section="devices"] button')?.textContent?.trim()).toBe('Try again');
    expect(el.querySelector('[data-section="export"]')).not.toBeNull();
  });

  it('shows an alert and "Try again" if the list does not load', async () => {
    const failed = new ProblemError({ code: 'internal', status: 500, title: 'Error.' }, 500);
    const el = await mount(fakeClient({ devices: async () => Promise.reject(failed) }));
    await vi.waitFor(() => expect(el.querySelector('[data-section="devices"] [role="alert"]')?.textContent?.trim()).toBe(
      'The list of devices did not load. Try again.',
    ));
    expect(el.querySelector('[data-section="devices"] button')?.textContent?.trim()).toBe('Try again');
  });
});

describe('<oathid-account> without WebAuthn', () => {
  /* happy-dom has no WebAuthn API. */
  const addPasskey = {
    type: 'passkey',
    name: 'passkey',
    group: 'passkey',
    ceremony: 'create',
    mediation: 'optional',
    label: { key: 'button.passkey_create', text: 'Add a passkey' },
    options: { rp: { id: 'localhost', name: 'OathID' }, user: { id: 'dXNlcg', name: 'ada', displayName: 'Ada' }, challenge: 'Yw', pubKeyCredParams: [] },
  } as unknown as Step['nodes'][number];
  const notice = 'This browser cannot use passkeys. You can add a passkey on a different device.';

  it('tells in the passkeys section that this browser cannot use passkeys, also without a passkey', async () => {
    const nodes = settingsStep().nodes.filter((n) => n.group !== 'passkey');
    const at = nodes.findIndex((n) => n.group === 'delete');
    nodes.splice(at, 0, addPasskey);
    const el = await mount(fakeClient({ get: async () => settingsFlow({ step: { name: 'settings', nodes, messages: [] } }) }));
    await vi.waitFor(() => expect(el.querySelector('[data-section="group:passkey"]')).not.toBeNull());
    const section = el.querySelector('[data-section="group:passkey"]')!;
    expect(section.querySelector('h2')?.textContent?.trim()).toBe('Passkeys');
    expect(section.querySelector('.oathid-text')?.textContent?.trim()).toBe(notice);
    expect(section.querySelectorAll('button')).toHaveLength(0);
  });

  it('keeps the messages of the server for the passkey node as texts', async () => {
    const withMessage = { ...addPasskey, messages: [{ key: 'error.x', text: 'The passkey limit is reached.', type: 'error' }] } as Step['nodes'][number];
    const nodes = [...settingsStep().nodes, withMessage];
    const el = await mount(fakeClient({ get: async () => settingsFlow({ step: { name: 'settings', nodes, messages: [] } }) }));
    await vi.waitFor(() => expect(el.querySelector('[data-section="group:passkey"] [role="alert"]')).not.toBeNull());
    const section = el.querySelector('[data-section="group:passkey"]')!;
    expect(section.textContent).toContain(notice);
    expect(section.querySelector('[role="alert"]')?.textContent?.trim()).toBe('The passkey limit is reached.');
  });

  it('shows the notice also in a settings step without groups', async () => {
    const { group: _g, ...plainPasskey } = addPasskey as { group?: string };
    const plain: Step = {
      name: 'settings',
      nodes: [...settingsStep().nodes.map(({ group: _x, ...n }) => n), plainPasskey as Step['nodes'][number]],
      messages: [],
    };
    const el = await mount(fakeClient({ get: async () => settingsFlow({ step: plain }) }));
    await vi.waitFor(() => expect(el.textContent).toContain(notice));
    expect(Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim())).not.toContain('Add a passkey');
  });

  it('keeps the passkeys and their "Remove" buttons, and puts the notice in place of "Add a passkey"', async () => {
    const nodes = [...settingsStep().nodes];
    nodes.splice(nodes.findIndex((n) => n.name === 'remove_credential') + 1, 0, addPasskey);
    const el = await mount(fakeClient({ get: async () => settingsFlow({ step: { name: 'settings', nodes, messages: [] } }) }));
    await vi.waitFor(() => expect(el.querySelector('[data-section="group:passkey"]')).not.toBeNull());
    const section = el.querySelector('[data-section="group:passkey"]')!;
    const texts = Array.from(section.querySelectorAll('.oathid-text')).map((p) => p.textContent?.trim());
    expect(texts).toEqual(['MacBook, added on 1 Dec', notice]);
    expect(Array.from(section.querySelectorAll('button')).map((b) => b.textContent?.trim())).toEqual(['Remove']);
  });
});
