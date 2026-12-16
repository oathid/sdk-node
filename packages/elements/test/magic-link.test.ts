import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlowClient, FlowExpiredError, NetworkError, ProblemError, type Flow } from '@oathid/flow';
import '../src/index';
import {
  DEFAULT_TEXTS,
  expiredLinkUrl,
  linkFlowUrl,
  linkToken,
  type LinkCompleteDetail,
  type LinkExpiredDetail,
  type OathIDFlowElement,
  type OathIDLinkElement,
} from '../src/index';

/* The page of a magic link and the sign-in page after a link that is not valid (oathid/sdk-node#11, part 2). */

const TOKEN = 'c2VjcmV0LWxpbmstdG9rZW4tMjU2LWJpdHM';

const expiredError = (extra: Record<string, unknown> = {}) =>
  new FlowExpiredError({ type: 'about:blank', title: 'The link expired.', status: 410, code: 'flow_expired', ...extra }, 410);

function linkClient(options: { preview?: () => Promise<unknown>; use?: () => Promise<unknown> } = {}) {
  const client = new FlowClient({ fetch: async () => new Response('{}') });
  client.theme = vi.fn(async () => ({}));
  client.previewLink = vi.fn(options.preview ?? (async () => ({ address: 'a...@example.com', flow_type: 'sign_in' }))) as never;
  client.useLink = vi.fn(options.use ?? (async () => ({ flow_id: 'flw_link', flow_type: 'sign_in' }))) as never;
  return client;
}

interface Mounted {
  el: OathIDLinkElement;
  completes: LinkCompleteDetail[];
  expires: LinkExpiredDetail[];
}

async function mountLink(client: FlowClient, attrs: Record<string, string> = {}): Promise<Mounted> {
  const el = document.createElement('oathid-link') as OathIDLinkElement;
  el.client = client;
  el.setAttribute('no-redirect', '');
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
  const completes: LinkCompleteDetail[] = [];
  const expires: LinkExpiredDetail[] = [];
  el.addEventListener('oathid-link-complete', (e) => completes.push((e as CustomEvent<LinkCompleteDetail>).detail));
  el.addEventListener('oathid-link-expired', (e) => expires.push((e as CustomEvent<LinkExpiredDetail>).detail));
  document.body.append(el);
  await vi.waitFor(() => expect(el.querySelector('.oathid-actions, [role="alert"]')).not.toBeNull());
  await el.updateComplete;
  return { el, completes, expires };
}

const continueButton = (el: Element) => el.querySelector<HTMLButtonElement>('button[data-action="link_continue"]');

