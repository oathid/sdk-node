import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, type Flow, type Message, type Step } from '@oathid/flow';
import '../src/index';
import { connectionAutoOpenUrl, type OathIDAccountElement, type OathIDFlowElement } from '../src/index';

/*
 * The connections in the step `step_up` (oathid/sdk-node#108, server release 0.29.0). The
 * step has one redirect node `connection` in the group `connection` for each OIDC connection
 * of the identity. The account page (the `settings` flow) and the step-up screen (the
 * `step_up` flow) show these nodes as provider links. The screen never opens a provider
 * without a click in this step. After the provider, OathID sends the browser back to the
 * screen, and the screen reads the flow again.
 */

const startUrl = (flowId: string, connection: string) => `https://login.example.com/v1/flows/${flowId}/connections/${connection}`;

const redirect = (flowId: string, connection: string, name: string, extra: Record<string, unknown> = {}) => ({
  type: 'redirect',
  name: 'connection',
  value: connection,
  group: 'connection',
  url: startUrl(flowId, connection),
  provider: 'oidc',
  label: { key: 'button.connection', text: `Continue with ${name}`, context: { name } },
  ...extra,
});

const intro = { type: 'text', name: 'step_up_intro', text: { key: 'info.step_up', text: 'Confirm that it is you to continue.', type: 'info' } };
const emailButton = { type: 'button', name: 'method', value: 'email_code', group: 'email', label: { key: 'button.email_code', text: 'Email me a code' } };
const totpNodes = [
  { type: 'input', name: 'totp_code', input_type: 'code', group: 'totp', required: true, label: { key: 'field.totp_code', text: 'Code from the authenticator app' } },
  { type: 'button', name: 'method', value: 'totp', group: 'totp', label: { key: 'button.continue', text: 'Continue' } },
];
const cancel = { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.back_to_app', text: 'Back to the app' } };

/* The step `step_up` as the server makes it: the intro, the methods of the identity in their groups, the connections, and the cancel button. */
function stepUpStep(flowId: string, options: { methods?: unknown[]; connections?: unknown[]; messages?: Message[] } = {}): Step {
  return {
    name: 'step_up',
    nodes: [intro, ...(options.methods ?? [emailButton]), ...(options.connections ?? [redirect(flowId, 'con_acme', 'Acme SSO')]), cancel],
    messages: options.messages ?? [],
  } as Step;
}

const flowOf = (type: 'step_up' | 'settings', step: Step | null, extra: Partial<Flow> = {}): Flow =>
  ({
    id: type === 'step_up' ? 'flw_up' : 'flw_set',
    type,
    mode: 'browser',
    state: 'active',
    csrf_token: 'c',
    client_id: 'cli_sample',
    locale: 'en',
    step,
    result: null,
    ...extra,
  }) as Flow;

const failed: Message = {
  key: 'error.connection_failed',
  text: 'The sign-in with Acme SSO did not complete. Try again or use a different method.',
  type: 'error',
  context: { name: 'Acme SSO' },
};

function fakeClient(first: Flow, next: Flow[] = []) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(async () => first);
  client.theme = vi.fn(async () => ({}));
  client.listSessions = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
  client.listDevices = vi.fn(async () => ({ data: [], next_cursor: null })) as never;
  const queue = [...next];
  client.submit = vi.fn(async () => queue.shift() ?? first) as unknown as FlowClient['submit'];
  return client;
}

/* Add a screen to the page. `location.assign` is a spy, thus the test sees each automatic open. */
async function mount<T extends OathIDFlowElement>(tag: 'oathid-step-up' | 'oathid-account', client: FlowClient, flowId: string) {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, href: `http://localhost/x?flow=${flowId}`, assign });
  const el = document.createElement(tag) as T;
  el.client = client;
  el.setAttribute('flow', flowId);
  document.body.append(el);
  /* The step shows its forms. A completed flow shows its status. */
  await vi.waitFor(() => expect(el.querySelector('form, .oathid-message-success')).not.toBeNull());
  await el.updateComplete;
  return { el, assign };
}

