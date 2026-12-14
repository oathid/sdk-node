import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, NetworkError, ProblemError, type Flow } from '@oathid/flow';
import '../src/index';
import { DEFAULT_TEXTS, ELEMENTS, OathIDLogoutElement, isSecondaryButton, resultTextKey, type OathIDFlowElement } from '../src/index';

/* The logout confirmation screen (oathid/sdk-node#35, record 0023). */

const logoutStep = (withClient: boolean) => ({
  name: 'logout',
  nodes: [
    { type: 'text', name: 'logout_request', text: { key: 'info.logout_request', text: 'Do you want to sign out?', type: 'info' } },
    ...(withClient
      ? [
          {
            type: 'text',
            name: 'logout_client',
            text: { key: 'info.logout_client', text: '{client_name} asks to sign you out.', type: 'info', context: { client_name: 'Acme Notes' } },
          },
        ]
      : []),
    { type: 'button', name: 'action', value: 'logout', label: { key: 'button.logout', text: 'Sign out' } },
    { type: 'button', name: 'action', value: 'cancel', label: { key: 'button.cancel', text: 'Cancel' } },
  ],
  messages: [],
});

const flow = (extra: Partial<Flow> = {}): Flow =>
  ({ id: 'flw_out', type: 'logout', state: 'active', csrf_token: 'c', step: logoutStep(true), result: null, ...extra }) as Flow;

const completed = (result: Record<string, unknown>, extra: Partial<Flow> = {}): Flow =>
  flow({ state: 'completed', step: null, result: result as Flow['result'], ...extra });

function fakeClient(get: () => Promise<Flow>, submit?: (values: Record<string, unknown>) => Promise<Flow>) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(get);
  client.theme = vi.fn(async () => ({}));
  client.start = vi.fn(async () => flow()) as unknown as FlowClient['start'];
  if (submit) {
    client.submit = vi.fn(async (_flow: Flow, values: Record<string, unknown>) => submit(values)) as unknown as FlowClient['submit'];
  }
  return client;
}

async function mount(client: FlowClient, attrs: Record<string, string>, tag = 'oathid-logout') {
  const el = document.createElement(tag) as OathIDFlowElement;
  el.client = client;
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('[role="status"]')?.textContent).not.toBe('The page loads.'));
  await el.updateComplete;
  return el;
}

const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim();
const accountLink = (el: Element) => el.querySelector<HTMLAnchorElement>('a[data-action="account"]');

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('resultTextKey', () => {
  it('uses the key of the flow type and the result type first, then the key of the result type, then the default', () => {
    expect(resultTextKey('logout', { type: 'signed_out' })).toBe('status.complete.logout.signed_out');
    expect(resultTextKey('logout', { type: 'redirect', redirect_to: null })).toBe('status.complete.logout.redirect');
    expect(resultTextKey('sign_in', { type: 'session' })).toBe('status.complete.session');
    expect(resultTextKey('verification', { type: 'redirect' })).toBe('status.complete.default');
    expect(resultTextKey('logout', null)).toBe('status.complete.default');
    expect(resultTextKey('logout', { type: 42 })).toBe('status.complete.default');
  });

  it('uses the exists function of the caller', () => {
    expect(resultTextKey('logout', { type: 'signed_out' }, (key) => key === 'status.complete.signed_out')).toBe('status.complete.signed_out');
  });

  it('has the English texts of the logout flow', () => {
    expect(DEFAULT_TEXTS['status.complete.logout.signed_out']).toBe('You are signed out.');
    expect(DEFAULT_TEXTS['status.complete.logout.redirect']).toBe('You are still signed in.');
    expect(DEFAULT_TEXTS['info.logout_request']).toBe('Do you want to sign out?');
    expect(DEFAULT_TEXTS['info.logout_client']).toBe('{client_name} asks to sign you out.');
    expect(DEFAULT_TEXTS['button.logout']).toBe('Sign out');
    expect(DEFAULT_TEXTS['button.cancel']).toBe('Cancel');
    expect(DEFAULT_TEXTS['title.logout']).toBe('Sign out');
  });
});

