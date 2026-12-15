import { describe, expect, it, vi } from 'vitest';
import {
  CONNECTION_RETURN_STEP,
  FLOW_TOKEN_HEADER,
  FlowClient,
  OathIDError,
  connectionStartUrl,
  parseConnectionReturn,
  redirectNodes,
  type Flow,
  type FlowNode,
  type RedirectNode,
} from '../src/index';
import { CONNECTION_VECTORS, VECTOR_FORMAT, type FlowVector } from './fixtures/connection-vectors';

/* The native mode of the redirect node (oathid/sdk-node#38). */

const vector = (id: string): FlowVector => {
  const found = CONNECTION_VECTORS.find((v) => v.id === id);
  if (!found) {
    throw new Error(`No vector ${id}`);
  }
  return found;
};

const response = (v: FlowVector) => new Response(JSON.stringify(v.response.body), { status: v.response.status, headers: v.response.headers });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function mockFetch(...responses: Response[]) {
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => {
    const next = responses.shift();
    if (!next) {
      throw new Error('No more responses.');
    }
    return next;
  });
}

const headersOf = (init: RequestInit | undefined) => (init?.headers ?? {}) as Record<string, string>;

const identifierVector = vector('sign_in.native.identifier.connections');
const returnVector = vector('sign_in.native.connection_return');
const FLOW_ID = identifierVector.expect.flow.id;
const FLOW_TOKEN = identifierVector.expect.flow.flow_token!;
const RETURN_TO = identifierVector.response.body.return_to as string;

/* Compare a decoded flow with `expect.flow` of a vector (api/vectors/README.md, "Expected flow"). */
function expectFlow(flow: Flow, v: FlowVector): void {
  const want = v.expect.flow;
  expect(flow.id).toBe(want.id);
  expect(flow.type).toBe(want.type);
  expect(flow.mode).toBe(want.mode);
  expect(flow.state).toBe(want.state);
  expect(flow.flow_token ?? null).toBe(want.flow_token);
  expect(flow.csrf_token ?? null).toBe(want.csrf_token);
  expect(flow.result?.type ?? null).toBe(want.result);
  expect(flow.step?.name).toBe(want.step?.name);
  expect((flow.step?.messages ?? []).map((m) => m.key)).toEqual(want.step?.messages);
  const nodes = (flow.step?.nodes ?? []) as FlowNode[];
  expect(
    nodes.map((n) => ({ type: n.type, name: n.name, group: n.group ?? null, messages: (n.messages ?? []).map((m) => m.key) })),
  ).toEqual(want.step?.nodes);
}

/* A flow at the step identifier with the step message error.connection_failed, after a failure at the provider. */
function failedReturn(): Flow {
  const body = structuredClone(identifierVector.response.body) as unknown as Flow;
  delete body.flow_token;
  body.step!.messages = [
    {
      type: 'error',
      key: 'error.connection_failed',
      text: 'The sign-in with Google did not complete. Try again or use a different method.',
      context: { name: 'Google' },
    },
  ];
  return body;
}

describe('the contract vectors of the upstream sign-in', () => {
  it('have the vector format that the tests know', () => {
    expect(VECTOR_FORMAT).toBe(1);
    expect(CONNECTION_VECTORS.map((v) => v.id)).toEqual([
      'sign_in.native.identifier.connections',
      'sign_in.native.connection_return',
      'sign_in.browser.identifier.connections',
    ]);
  });

  it.each(CONNECTION_VECTORS.map((v) => [v.id, v] as const))('decode %s', async (_id, v) => {
    const client = new FlowClient({ mode: v.expect.flow.mode === 'native' ? 'native' : 'browser', fetch: mockFetch(response(v)) });
    expectFlow(await client.get(v.expect.flow.id), v);
  });
});