beforeEach(() => {
  history.replaceState(null, '', `/link#token=${TOKEN}`);
});

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('helpers', () => {
  it('reads the token from the fragment only', () => {
    expect(linkToken(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(linkToken('#other=1')).toBe('');
    expect(linkToken('')).toBe('');
    expect(linkToken(undefined)).toBe('');
  });

  it('gives the page of the flow type, with the flow ID and the locale', () => {
    const pages = { signIn: '/sign-in', registration: '/registration' };
    const base = 'https://id.example.com/link';
    expect(linkFlowUrl({ flow_id: 'flw_1', flow_type: 'sign_in' }, pages, { base })).toBe('https://id.example.com/sign-in?flow=flw_1');
    expect(linkFlowUrl({ flow_id: 'flw_2', flow_type: 'registration' }, pages, { base, locale: 'fr' })).toBe(
      'https://id.example.com/registration?flow=flw_2&locale=fr',
    );
  });

  it('gives the sign-in page with link_error=expired, and the client and the return URL of the problem', () => {
    const base = 'https://id.example.com/link';
    expect(expiredLinkUrl('/sign-in', undefined, { base })).toBe('https://id.example.com/sign-in?link_error=expired');
    const problem = { client_id: 'cli_sample', return_to: 'https://app.example.com/back', code: 'flow_expired' };
    const url = new URL(expiredLinkUrl('/sign-in', problem, { base }));
    expect(url.searchParams.get('link_error')).toBe('expired');
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe('https://app.example.com/back');
    expect(new URL(expiredLinkUrl('/sign-in', { return_to: null }, { base })).searchParams.has('return_to')).toBe(false);
  });
});

describe('<oathid-link>', () => {
  it('removes the token from the address bar, and shows the masked address of the server', async () => {
    const client = linkClient();
    const { el } = await mountLink(client);
    expect(location.hash).toBe('');
    expect(location.href).not.toContain(TOKEN);
    expect(client.previewLink).toHaveBeenCalledWith(TOKEN);
    expect(el.querySelector('h1')?.textContent).toBe('Sign in');
    expect(el.querySelector('.oathid-text')?.textContent).toBe('Sign in as a...@example.com on this device?');
    expect(continueButton(el)?.textContent?.trim()).toBe('Continue the sign-in');
    expect(client.useLink).not.toHaveBeenCalled();
  });

  it('shows the address of the server, not an address of the URL', async () => {
    history.replaceState(null, '', `/link?address=mallory%40example.com#token=${TOKEN}&address=mallory@example.com`);
    const { el } = await mountLink(linkClient());
    expect(el.textContent).not.toContain('mallory');
    expect(el.querySelector('.oathid-text')?.textContent).toContain('a...@example.com');
  });

  it('uses the token with the button, and goes to the sign-in page of the flow', async () => {
    const client = linkClient();
    const { el, completes } = await mountLink(client);
    continueButton(el)!.click();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    expect(client.useLink).toHaveBeenCalledWith(TOKEN);
    expect(completes[0]).toEqual({ flowId: 'flw_link', flowType: 'sign_in', url: `${location.origin}/sign-in?flow=flw_link` });
    /* Without the navigation (no-redirect or a cancelled event), the page keeps a link to the flow. */
    await el.updateComplete;
    expect(el.querySelector('[role="status"]')?.textContent?.trim()).toBe(DEFAULT_TEXTS['status.redirect']);
    const next = el.querySelector<HTMLAnchorElement>('.oathid-actions a')!;
    expect(next.href).toBe(completes[0]!.url);
    expect(next.textContent).toBe('Continue');
  });

  it('tells the flow type of the token with the event oathid-link-preview', async () => {
    const types: string[] = [];
    document.addEventListener('oathid-link-preview', (e) => types.push((e as CustomEvent<{ flowType: string }>).detail.flowType), { once: true });
    await mountLink(linkClient({ preview: async () => ({ address: 'n...@example.com', flow_type: 'registration' }) }));
    expect(types).toEqual(['registration']);
  });

  it('goes to the sign-in page after a request error that a new attempt cannot repair, for example a token that is not complete', async () => {
    const malformed = new ProblemError({ type: 'about:blank', title: 'Bad request.', status: 400, code: 'validation_failed' }, 400);
    const { el, expires } = await mountLink(linkClient({ preview: async () => Promise.reject(malformed) }));
    expect(new URL(expires[0]!.url).search).toBe('?link_error=expired');
    expect(el.querySelector('button[data-action="try_again"]')).toBeNull();
  });

  it('goes to the registration page for a registration flow, and keeps the locale', async () => {
    const client = linkClient({
      preview: async () => ({ address: 'n...@example.com', flow_type: 'registration' }),
      use: async () => ({ flow_id: 'flw_reg', flow_type: 'registration' }),
    });
    const { el, completes } = await mountLink(client, { locale: 'en-XA' });
    expect(el.querySelector('h1')?.textContent).toBe('Register');
    continueButton(el)!.click();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    expect(completes[0]!.url).toBe(`${location.origin}/registration?flow=flw_reg&locale=en-XA`);
  });

  it('replaces the page with the next page, thus the history has no link page', async () => {
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, href: 'http://localhost:3000/link', hash: `#token=${TOKEN}`, origin: 'http://localhost:3000', replace });
    const el = document.createElement('oathid-link') as OathIDLinkElement;
    el.client = linkClient();
    document.body.append(el);
    await vi.waitFor(() => expect(continueButton(el)).not.toBeNull());
    continueButton(el)!.click();
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('http://localhost:3000/sign-in?flow=flw_link'));
  });

  it('goes to the sign-in page with link_error=expired after a token that is not valid', async () => {
    const client = linkClient({ preview: async () => Promise.reject(expiredError({ client_id: 'cli_sample', return_to: 'https://app.example.com/' })) });
    const { el, expires } = await mountLink(client);
    expect(expires).toHaveLength(1);
    const url = new URL(expires[0]!.url);
    expect(url.pathname).toBe('/sign-in');
    expect(url.searchParams.get('link_error')).toBe('expired');
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe('https://app.example.com/');
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS['error.link_expired']);
    expect(el.querySelector<HTMLAnchorElement>('.oathid-actions a')?.href).toBe(url.href);
    expect(el.querySelector<HTMLAnchorElement>('.oathid-actions a')?.textContent).toBe('Sign in');
  });

  it('goes to the sign-in page when the token is used before the button, and when the page has no token', async () => {
    const used = linkClient({ use: async () => Promise.reject(expiredError()) });
    const first = await mountLink(used);
    continueButton(first.el)!.click();
    await vi.waitFor(() => expect(first.expires).toHaveLength(1));
    document.body.replaceChildren();

    history.replaceState(null, '', '/link');
    const client = linkClient();
    const second = await mountLink(client);
    expect(client.previewLink).not.toHaveBeenCalled();
    expect(new URL(second.expires[0]!.url).search).toBe('?link_error=expired');
  });

  it('offers "Try again" after a network error, and keeps the token in memory only', async () => {
    let calls = 0;
    const client = linkClient({
      preview: async () => {
        calls++;
        if (calls === 1) {
          throw new NetworkError(new TypeError('Failed to fetch'));
        }
        return { address: 'a...@example.com', flow_type: 'sign_in' };
      },
    });
    const { el } = await mountLink(client);
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS['error.network']);
    el.querySelector<HTMLButtonElement>('button[data-action="try_again"]')!.click();
    await vi.waitFor(() => expect(continueButton(el)).not.toBeNull());
    expect(client.previewLink).toHaveBeenNthCalledWith(2, TOKEN);
    const stored = JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, location.href, el.outerHTML]);
    expect(stored).not.toContain(TOKEN);
  });

  it('keeps the button after a network error of the use, and writes no token to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m));
    let calls = 0;
    const client = linkClient({
      use: async () => {
        calls++;
        if (calls === 1) {
          throw new NetworkError(new TypeError('Failed to fetch'));
        }
        return { flow_id: 'flw_link', flow_type: 'sign_in' };
      },
    });
    const { el, completes } = await mountLink(client);
    continueButton(el)!.click();
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS['error.network']));
    continueButton(el)!.click();
    await vi.waitFor(() => expect(completes).toHaveLength(1));
    expect(client.useLink).toHaveBeenCalledTimes(2);
    expect(spies.flatMap((spy) => spy.mock.calls.flat().map(String)).filter((text) => text.includes(TOKEN))).toEqual([]);
  });

  it('writes the client and the return URL of the preview into the query of the address bar, never the token', async () => {
    history.replaceState(null, '', `/link?locale=fr#token=${TOKEN}`);
    const preview = { address: 'a...@example.com', flow_type: 'sign_in', client_id: 'cli_sample', return_to: 'https://app.example.com/back' };
    const { el } = await mountLink(linkClient({ preview: async () => preview }));
    expect(location.pathname).toBe('/link');
    expect(location.hash).toBe('');
    const query = new URLSearchParams(location.search);
    expect(Object.fromEntries(query)).toEqual({ locale: 'fr', client_id: 'cli_sample', return_to: 'https://app.example.com/back' });
    expect(el.clientId).toBe('cli_sample');
    expect(el.returnTo).toBe('https://app.example.com/back');
    expect(JSON.stringify([location.href, history.state, Object.entries(localStorage), Object.entries(sessionStorage)])).not.toContain(TOKEN);
  });

  it('replaces the client of the query with the client of the preview, and removes a return URL that the flow does not have', async () => {
    history.replaceState(null, '', `/link?client_id=cli_old&return_to=https%3A%2F%2Fold.example.com%2F#token=${TOKEN}`);
    const preview = { address: 'a...@example.com', flow_type: 'sign_in', client_id: 'cli_sample', return_to: null };
    await mountLink(linkClient({ preview: async () => preview }), { 'client-id': 'cli_old', 'return-to': 'https://old.example.com/' });
    expect(location.search).toBe('?client_id=cli_sample');
  });

  it('removes the client of the query when the flow of the token has no client', async () => {
    history.replaceState(null, '', `/link?locale=fr&client_id=cli_other&return_to=https%3A%2F%2Fother.example.com%2F#token=${TOKEN}`);
    const preview = { address: 'a...@example.com', flow_type: 'sign_in', client_id: null, return_to: null };
    const { el, expires } = await mountLink(linkClient({ preview: async () => preview, use: async () => Promise.reject(expiredError()) }), {
      'client-id': 'cli_other',
      'return-to': 'https://other.example.com/',
    });
    expect(location.search).toBe('?locale=fr');
    expect(el.clientId).toBe('');
    continueButton(el)!.click();
    await vi.waitFor(() => expect(expires).toHaveLength(1));
    expect(new URL(expires[0]!.url).search).toBe('?link_error=expired');
  });

  it('keeps the query and the attributes when the preview has no client member, for example from an earlier server', async () => {
    history.replaceState(null, '', `/link?client_id=cli_query#token=${TOKEN}`);
    const { el } = await mountLink(linkClient(), { 'client-id': 'cli_query' });
    expect(location.search).toBe('?client_id=cli_query');
    expect(location.hash).toBe('');
    expect(el.clientId).toBe('cli_query');
  });

  it('after a reload without the token, goes to the sign-in page with the client and the return URL of the page', async () => {
    history.replaceState(null, '', '/link?client_id=cli_sample&return_to=https%3A%2F%2Fapp.example.com%2Fback');
    const client = linkClient();
    const { el, expires } = await mountLink(client, { 'client-id': 'cli_sample', 'return-to': 'https://app.example.com/back', locale: 'fr' });
    expect(client.previewLink).not.toHaveBeenCalled();
    const url = new URL(expires[0]!.url);
    expect(url.pathname).toBe('/sign-in');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      link_error: 'expired',
      client_id: 'cli_sample',
      return_to: 'https://app.example.com/back',
      locale: 'fr',
    });
    expect(el.querySelector<HTMLAnchorElement>('.oathid-actions a')?.href).toBe(url.href);
  });

  it('gives the client of the preview to the sign-in page when the problem of a used token has no client', async () => {
    const preview = { address: 'a...@example.com', flow_type: 'sign_in', client_id: 'cli_sample', return_to: null };
    const { el, expires } = await mountLink(linkClient({ preview: async () => preview, use: async () => Promise.reject(expiredError()) }));
    continueButton(el)!.click();
    await vi.waitFor(() => expect(expires).toHaveLength(1));
    expect(new URL(expires[0]!.url).search).toBe('?link_error=expired&client_id=cli_sample');
  });

  it('takes the client of the problem before the client of the page', async () => {
    history.replaceState(null, '', `/link?client_id=cli_query#token=${TOKEN}`);
    const problem = expiredError({ client_id: 'cli_sample', return_to: null });
    const { expires } = await mountLink(linkClient({ preview: async () => Promise.reject(problem) }), { 'client-id': 'cli_query', 'return-to': 'https://old.example.com/' });
    expect(new URL(expires[0]!.url).search).toBe('?link_error=expired&client_id=cli_sample');
  });

  it('gives no client to the sign-in page for an unknown token on a page without a client', async () => {
    const { expires } = await mountLink(linkClient({ preview: async () => Promise.reject(expiredError()) }), { 'return-to': 'https://app.example.com/' });
    expect(new URL(expires[0]!.url).search).toBe('?link_error=expired');
  });

  it('takes the texts from the theme of the tenant', async () => {
    const client = linkClient();
    client.theme = vi.fn(async () => ({ texts: { 'info.link_confirm': 'Continue as {address}?', 'button.link_continue': 'Yes, continue' } })) as never;
    const { el } = await mountLink(client);
    await vi.waitFor(() => expect(el.querySelector('.oathid-text')?.textContent).toBe('Continue as a...@example.com?'));
    expect(continueButton(el)?.textContent?.trim()).toBe('Yes, continue');
  });
});

