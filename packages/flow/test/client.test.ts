import { describe, expect, it, vi } from 'vitest';
import {
  CSRF_HEADER,
  FLOW_TOKEN_HEADER,
  FlowClient,
  FlowExpiredError,
  NetworkError,
  OathIDError,
  ProblemError,
  RateLimitedError,
  StepMismatchError,
  flowMessages,
  hasErrors,
  pkceChallenge,
  type Flow,
} from '../src/index.js';

const flow = (extra: Partial<Flow> = {}): Flow => ({
  id: 'flw_01JF6R',
  type: 'sign_in',
  state: 'active',
  expires_at: '2026-12-13T19:35:00Z',
  csrf_token: 'c2VjcmV0',
  step: {
    name: 'identifier',
    nodes: [
      {
        type: 'input',
        name: 'identifier',
        input_type: 'email',
        required: true,
        label: { key: 'field.identifier', text: 'Email address' },
        messages: [],
      },
    ],
    messages: [],
  },
  result: null,
  ...extra,
});

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const problem = (code: string, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ type: `https://docs.oathid.dev/errors/${code}`, title: 'Title.', status, code, trace_id: 't1' }), {
    status,
    headers: { 'Content-Type': 'application/problem+json', ...headers },
  });

function mockFetch(...responses: Array<Response | Error>) {
  const fn = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) {
      throw new Error('No more responses.');
    }
    if (next instanceof Error) {
      throw next;
    }
    return next;
  });
  return fn;
}

const headersOf = (init: RequestInit | undefined) => init?.headers as Record<string, string>;