describe('redirectNodes and connectionStartUrl', () => {
  it('give the redirect nodes of a native step and their start URLs, with the same start value', () => {
    const flow = identifierVector.response.body as unknown as Flow;
    const nodes = redirectNodes(flow);
    expect(nodes.map((n) => [n.value, n.provider])).toEqual([
      ['con_01KCQ0Z4G8V6M3T9R2B7N5W1XN', 'google'],
      ['con_01KCQ0Z4G8V6M3T9R2B7N5W1XP', 'saml'],
    ]);
    const urls = nodes.map((n) => connectionStartUrl(n)!);
    expect(urls).toEqual(nodes.map((n) => n.url));
    const starts = urls.map((u) => new URL(u).searchParams.get('start'));
    expect(starts[0]).toBeTruthy();
    expect(starts[1]).toBe(starts[0]);
  });

  it('give no nodes for a step without connections, and ignore a redirect node without a URL', () => {
    expect(redirectNodes(returnVector.response.body as unknown as Flow)).toEqual([]);
    expect(redirectNodes({ id: 'f', type: 'sign_in', state: 'active', step: null })).toEqual([]);
    const flow = { id: 'f', type: 'sign_in', state: 'active', step: { name: 'identifier', nodes: [{ type: 'redirect', name: 'connection' }] } } as Flow;
    expect(redirectNodes(flow)).toEqual([]);
  });

  it('accept an https URL, and an http URL on localhost, 127.0.0.1 and [::1] only', () => {
    const node = (url: unknown) => ({ type: 'redirect', name: 'connection', value: 'con_1', provider: 'google', url }) as RedirectNode;
    for (const url of ['https://login.example.com/v1/flows/f/connections/c?start=s', 'http://localhost:8000/x', 'http://127.0.0.1:8000/x', 'http://[::1]:8000/x']) {
      expect(connectionStartUrl(node(url)), url).toBe(url);
    }
    for (const url of ['http://login.example.com/x', 'javascript:alert(1)', 'com.example.app:/x', '/v1/flows/f', '', 42, undefined]) {
      expect(connectionStartUrl(node(url)), String(url)).toBeUndefined();
    }
  });

  it('accept only a start URL with the origin of the issuer, if the issuer is given', () => {
    const node = (url: string) => ({ type: 'redirect', name: 'connection', value: 'con_1', provider: 'google', url }) as RedirectNode;
    const start = 'https://login.example.com/v1/flows/f/connections/c?start=s';
    expect(connectionStartUrl(node(start), 'https://login.example.com')).toBe(start);
    expect(connectionStartUrl(node(start), 'https://login.example.com/')).toBe(start);
    expect(connectionStartUrl(node('https://phish.example/login'), 'https://login.example.com')).toBeUndefined();
    expect(connectionStartUrl(node(start), 'not a url')).toBeUndefined();
    expect(connectionStartUrl(node(start), '')).toBe(start);
  });
});

describe('parseConnectionReturn', () => {
  it('reads flow and code from a private-use URI and from a claimed https URI', () => {
    expect(parseConnectionReturn(`${RETURN_TO}?flow=${FLOW_ID}&code=b25lLXRpbWU`)).toEqual({ flowId: FLOW_ID, code: 'b25lLXRpbWU' });
    expect(parseConnectionReturn(new URL(`https://app.example.com/callback?flow=${FLOW_ID}&code=abc`))).toEqual({ flowId: FLOW_ID, code: 'abc' });
  });

  it('keeps the query of return_to, and uses the parameters that OathID adds at the end', () => {
    expect(parseConnectionReturn(`https://app.example.com/callback?tab=1&code=app&flow=${FLOW_ID}&code=abc`)).toEqual({ flowId: FLOW_ID, code: 'abc' });
  });

  it('reads the error after a failure at the provider, and then gives no code', () => {
    expect(parseConnectionReturn(`${RETURN_TO}?flow=${FLOW_ID}&error=connection_failed`)).toEqual({ flowId: FLOW_ID, error: 'connection_failed' });
    expect(parseConnectionReturn(`${RETURN_TO}?code=app&flow=${FLOW_ID}&error=connection_failed`)).toEqual({ flowId: FLOW_ID, error: 'connection_failed' });
  });

  it('uses the code of OathID if the query of return_to has an error parameter', () => {
    expect(parseConnectionReturn(`${RETURN_TO}?error=none&flow=${FLOW_ID}&code=abc`)).toEqual({ flowId: FLOW_ID, code: 'abc' });
  });

  it('gives undefined for a URI that is not a return URI', () => {
    for (const uri of [`${RETURN_TO}?code=abc`, `${RETURN_TO}?flow=${FLOW_ID}`, `${RETURN_TO}?flow=&code=abc`, 'not a uri', '']) {
      expect(parseConnectionReturn(uri), uri).toBeUndefined();
    }
  });
});

