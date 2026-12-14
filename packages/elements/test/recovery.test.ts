import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailCodeLockedError, FlowClient, NetworkError, ProblemError, RateLimitedError, type Flow } from '@oathid/flow';
import '../src/index';
import { DEFAULT_TEXTS, ELEMENTS, errorOffersRecovery, recoveryLink, type OathIDErrorElement, type OathIDFlowElement } from '../src/index';

/* The recovery screen, the link to the recovery, and a next action on each error state (oathid/sdk-node#6). */

const identifierStep = {
  name: 'identifier',
  nodes: [
    { type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' }, messages: [] },
    { type: 'button', name: 'method', value: 'email_code', label: { key: 'button.email_code', text: 'Email me a code' } },
  ],
  messages: [],
};

const codeStep = {
  name: 'code',
  nodes: [
    { type: 'input', name: 'code', input_type: 'code', required: true, label: { key: 'field.code', text: 'Code' }, messages: [] },
    { type: 'button', name: 'action', value: 'resend', label: { key: 'button.resend', text: 'Send a new code' } },
  ],
  messages: [],
};

const flow = (extra: Partial<Flow> = {}): Flow =>
  ({ id: 'flw_1', type: 'sign_in', state: 'active', csrf_token: 'c', step: identifierStep, result: null, ...extra }) as Flow;

const problemBody = (code: string, status: number) =>
  ({ type: `https://docs.oathid.dev/errors/${code}`, title: 'The request failed.', status, code }) as never;

function problem(code: string, status: number): ProblemError {
  return new ProblemError(problemBody(code, status), status);
}

function fakeClient(get: () => Promise<Flow>, submit?: () => Promise<Flow>) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.get = vi.fn(get);
  client.theme = vi.fn(async () => ({}));
  if (submit) {
    client.submit = vi.fn(submit) as unknown as FlowClient['submit'];
  }
  return client;
}

async function mount(tag: string, client: FlowClient, attrs: Record<string, string>) {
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

const actionControls = (el: Element) => Array.from(el.querySelectorAll('.oathid-card button, .oathid-card a[href]'));
const recoveryAnchor = (el: Element) => el.querySelector<HTMLAnchorElement>('a[data-action="recovery"]');

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe('recoveryLink', () => {
  it('adds the client, the return URL and the locale', () => {
    const href = recoveryLink('/recovery', { client_id: 'cli_1', return_to: 'https://app.example.com/x', locale: 'fr' }, 'https://id.example.com/sign-in');
    const url = new URL(href!);
    expect(url.origin + url.pathname).toBe('https://id.example.com/recovery');
    expect(url.searchParams.get('client_id')).toBe('cli_1');
    expect(url.searchParams.get('return_to')).toBe('https://app.example.com/x');
    expect(url.searchParams.get('locale')).toBe('fr');
  });

  it('keeps a parameter of the link and ignores empty values', () => {
    const url = new URL(recoveryLink('https://id.example.com/recovery?client_id=cli_a', { client_id: 'cli_b', return_to: '' })!);
    expect(url.searchParams.get('client_id')).toBe('cli_a');
    expect(url.searchParams.has('return_to')).toBe(false);
  });

  it('refuses a link that is not http or https', () => {
    expect(recoveryLink('javascript:alert(1)')).toBeUndefined();
    expect(recoveryLink('')).toBeUndefined();
  });
});

describe('<oathid-recovery>', () => {
  it('is registered, starts a recovery flow and uses the title of the recovery', async () => {
    expect(ELEMENTS['oathid-recovery']).toBeDefined();
    const client = fakeClient(async () => flow());
    const start = vi.fn(async (request: Record<string, unknown>) => flow({ id: 'flw_rec', type: 'recovery', ...request } as never));
    client.start = start as unknown as FlowClient['start'];
    const el = await mount('oathid-recovery', client, { 'auto-start': '', 'client-id': 'cli_1', 'return-to': 'https://app.example.com/' });
    expect(start).toHaveBeenCalledWith({ type: 'recovery', client_id: 'cli_1', return_to: 'https://app.example.com/' });
    expect(el.querySelector('h1')?.textContent).toBe('Account recovery');
    expect(recoveryAnchor(el)).toBeNull();
  });

  it('goes to redirect_to of the session result', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://localhost/recovery', assign });
    const done = flow({ type: 'recovery', state: 'completed', step: null, result: { type: 'session', redirect_to: 'https://app.example.com/' } });
    const el = document.createElement('oathid-recovery') as OathIDFlowElement;
    el.client = fakeClient(async () => done);
    el.setAttribute('flow', 'flw_rec');
    document.body.append(el);
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://app.example.com/'));
  });
});