describe('<oathid-logout>', () => {
  it('is registered and has the flow type logout', () => {
    expect(ELEMENTS['oathid-logout']).toBe(OathIDLogoutElement);
    expect((document.createElement('oathid-logout') as OathIDFlowElement).flowType).toBe('logout');
  });

  it('shows the request, the client text and the two buttons. Sign out is the primary button and the first submit button', async () => {
    const el = await mount(fakeClient(async () => flow()), { flow: 'flw_out' });
    expect(text(el.querySelector('h1'))).toBe('Sign out');
    expect([...el.querySelectorAll('p.oathid-text')].map(text)).toEqual(['Do you want to sign out?', 'Acme Notes asks to sign you out.']);
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('form button[type="submit"]')];
    expect(buttons.map(text)).toEqual(['Sign out', 'Cancel']);
    expect(buttons[0]!.classList.contains('oathid-button-primary')).toBe(true);
    expect(buttons[0]!.dataset.secondary).toBe('false');
    expect(buttons[1]!.classList.contains('oathid-button-secondary')).toBe(true);
    expect(buttons[1]!.dataset.secondary).toBe('true');
    expect(isSecondaryButton({ type: 'button', name: 'action', value: 'cancel' })).toBe(true);
  });

  it('shows no client text if the request named no client', async () => {
    const el = await mount(fakeClient(async () => flow({ step: logoutStep(false) as Flow['step'] })), { flow: 'flw_out' });
    expect([...el.querySelectorAll('p.oathid-text')].map(text)).toEqual(['Do you want to sign out?']);
  });

  it('sends only the action logout for Sign out, and only the action cancel for Cancel', async () => {
    const sent: Array<Record<string, unknown>> = [];
    const client = fakeClient(
      async () => flow(),
      async (values) => {
        sent.push(values);
        return flow();
      },
    );
    const el = await mount(client, { flow: 'flw_out' });
    const button = (index: number) => el.querySelectorAll<HTMLButtonElement>('form button[type="submit"]')[index]!;
    el.querySelector('form')!.requestSubmit(button(0));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await vi.waitFor(() => expect(el.querySelector('form')?.getAttribute('aria-busy')).toBe('false'));
    el.querySelector('form')!.requestSubmit(button(1));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent).toEqual([{ action: 'logout' }, { action: 'cancel' }]);
  });

  it('goes to a safe redirect_to of the signed_out result', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://localhost/logout?flow=flw_out', assign });
    const el = await mount(fakeClient(async () => completed({ type: 'signed_out', redirect_to: 'https://app.example.com/?state=s1' })), {
      flow: 'flw_out',
    });
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://app.example.com/?state=s1'));
    expect(text(el.querySelector('[role="status"]'))).toContain('You are signed out.');
  });

  it('shows "You are signed out." and goes nowhere without redirect_to or with a URL that is not safe', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://localhost/logout?flow=flw_out', assign });
    vi.stubGlobal('history', { length: 3, back: vi.fn() });
    for (const redirectTo of [null, 'javascript:alert(1)']) {
      const el = await mount(fakeClient(async () => completed({ type: 'signed_out', redirect_to: redirectTo })), { flow: 'flw_out' });
      expect(text(el.querySelector('[role="status"]'))).toBe('You are signed out.');
      expect(el.querySelector('a[href]')).toBeNull();
      /* The next action is "Back" to the app. The signed-out state offers no account page. */
      expect(el.querySelector('button[data-action="back"]')).not.toBeNull();
      el.remove();
    }
    expect(assign).not.toHaveBeenCalled();
  });

  it('after the sign-out in a tab without history, the start page is the next action', async () => {
    vi.stubGlobal('history', { length: 1, back: vi.fn() });
    const el = await mount(fakeClient(async () => completed({ type: 'signed_out', redirect_to: null }, { client_id: 'cli_acme' })), {
      flow: 'flw_out',
      'account-href': '/account',
    });
    expect(accountLink(el)).toBeNull();
    const home = el.querySelector<HTMLAnchorElement>('a[data-action="home"]');
    expect(home?.classList.contains('oathid-button-primary')).toBe(true);
    const url = new URL(home!.href);
    expect(url.pathname).toBe('/');
    expect(url.searchParams.get('client_id')).toBe('cli_acme');
  });

  it('after Cancel in a tab without history and without a client, the start page is the next action', async () => {
    vi.stubGlobal('history', { length: 1, back: vi.fn() });
    const el = await mount(fakeClient(async () => completed({ type: 'redirect', redirect_to: null })), {
      flow: 'flw_out',
      'account-href': '/account',
      'home-href': '/start',
    });
    expect(text(el.querySelector('[role="status"]'))).toBe('You are still signed in.');
    expect(accountLink(el)).toBeNull();
    expect(new URL(el.querySelector<HTMLAnchorElement>('a[data-action="home"]')!.href).pathname).toBe('/start');
  });

  it('each state without a redirect has at least one next action, with and without history, client and account page', async () => {
    const states: Array<() => Promise<Flow>> = [
      async () => completed({ type: 'redirect', redirect_to: null }),
      async () => completed({ type: 'signed_out', redirect_to: null }),
      async () => flow({ state: 'expired', step: null }),
      () => Promise.reject(new ProblemError({ type: 'x', title: 't', status: 404, code: 'flow_not_found' } as never, 404)),
    ];
    for (const get of states) {
      for (const length of [1, 3]) {
        const variants: Array<Record<string, string>> = [{}, { 'client-id': 'cli_acme' }, { 'client-id': 'cli_acme', 'account-href': '/account' }];
        for (const attrs of variants) {
          vi.stubGlobal('history', { length, back: vi.fn() });
          const el = await mount(fakeClient(get), { flow: 'flw_out', ...attrs });
          expect(el.querySelectorAll('.oathid-actions button, .oathid-actions a[href]').length).toBeGreaterThan(0);
          el.remove();
        }
      }
    }
  });

  it('shows "You are still signed in." after Cancel, with Back and the account page as next actions', async () => {
    vi.stubGlobal('history', { length: 3, back: vi.fn() });
    const el = await mount(fakeClient(async () => completed({ type: 'redirect', redirect_to: null }, { client_id: 'cli_acme' })), {
      flow: 'flw_out',
      'account-href': '/account',
    });
    expect(text(el.querySelector('[role="status"]'))).toBe('You are still signed in.');
    const back = el.querySelector<HTMLButtonElement>('button[data-action="back"]');
    expect(back?.classList.contains('oathid-button-primary')).toBe(true);
    back!.click();
    expect(globalThis.history.back).toHaveBeenCalled();
    const account = new URL(accountLink(el)!.href);
    expect(account.pathname).toBe('/account');
    expect(account.searchParams.get('client_id')).toBe('cli_acme');
    expect(accountLink(el)!.classList.contains('oathid-button-secondary')).toBe(true);
  });

  it('after Cancel in a tab without history, the account page is the primary action', async () => {
    vi.stubGlobal('history', { length: 1, back: vi.fn() });
    const el = await mount(fakeClient(async () => completed({ type: 'redirect', redirect_to: null }, { client_id: 'cli_acme' })), {
      flow: 'flw_out',
      'account-href': '/account',
    });
    expect(el.querySelector('button[data-action="back"]')).toBeNull();
    expect(accountLink(el)?.classList.contains('oathid-button-primary')).toBe(true);
  });

  it('shows no account link without a client, because the account page must have a client', async () => {
    vi.stubGlobal('history', { length: 3, back: vi.fn() });
    const el = await mount(fakeClient(async () => completed({ type: 'redirect', redirect_to: null })), {
      flow: 'flw_out',
      'account-href': '/account',
    });
    expect(accountLink(el)).toBeNull();
    expect(el.querySelector('button[data-action="back"]')).not.toBeNull();
  });
});