describe('FlowClient in browser mode', () => {
  it('starts a flow with the browser mode and the cookie', async () => {
    const fetch = mockFetch(json(flow(), 201));
    const client = new FlowClient({ baseUrl: 'http://localhost:8000/', fetch });
    const result = await client.start({ type: 'sign_in', client_id: 'cli_sample' });
    expect(result.id).toBe('flw_01JF6R');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('http://localhost:8000/v1/flows');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(JSON.parse(init?.body as string)).toEqual({ type: 'sign_in', client_id: 'cli_sample', mode: 'browser' });
    expect(headersOf(init)['Content-Type']).toBe('application/json');
  });

  it('sends the CSRF token of the flow with each submit', async () => {
    const next = flow({ step: { name: 'code', nodes: [] }, csrf_token: 'bmV3' });
    const fetch = mockFetch(json(flow()), json(next), json(flow({ step: { name: 'done', nodes: [] } })));
    const client = new FlowClient({ fetch });
    const current = await client.get('flw_01JF6R');
    const after = await client.submit(current, { identifier: 'ada@example.com' });
    expect(after.step?.name).toBe('code');
    const [url, init] = fetch.mock.calls[1]!;
    expect(url).toBe('/v1/flows/flw_01JF6R/submit');
    expect(headersOf(init)[CSRF_HEADER]).toBe('c2VjcmV0');
    expect(headersOf(init)[FLOW_TOKEN_HEADER]).toBeUndefined();
    expect(JSON.parse(init?.body as string)).toEqual({ step: 'identifier', values: { identifier: 'ada@example.com' } });

    await client.submit({ id: 'flw_01JF6R', step: 'code' }, { code: '123456' });
    expect(headersOf(fetch.mock.calls[2]![1])[CSRF_HEADER]).toBe('bmV3');
  });

  it('returns the flow with messages when the values are not correct', async () => {
    const invalid = flow();
    invalid.step!.nodes[0]!.messages = [{ key: 'error.identifier.invalid', text: 'Type a correct email address.', type: 'error' }];
    const fetch = mockFetch(json(invalid, 400));
    const client = new FlowClient({ fetch });
    const result = await client.submit(flow(), { identifier: 'x' });
    expect(hasErrors(result)).toBe(true);
    expect(flowMessages(result)).toHaveLength(1);
  });

  it('throws a ProblemError for a 400 problem', async () => {
    const fetch = mockFetch(problem('validation_failed', 400));
    const client = new FlowClient({ fetch });
    const error = await client.submit(flow(), {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProblemError);
    expect((error as ProblemError).code).toBe('validation_failed');
  });

  it.each([
    ['step_mismatch', 409, StepMismatchError],
    ['flow_expired', 410, FlowExpiredError],
    ['rate_limited', 429, RateLimitedError],
  ] as const)('throws the typed error for %s', async (code, status, type) => {
    const fetch = mockFetch(problem(code, status, { 'Retry-After': '7' }));
    const client = new FlowClient({ fetch });
    const error = await client.submit(flow(), {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(type);
    if (error instanceof RateLimitedError) {
      expect(error.retryAfter).toBe(7);
    }
  });

  it('throws a NetworkError when fetch fails', async () => {
    const client = new FlowClient({ fetch: mockFetch(new TypeError('Failed to fetch')) });
    await expect(client.get('flw_1')).rejects.toBeInstanceOf(NetworkError);
  });

  it('refuses a submit without a step', async () => {
    const client = new FlowClient({ fetch: mockFetch() });
    await expect(client.submit(flow({ step: null }), {})).rejects.toMatchObject({ code: 'no_step' });
  });

  it('cancels a flow with DELETE and the CSRF token', async () => {
    const fetch = mockFetch(json(flow()), new Response(null, { status: 204 }));
    const client = new FlowClient({ fetch });
    await client.get('flw_01JF6R');
    await expect(client.cancel('flw_01JF6R')).resolves.toBeUndefined();
    const [url, init] = fetch.mock.calls[1]!;
    expect(url).toBe('/v1/flows/flw_01JF6R');
    expect(init?.method).toBe('DELETE');
    expect(headersOf(init)[CSRF_HEADER]).toBe('c2VjcmV0');
  });

  it('encodes the flow ID in the path', async () => {
    const fetch = mockFetch(json(flow()));
    await new FlowClient({ fetch }).get('a/b');
    expect(fetch.mock.calls[0]![0]).toBe('/v1/flows/a%2Fb');
  });

  it('returns null when no session exists', async () => {
    const client = new FlowClient({ fetch: mockFetch(problem('unauthenticated', 401)) });
    await expect(client.session()).resolves.toBeNull();
  });

  it('reads the session and signs out', async () => {
    const fetch = mockFetch(json({ id: 'ses_1', identity: { id: 'idn_1' } }), new Response(null, { status: 204 }));
    const client = new FlowClient({ fetch });
    await expect(client.session()).resolves.toMatchObject({ id: 'ses_1' });
    await client.signOut();
    expect(fetch.mock.calls[1]![1]?.method).toBe('DELETE');
    expect(fetch.mock.calls[1]![0]).toBe('/v1/session');
  });

  it('reads the theme of a client', async () => {
    const fetch = mockFetch(json({ tokens: { 'color.primary': '#1a56db' } }));
    const theme = await new FlowClient({ fetch }).theme('cli_sample');
    expect(theme.tokens).toEqual({ 'color.primary': '#1a56db' });
    expect(fetch.mock.calls[0]![0]).toBe('/v1/theme?client_id=cli_sample');
  });
});

describe('FlowClient in native mode', () => {
  it('refuses a native start without a PKCE challenge', async () => {
    const client = new FlowClient({ mode: 'native', fetch: mockFetch() });
    await expect(client.start({ type: 'sign_in', client_id: 'cli_sample' })).rejects.toMatchObject({ code: 'pkce_required' });
    await expect(client.start({ type: 'sign_in', client_id: 'cli_sample' })).rejects.toBeInstanceOf(OathIDError);
  });

  it('starts with PKCE and sends the flow token, without cookie or CSRF', async () => {
    const started = flow({ flow_token: 'Zmxvdw', csrf_token: undefined });
    const fetch = mockFetch(json(started, 201), json(started), json(flow({ result: { type: 'authorization_code', code: 'c1', state: 's1' }, state: 'completed' })));
    const client = new FlowClient({ mode: 'native', fetch });
    const { flow: f, pkce } = await client.startNative({ type: 'sign_in', client_id: 'cli_sample' });
    expect(f.id).toBe('flw_01JF6R');
    const startBody = JSON.parse(fetch.mock.calls[0]![1]?.body as string);
    expect(startBody).toMatchObject({ mode: 'native', code_challenge_method: 'S256' });
    expect(startBody.code_challenge).toBe(await pkceChallenge(pkce.verifier));
    expect(fetch.mock.calls[0]![1]?.credentials).toBe('omit');

    await client.get(f.id);
    const getHeaders = headersOf(fetch.mock.calls[1]![1]);
    expect(getHeaders[FLOW_TOKEN_HEADER]).toBe('Zmxvdw');
    expect(getHeaders[CSRF_HEADER]).toBeUndefined();

    const done = await client.submit(f, { identifier: 'ada@example.com' });
    expect(done.result).toEqual({ type: 'authorization_code', code: 'c1', state: 's1' });
    expect(headersOf(fetch.mock.calls[2]![1])[FLOW_TOKEN_HEADER]).toBe('Zmxvdw');
    expect(client.getFlowToken(f.id)).toBe('Zmxvdw');
  });

  it('uses a flow token that the app restores', async () => {
    const fetch = mockFetch(json(flow()));
    const client = new FlowClient({ mode: 'native', fetch });
    client.setFlowToken('flw_01JF6R', 'cmVzdG9yZWQ');
    await client.get('flw_01JF6R');
    expect(headersOf(fetch.mock.calls[0]![1])[FLOW_TOKEN_HEADER]).toBe('cmVzdG9yZWQ');
  });
});

describe('header names', () => {
  it('use the spelling of flow.yaml', () => {
    expect(CSRF_HEADER).toBe('X-OathID-CSRF');
    expect(FLOW_TOKEN_HEADER).toBe('X-OathID-Flow-Token');
  });
});

describe('FlowClient tracing', () => {
  const traceOf = (init: RequestInit | undefined) => /^00-([0-9a-f]{32})-([0-9a-f]{16})-01$/.exec(headersOf(init)['traceparent'] ?? '');

  it('sends one trace ID for all requests of a flow, with a new parent ID each time', async () => {
    const fetch = mockFetch(json(flow(), 201), json(flow()), json(flow()));
    const client = new FlowClient({ fetch });
    await client.start({ type: 'sign_in', client_id: 'cli_sample' });
    await client.get('flw_01JF6R');
    await client.submit(flow(), { identifier: 'ada@example.com' });
    const traces = fetch.mock.calls.map(([, init]) => traceOf(init));
    expect(traces.every((t) => t !== null)).toBe(true);
    expect(new Set(traces.map((t) => t![1])).size).toBe(1);
    expect(new Set(traces.map((t) => t![2])).size).toBe(3);
    expect(client.traceId('flw_01JF6R')).toBe(traces[0]![1]);
  });

  it('uses different trace IDs for different flows', async () => {
    const fetch = mockFetch(json(flow()), json({ ...flow(), id: 'flw_other' }));
    const client = new FlowClient({ fetch });
    await client.get('flw_01JF6R');
    await client.get('flw_other');
    expect(traceOf(fetch.mock.calls[0]![1])![1]).not.toBe(traceOf(fetch.mock.calls[1]![1])![1]);
  });

  it('gives the trace ID of the request to an error without trace_id', async () => {
    const fetch = mockFetch(new Response('bad gateway', { status: 502 }));
    const client = new FlowClient({ fetch });
    const error = (await client.get('flw_01JF6R').catch((e: unknown) => e)) as ProblemError;
    expect(error.traceId).toBe(client.traceId('flw_01JF6R'));
    expect(error.traceId).toMatch(/^[0-9a-f]{32}$/);
  });

  it('keeps the trace_id of the server', async () => {
    const client = new FlowClient({ fetch: mockFetch(problem('flow_expired', 410)) });
    const error = (await client.get('flw_01JF6R').catch((e: unknown) => e)) as ProblemError;
    expect(error.traceId).toBe('t1');
  });

  it('sends no traceparent when tracing is off', async () => {
    const fetch = mockFetch(json(flow()));
    await new FlowClient({ fetch, tracing: false }).get('flw_01JF6R');
    expect(headersOf(fetch.mock.calls[0]![1])['traceparent']).toBeUndefined();
  });
});