describe('<oathid-sign-in link-error="expired">', () => {
  const identifier = {
    name: 'identifier',
    nodes: [{ type: 'input', name: 'identifier', input_type: 'email', required: true, label: { key: 'field.identifier', text: 'Email address' }, messages: [] }],
    messages: [],
  };

  it('shows the error of the link and "Sign in", which starts a new flow for the client', async () => {
    const client = new FlowClient({ fetch: async () => new Response('{}') });
    client.theme = vi.fn(async () => ({}));
    const started: unknown[] = [];
    client.start = vi.fn(async (request) => {
      started.push(request);
      return { id: 'flw_new', type: 'sign_in', state: 'active', csrf_token: 'c', client_id: 'cli_sample', step: identifier, result: null } as Flow;
    });
    const el = document.createElement('oathid-sign-in') as OathIDFlowElement;
    el.client = client;
    for (const [k, v] of Object.entries({ 'link-error': 'expired', 'client-id': 'cli_sample', 'return-to': 'https://app.example.com/', 'auto-start': '' })) {
      el.setAttribute(k, v);
    }
    document.body.append(el);
    await vi.waitFor(() => expect(el.querySelector('[role="alert"]')?.textContent).toBe(DEFAULT_TEXTS['error.link_expired']));
    expect(client.start).not.toHaveBeenCalled();
    const signIn = el.querySelector<HTMLButtonElement>('button[data-action="start_again"]')!;
    expect(signIn.textContent?.trim()).toBe('Sign in');
    expect(el.querySelector('button[data-action="try_again"]')).toBeNull();
    signIn.click();
    await vi.waitFor(() => expect(el.querySelector('input[name="identifier"]')).not.toBeNull());
    expect(started).toEqual([{ type: 'sign_in', client_id: 'cli_sample', return_to: 'https://app.example.com/' }]);
  });
});

describe('the code step of a magic link', () => {
  it('has the text of the server with the address', () => {
    expect(DEFAULT_TEXTS['info.link_sent']).toBe('We sent a sign-in link and a code to {address}.');
    expect(DEFAULT_TEXTS['button.magic_link']).toBe('Email me a sign-in link');
  });
});