describe('the link to the recovery on the sign-in screen', () => {
  it('shows when recovery-href is set, with the client of the flow', async () => {
    const el = await mount('oathid-sign-in', fakeClient(async () => flow({ client_id: 'cli_1' })), { flow: 'flw_1', 'recovery-href': '/recovery' });
    const link = recoveryAnchor(el)!;
    expect(link.textContent?.trim()).toBe('Cannot sign in? Recover your account');
    expect(new URL(link.href).searchParams.get('client_id')).toBe('cli_1');
  });

  it('does not show without recovery-href', async () => {
    const el = await mount('oathid-sign-in', fakeClient(async () => flow({ client_id: 'cli_1' })), { flow: 'flw_1' });
    expect(el.querySelector('form')).not.toBeNull();
    expect(recoveryAnchor(el)).toBeNull();
  });

  it('does not show without a client', async () => {
    const el = await mount('oathid-sign-in', fakeClient(async () => flow()), { flow: 'flw_1', 'recovery-href': '/recovery' });
    expect(el.querySelector('form')).not.toBeNull();
    expect(recoveryAnchor(el)).toBeNull();
  });

  it('does not show in the passkey_enroll step, after the sign-in', async () => {
    const enroll = { name: 'passkey_enroll', nodes: [{ type: 'button', name: 'action', value: 'skip', label: { key: 'button.skip', text: 'Not now' } }], messages: [] };
    const el = await mount('oathid-sign-in', fakeClient(async () => flow({ client_id: 'cli_1', step: enroll as Flow['step'] })), {
      flow: 'flw_1',
      'recovery-href': '/recovery',
    });
    expect(el.querySelector('form')).not.toBeNull();
    expect(recoveryAnchor(el)).toBeNull();
  });

  it('uses the locale of the flow', async () => {
    const el = await mount('oathid-sign-in', fakeClient(async () => flow({ client_id: 'cli_1', locale: 'fr' } as never)), {
      flow: 'flw_1',
      'recovery-href': '/recovery',
      locale: 'de',
    });
    expect(new URL(recoveryAnchor(el)!.href).searchParams.get('locale')).toBe('fr');
  });

  it('does not show on a flow that is not sign_in', async () => {
    const el = await mount('oathid-flow', fakeClient(async () => flow({ type: 'registration', client_id: 'cli_1' })), { flow: 'flw_1', 'recovery-href': '/recovery' });
    expect(el.querySelector('form')).not.toBeNull();
    expect(recoveryAnchor(el)).toBeNull();
  });
});

