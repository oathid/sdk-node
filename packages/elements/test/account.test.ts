import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, ProblemError, StepMismatchError, type Flow, type SessionItem, type Step } from '@oathid/flow';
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

function fakeClient(options: { get?: () => Promise<Flow>; sessions?: SessionItem[] } = {}) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(options.get ?? (async () => settingsFlow()));
  client.theme = vi.fn(async () => ({}));
  client.listSessions = vi.fn(async () => ({ data: options.sessions ?? [], next_cursor: null }));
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
    expect(sections).toEqual(['group:profile', 'group:', 'group:email', 'group:passkey', 'sessions', 'export', 'group:delete', 'group:']);
    const headings = Array.from(el.querySelectorAll('h2')).map((h) => h.textContent?.trim());
    expect(headings).toEqual(['Profile', 'Email address', 'Passkeys', 'Sessions', 'Your data', 'Delete your account']);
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