describe('FlowClient.completeConnection', () => {
  it('submits the step connection_return with the code and the PKCE verifier of startNative', async () => {
    const done = { ...(returnVector.response.body as object), state: 'completed', step: null, result: { type: 'authorization_code', code: 'ac_1', state: null } };
    const fetch = mockFetch(response(identifierVector), response(returnVector), json(done));
    const client = new FlowClient({ mode: 'native', baseUrl: 'http://localhost:8000', fetch });
    const { flow, pkce } = await client.startNative({ type: 'sign_in', client_id: 'cli_sample', return_to: RETURN_TO });
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string)).toMatchObject({ return_to: RETURN_TO, mode: 'native' });
    expect(client.getCodeVerifier(flow.id)).toBe(pkce.verifier);

    /* The app opens the start URL in the system browser. The flow is then at the step connection_return. */
    const waiting = await client.get(flow.id);
    expect(waiting.step?.name).toBe(CONNECTION_RETURN_STEP);

    const next = await client.completeConnection(`${RETURN_TO}?flow=${flow.id}&code=b25lLXRpbWU`);
    expect(next.result).toMatchObject({ type: 'authorization_code', code: 'ac_1' });
    const [url, init] = fetch.mock.calls[2]!;
    expect(url).toBe(`http://localhost:8000/v1/flows/${FLOW_ID}/submit`);
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('omit');
    expect(headersOf(init)[FLOW_TOKEN_HEADER]).toBe(FLOW_TOKEN);
    expect(JSON.parse(init!.body as string)).toEqual({
      step: 'connection_return',
      values: { code: 'b25lLXRpbWU', code_verifier: pkce.verifier },
    });
  });

  it('reads the flow after the error connection_failed, and submits nothing', async () => {
    const fetch = mockFetch(json(failedReturn()));
    const client = new FlowClient({ mode: 'native', fetch });
    client.setFlowToken(FLOW_ID, FLOW_TOKEN);
    const flow = await client.completeConnection(`${RETURN_TO}?flow=${FLOW_ID}&error=connection_failed`);
    expect(flow.step?.name).toBe('identifier');
    expect(flow.step?.messages?.map((m) => m.key)).toEqual(['error.connection_failed']);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe(`/v1/flows/${FLOW_ID}`);
    expect(init?.method).toBe('GET');
    expect(headersOf(init)[FLOW_TOKEN_HEADER]).toBe(FLOW_TOKEN);
  });

  it('reads the flow, and submits nothing, for a parsed return with an error and a code', async () => {
    const fetch = mockFetch(json(failedReturn()));
    const client = new FlowClient({ mode: 'native', fetch });
    client.setCodeVerifier(FLOW_ID, 'v');
    await client.completeConnection({ flowId: FLOW_ID, code: 'c1', error: 'connection_failed' });
    expect(fetch.mock.calls[0]![1]?.method).toBe('GET');
  });

  it('uses a verifier and a flow token that the app restores after a restart, or the verifier of the options', async () => {
    const fetch = mockFetch(response(returnVector), response(returnVector));
    const client = new FlowClient({ mode: 'native', fetch });
    client.setFlowToken(FLOW_ID, FLOW_TOKEN);
    client.setCodeVerifier(FLOW_ID, 'restored-verifier');
    await client.completeConnection({ flowId: FLOW_ID, code: 'c1' });
    expect(JSON.parse(fetch.mock.calls[0]![1]!.body as string).values).toEqual({ code: 'c1', code_verifier: 'restored-verifier' });
    expect(headersOf(fetch.mock.calls[0]![1])[FLOW_TOKEN_HEADER]).toBe(FLOW_TOKEN);
    await client.completeConnection(`${RETURN_TO}?flow=${FLOW_ID}&code=c2`, { codeVerifier: 'given-verifier' });
    expect(JSON.parse(fetch.mock.calls[1]![1]!.body as string).values).toEqual({ code: 'c2', code_verifier: 'given-verifier' });
  });

  it('refuses a call without the verifier, with a URI that is not a return URI, and in browser mode', async () => {
    const fetch = mockFetch();
    const native = new FlowClient({ mode: 'native', fetch });
    await expect(native.completeConnection(`${RETURN_TO}?flow=${FLOW_ID}&code=c1`)).rejects.toMatchObject({ code: 'pkce_required' });
    await expect(native.completeConnection(`${RETURN_TO}?code=c1`)).rejects.toMatchObject({ code: 'connection_return_invalid' });
    await expect(native.completeConnection({ flowId: FLOW_ID })).rejects.toMatchObject({ code: 'connection_return_invalid' });
    const browser = new FlowClient({ fetch });
    await expect(browser.completeConnection(`${RETURN_TO}?flow=${FLOW_ID}&code=c1`)).rejects.toBeInstanceOf(OathIDError);
    await expect(browser.completeConnection(`${RETURN_TO}?flow=${FLOW_ID}&code=c1`)).rejects.toMatchObject({ code: 'native_only' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('forgets the verifier of a cancelled flow and of a flow that ended', async () => {
    const ended = { ...(returnVector.response.body as object), state: 'completed', step: null, result: { type: 'authorization_code', code: 'ac_1' } };
    const client = new FlowClient({ mode: 'native', fetch: mockFetch(new Response(null, { status: 204 }), response(returnVector), json(ended)) });
    client.setCodeVerifier(FLOW_ID, 'v');
    await client.cancel(FLOW_ID);
    expect(client.getCodeVerifier(FLOW_ID)).toBeUndefined();
    client.setCodeVerifier(FLOW_ID, 'v');
    await client.get(FLOW_ID);
    expect(client.getCodeVerifier(FLOW_ID)).toBe('v');
    await client.get(FLOW_ID);
    expect(client.getCodeVerifier(FLOW_ID)).toBeUndefined();
  });
});