describe('each end state of the sign-in flow gives a next action', () => {
  const states: Array<{ name: string; get: () => Promise<Flow>; attrs?: Record<string, string>; recovery?: boolean }> = [
    { name: 'expired flow', get: async () => flow({ state: 'expired', step: null }) },
    { name: 'failed flow', get: async () => flow({ state: 'failed', step: null }), recovery: true },
    { name: 'flow without a step', get: async () => flow({ step: null }) },
    { name: 'flow not found', get: () => Promise.reject(problem('flow_not_found', 404)) },
    { name: 'unknown problem', get: () => Promise.reject(problem('internal', 500)) },
    { name: 'rate limit', get: () => Promise.reject(new RateLimitedError(problemBody('rate_limited', 429), 429, 30)) },
    { name: 'network error', get: () => Promise.reject(new NetworkError(new TypeError('failed'))) },
    { name: 'missing link', get: async () => flow(), attrs: {} },
  ];

  for (const state of states) {
    for (const withClient of [false, true]) {
      it(`${state.name}, ${withClient ? 'with' : 'without'} a client: at least one action control`, async () => {
        const attrs = { ...(state.attrs ?? { flow: 'flw_1' }), 'recovery-href': '/recovery', ...(withClient ? { 'client-id': 'cli_1' } : {}) };
        const el = await mount('oathid-sign-in', fakeClient(state.get), attrs);
        expect(el.querySelector('form')).toBeNull();
        expect(el.querySelector('[role="alert"]')).not.toBeNull();
        expect(actionControls(el).length).toBeGreaterThan(0);
        /* The recovery needs a client, thus only a state with a client offers it. */
        expect(!!recoveryAnchor(el)).toBe(!!state.recovery && withClient);
      });
    }
  }

  it('"Try again" reads the flow again after a network error', async () => {
    let calls = 0;
    const el = await mount(
      'oathid-sign-in',
      fakeClient(() => (++calls === 1 ? Promise.reject(new NetworkError(new TypeError('failed'))) : Promise.resolve(flow()))),
      { flow: 'flw_1' },
    );
    el.querySelector<HTMLButtonElement>('button[data-action="try_again"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
    expect(calls).toBe(2);
  });

  it('"Try again" starts a new flow again if "Start again" did not complete', async () => {
    const client = fakeClient(async () => flow({ state: 'expired', step: null, client_id: 'cli_1' }));
    let starts = 0;
    client.start = vi.fn(async () => {
      if (++starts === 1) {
        throw new NetworkError(new TypeError('failed'));
      }
      return flow({ id: 'flw_2', client_id: 'cli_1' });
    }) as unknown as FlowClient['start'];
    const el = await mount('oathid-sign-in', client, { flow: 'flw_1' });
    el.querySelector<HTMLButtonElement>('button[data-action="start_again"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('button[data-action="try_again"]')).not.toBeNull());
    el.querySelector<HTMLButtonElement>('button[data-action="try_again"]')!.click();
    await vi.waitFor(() => expect(el.querySelector('form')).not.toBeNull());
    expect(starts).toBe(2);
    expect(client.get).toHaveBeenCalledTimes(1);
  });

  it('email_code_locked offers the recovery next to the message, and the step keeps its form', async () => {
    const el = await mount(
      'oathid-sign-in',
      fakeClient(
        async () => flow({ step: codeStep as Flow['step'], client_id: 'cli_1' }),
        () => Promise.reject(new EmailCodeLockedError({ ...(problemBody('email_code_locked', 429) as object), title: 'Locked.' } as never, 429)),
      ),
      { flow: 'flw_1', 'recovery-href': '/recovery' },
    );
    el.querySelector<HTMLInputElement>('input[name="code"]')!.value = '000000';
    el.querySelector('form')!.requestSubmit();
    /* happy-dom has no WebAuthn API, thus the text does not tell the person to use a passkey (no-webauthn.test.ts). */
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS['error.email_code_locked.no_passkey']));
    await el.updateComplete;
    expect(el.querySelectorAll('a[data-action="recovery"]')).toHaveLength(1);
    expect(recoveryAnchor(el)!.closest('.oathid-messages')).not.toBeNull();
  });
});

describe('<oathid-error-screen>', () => {
  it('offers the recovery for access_denied and for codes that are not known', () => {
    expect(errorOffersRecovery('access_denied')).toBe(true);
    expect(errorOffersRecovery('no_such_code')).toBe(true);
    expect(errorOffersRecovery('')).toBe(true);
    expect(errorOffersRecovery('flow_expired')).toBe(false);
    expect(errorOffersRecovery('network')).toBe(false);
    expect(errorOffersRecovery('page_not_found')).toBe(false);
    expect(errorOffersRecovery('server_error')).toBe(false);
  });

  for (const code of ['access_denied', 'flow_expired', 'no_such_code', '']) {
    it(`code "${code}": a next action, and the recovery link if the code offers it`, async () => {
      const el = document.createElement('oathid-error-screen') as OathIDErrorElement;
      el.setAttribute('code', code);
      el.setAttribute('recovery-href', '/recovery?client_id=cli_1');
      document.body.append(el);
      await el.updateComplete;
      expect(actionControls(el).length).toBeGreaterThan(0);
      expect(!!recoveryAnchor(el)).toBe(errorOffersRecovery(code));
    });
  }

  it('shows no recovery link without recovery-href', async () => {
    const el = document.createElement('oathid-error-screen') as OathIDErrorElement;
    el.setAttribute('code', 'access_denied');
    document.body.append(el);
    await el.updateComplete;
    expect(recoveryAnchor(el)).toBeNull();
    expect(actionControls(el).length).toBeGreaterThan(0);
  });
});