const group = (el: Element) => el.querySelector<HTMLElement>('[data-section="group:connection"]');
const links = (el: Element) => Array.from(group(el)?.querySelectorAll<HTMLAnchorElement>('.oathid-providers[role="group"] a.oathid-redirect') ?? []);
const wait = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the rule for the automatic open in the step step_up', () => {
  it('gives no URL for the step step_up, also with one safe redirect node and after each submitted step', () => {
    for (const type of ['step_up', 'settings'] as const) {
      const id = type === 'step_up' ? 'flw_up' : 'flw_set';
      const flow = flowOf(type, stepUpStep(id));
      for (const submitted of [undefined, 'identifier', 'step_up', 'settings', 'connection']) {
        expect(connectionAutoOpenUrl(submitted, flow), `${type} after ${submitted}`).toBeUndefined();
      }
    }
  });
});

describe('<oathid-step-up>: the connections of the identity', () => {
  it('shows the redirect nodes as one group of provider links in the group connection', async () => {
    const step = stepUpStep('flw_up', { connections: [redirect('flw_up', 'con_acme', 'Acme SSO'), redirect('flw_up', 'con_corp', 'Corp IdP')] });
    const { el } = await mount('oathid-step-up', fakeClient(flowOf('step_up', step)), 'flw_up');
    const shown = links(el);
    expect(shown.map((a) => a.textContent!.trim())).toEqual(['Continue with Acme SSO', 'Continue with Corp IdP']);
    expect(shown.map((a) => a.href)).toEqual([startUrl('flw_up', 'con_acme'), startUrl('flw_up', 'con_corp')]);
    expect(shown[0]!.dataset.connection).toBe('con_acme');
    expect(shown[0]!.dataset.provider).toBe('oidc');
    expect(group(el)!.querySelectorAll('[role="group"]')).toHaveLength(1);
    /* The email code is a method of the step: it stays the primary action, and the links are secondary. */
    expect(group(el)!.querySelector('.oathid-providers')!.getAttribute('data-primary')).toBe('false');
    expect(el.querySelector('button[value="email_code"]')!.className).toContain('oathid-button-primary');
    /* The links are not values of a submit. */
    expect(group(el)!.querySelector('button')).toBeNull();
  });

  it('keeps the links secondary next to a TOTP code field', async () => {
    const { el } = await mount('oathid-step-up', fakeClient(flowOf('step_up', stepUpStep('flw_up', { methods: totpNodes }))), 'flw_up');
    expect(group(el)!.querySelector('.oathid-providers')!.getAttribute('data-primary')).toBe('false');
  });

  it('makes the links the primary action if the step has no other method', async () => {
    const { el } = await mount('oathid-step-up', fakeClient(flowOf('step_up', stepUpStep('flw_up', { methods: [] }))), 'flw_up');
    expect(group(el)!.querySelector('.oathid-providers')!.getAttribute('data-primary')).toBe('true');
    expect(el.querySelector<HTMLButtonElement>('button[value="cancel"]')!.dataset.secondary).toBe('true');
  });

  it('shows no link with a URL that is not safe', async () => {
    const step = stepUpStep('flw_up', { connections: [redirect('flw_up', 'con_acme', 'Acme SSO', { url: 'javascript:alert(1)' })] });
    const { el } = await mount('oathid-step-up', fakeClient(flowOf('step_up', step)), 'flw_up');
    expect(el.querySelector('a.oathid-redirect')).toBeNull();
    expect(el.querySelector('.oathid-providers')).toBeNull();
  });

  it('does not open the provider when the flow loads, also with one connection only', async () => {
    const { el, assign } = await mount('oathid-step-up', fakeClient(flowOf('step_up', stepUpStep('flw_up', { methods: [] }))), 'flw_up');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    await wait();
    expect(assign).not.toHaveBeenCalled();
  });

  it('does not open the provider after a submit that gives the step step_up again', async () => {
    const client = fakeClient(flowOf('step_up', stepUpStep('flw_up', { methods: totpNodes })), [
      flowOf('step_up', stepUpStep('flw_up', { methods: totpNodes, messages: [{ key: 'error.code_invalid', text: 'The code is not correct.', type: 'error' }] })),
    ]);
    const { el, assign } = await mount('oathid-step-up', client, 'flw_up');
    el.querySelector<HTMLInputElement>('input[name="totp_code"]')!.value = '000000';
    el.querySelector<HTMLButtonElement>('button[value="totp"]')!.click();
    await vi.waitFor(() => expect(client.submit).toHaveBeenCalled());
    await wait();
    expect(assign).not.toHaveBeenCalled();
  });

  it('after a return with an error, shows error.connection_failed as the only alert, keeps the links, and moves the focus to the h1', async () => {
    const step = stepUpStep('flw_up', { messages: [failed] });
    const { el, assign } = await mount('oathid-step-up', fakeClient(flowOf('step_up', step)), 'flw_up');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    const alerts = el.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toBe('The sign-in with Acme SSO did not complete. Try again or use a different method.');
    /* The message is at the top of the step, before the groups of the methods. */
    expect(alerts[0]!.closest('.oathid-messages')).not.toBeNull();
    expect(alerts[0]!.compareDocumentPosition(group(el)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(links(el).map((a) => a.textContent!.trim())).toEqual(['Continue with Acme SSO']);
    await wait();
    expect(assign).not.toHaveBeenCalled();
  });

  it('after a return without an error, completes the flow and opens the return URL of the result', async () => {
    const done = flowOf('step_up', null, { state: 'completed', result: { type: 'session', redirect_to: 'https://app.example.com/back' } });
    const { el, assign } = await mount('oathid-step-up', fakeClient(done), 'flw_up');
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://app.example.com/back'));
    expect(el.querySelector('[role="status"]')!.textContent).toContain('You are signed in.');
  });
});

describe('<oathid-account>: the connections in the step step_up of the flow type `settings`', () => {
  it('shows the provider links in the group connection, without the section of the linked accounts', async () => {
    const { el, assign } = await mount<OathIDAccountElement>('oathid-account', fakeClient(flowOf('settings', stepUpStep('flw_set'))), 'flw_set');
    expect(links(el).map((a) => [a.textContent!.trim(), a.href])).toEqual([['Continue with Acme SSO', startUrl('flw_set', 'con_acme')]]);
    /* The step `step_up` is not the step `settings`: no section heading and no sessions. */
    expect(group(el)!.querySelector('h2')).toBeNull();
    expect(el.querySelector('[data-section="sessions"]')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    await wait();
    expect(assign).not.toHaveBeenCalled();
  });

  it('after a return with an error, shows error.connection_failed at the top as the only alert, with the focus on the h1', async () => {
    const step = stepUpStep('flw_set', { messages: [failed] });
    const { el, assign } = await mount<OathIDAccountElement>('oathid-account', fakeClient(flowOf('settings', step)), 'flw_set');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    const alerts = el.querySelectorAll('[role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toBe('The sign-in with Acme SSO did not complete. Try again or use a different method.');
    expect(group(el)!.contains(alerts[0]!)).toBe(false);
    expect(links(el)).toHaveLength(1);
    await wait();
    expect(assign).not.toHaveBeenCalled();
  });

  it('after a return without an error, shows the next step with the message of the change at the top', async () => {
    const settings: Step = {
      name: 'settings',
      nodes: [
        { type: 'text', name: 'credential.crd_pk', group: 'passkey', text: { key: 'info.credential', text: 'MacBook, added on 1 Dec 2026' } },
        { type: 'button', name: 'action', value: 'done', label: { key: 'button.done', text: 'Done' } },
      ],
      messages: [{ key: 'success.credential_removed', text: 'The credential is removed.', type: 'success' }],
    } as Step;
    const { el } = await mount<OathIDAccountElement>('oathid-account', fakeClient(flowOf('settings', settings)), 'flw_set');
    await vi.waitFor(() => expect(document.activeElement).toBe(el.querySelector('h1')));
    expect(el.querySelector('.oathid-messages [role="status"]')?.textContent).toBe('The credential is removed.');
    expect(el.querySelector('a.oathid-redirect')).toBeNull();
  });
});