describe('the logout screen never starts a flow', () => {
  for (const tag of ['oathid-logout', 'oathid-flow']) {
    it(`${tag}: without a flow ID and with auto-start and a client, it shows an end state with a next action`, async () => {
      const client = fakeClient(async () => flow());
      const attrs: Record<string, string> = { 'auto-start': '', 'client-id': 'cli_acme', 'account-href': '/account' };
      if (tag === 'oathid-flow') {
        attrs['flow-type'] = 'logout';
      }
      const el = await mount(client, attrs, tag);
      expect(client.start).not.toHaveBeenCalled();
      expect(client.get).not.toHaveBeenCalled();
      expect(text(el.querySelector('[role="alert"]'))).toBe(DEFAULT_TEXTS['error.flow_missing']);
      expect(el.querySelector('[data-action="start_again"]')).toBeNull();
      expect(el.querySelectorAll('.oathid-actions button, .oathid-actions a[href]').length).toBeGreaterThan(0);
      if (tag === 'oathid-logout') {
        expect(new URL(accountLink(el)!.href).searchParams.get('client_id')).toBe('cli_acme');
      }
    });
  }

  it('startAgain() starts no logout flow, and the end state stays', async () => {
    const client = fakeClient(async () => flow({ state: 'expired', step: null, client_id: 'cli_acme' }));
    const el = await mount(client, { flow: 'flw_out' });
    await el.startAgain();
    await el.updateComplete;
    expect(client.start).not.toHaveBeenCalled();
    expect(el.querySelector('form')).toBeNull();
    expect(text(el.querySelector('[role="alert"]'))).toBe(DEFAULT_TEXTS['error.logout.flow_expired']);
  });

  it('an expired flow tells the person to sign out again in the app, and offers no "Start again"', async () => {
    vi.stubGlobal('history', { length: 3, back: vi.fn() });
    const el = await mount(fakeClient(async () => flow({ state: 'expired', step: null, client_id: 'cli_acme' })), {
      flow: 'flw_out',
      'account-href': '/account',
    });
    expect(text(el.querySelector('[role="alert"]'))).toBe('This page expired. Go back to the app and sign out again.');
    expect(el.querySelector('[data-action="start_again"]')).toBeNull();
    expect(el.querySelector('button[data-action="back"]')).not.toBeNull();
    expect(accountLink(el)).not.toBeNull();
  });

  it('a flow that is not found has its own text, and a network error offers "Try again" for the same flow', async () => {
    let el = await mount(fakeClient(() => Promise.reject(new ProblemError({ type: 'x', title: 't', status: 404, code: 'flow_not_found' } as never, 404))), {
      flow: 'flw_out',
    });
    expect(text(el.querySelector('[role="alert"]'))).toBe(DEFAULT_TEXTS['error.logout.flow_not_found']);
    el.remove();
    let calls = 0;
    el = await mount(
      fakeClient(() => (++calls === 1 ? Promise.reject(new NetworkError(new TypeError('failed'))) : Promise.resolve(flow()))),
      { flow: 'flw_out' },
    );
    el.querySelector<HTMLButtonElement>('button[data-action="try_again"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
    expect(calls).toBe(2);
  });

  it('the sign-in screen keeps its own end texts and "Start again"', async () => {
    const client = fakeClient(async () => flow({ type: 'sign_in', state: 'expired', step: null, client_id: 'cli_acme' }));
    const el = await mount(client, { flow: 'flw_1' }, 'oathid-sign-in');
    expect(text(el.querySelector('[role="alert"]'))).toBe(DEFAULT_TEXTS['error.flow_expired']);
    expect(el.querySelector('[data-action="start_again"]')).not.toBeNull();
  });
});

describe('texts of the theme', () => {
  it('uses a text of the theme for a key of the flow type that has no default text', async () => {
    const theme = {
      id: 'thm_acme',
      tokens: {},
      texts: { 'status.complete.logout.custom': 'Custom result.', fr: { 'error.logout.network': 'Réseau.' } },
    };
    const client = fakeClient(async () => completed({ type: 'custom' }));
    client.theme = vi.fn(async () => theme) as unknown as FlowClient['theme'];
    const el = await mount(client, { flow: 'flw_out' });
    await vi.waitFor(() => expect(text(el.querySelector('[role="status"]'))).toBe('Custom result.'));
    el.remove();
    const offline = fakeClient(() => Promise.reject(new NetworkError(new TypeError('failed'))));
    const fr = document.createElement('div');
    fr.lang = 'fr';
    document.body.append(fr);
    const el2 = document.createElement('oathid-logout') as OathIDFlowElement;
    el2.client = offline;
    el2.theme = theme as never;
    el2.setAttribute('flow', 'flw_out');
    fr.append(el2);
    await vi.waitFor(() => expect(text(el2.querySelector('[role="alert"]'))).toBe('Réseau.'));
  });
});
