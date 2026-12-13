import { NetworkError, OathIdError, errorFromResponse } from './errors.js';
import { createPkcePair, type PkcePair } from './pkce.js';
import { newTraceId, traceparent } from './trace.js';
import type { Flow, FlowMode, FlowType, FlowNode, Message, Session, StartFlowRequest, SubmitValues, Theme } from './types.js';

export const CSRF_HEADER = 'X-OathID-CSRF';
export const FLOW_TOKEN_HEADER = 'X-OathID-Flow-Token';
export const TRACEPARENT_HEADER = 'traceparent';

export interface FlowClientOptions {
  /** The issuer URL of the tenant. The default is the origin of the page. */
  baseUrl?: string;
  /** The default is `browser`. */
  mode?: FlowMode;
  /** Replace the global `fetch`, for example in tests. */
  fetch?: typeof fetch;
  /** More headers for each request. */
  headers?: Record<string, string>;
  /** Send a W3C `traceparent` header on each request. The default is true. */
  tracing?: boolean;
}

/** A reference to the current step of a flow. */
export interface StepRef {
  id: string;
  step: string;
}

/** The body of a native start. The SDK adds the mode and the PKCE challenge. */
export interface NativeStartRequest {
  type: FlowType;
  client_id: string;
  return_to?: string;
  [extra: string]: unknown;
}

/** The result of `startNative`: the flow and the PKCE pair. Keep the verifier for the token request. */
export interface NativeStart {
  flow: Flow;
  pkce: PkcePair;
}

function isFlow(value: unknown): value is Flow {
  return typeof value === 'object' && value !== null && typeof (value as Flow).id === 'string' && 'state' in value;
}

/**
 * A client of the Flow API.
 *
 * Browser mode sends the flow cookie and the `X-OathID-CSRF` header.
 * Native mode sends the `X-OathID-Flow-Token` header and no cookie.
 */
export class FlowClient {
  readonly mode: FlowMode;
  readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly extraHeaders: Record<string, string>;
  private readonly tracing: boolean;
  private readonly traceIds = new Map<string, string>();
  private readonly csrfTokens = new Map<string, string>();
  private readonly flowTokens = new Map<string, string>();

  constructor(options: FlowClientOptions = {}) {
    this.mode = options.mode ?? 'browser';
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    const f = options.fetch ?? globalThis.fetch;
    if (typeof f !== 'function') {
      throw new OathIdError('fetch_unavailable', 'The global fetch function is not available.');
    }
    this.fetchFn = f.bind(globalThis);
    this.extraHeaders = { ...options.headers };
    this.tracing = options.tracing ?? true;
  }

  /** The trace ID of a flow: all requests of the flow send it in `traceparent`. */
  traceId(flowId: string): string | undefined {
    return this.traceIds.get(flowId);
  }

  /** Start a flow. In native mode, the request must contain a PKCE `code_challenge`. */
  async start(request: StartFlowRequest): Promise<Flow> {
    const body: StartFlowRequest = { ...request, mode: request.mode ?? this.mode };
    if (body.mode === 'native' && !body.code_challenge) {
      throw new OathIdError('pkce_required', 'A native flow needs a PKCE code_challenge. Use startNative().');
    }
    if (body.code_challenge && !body.code_challenge_method) {
      body.code_challenge_method = 'S256';
    }
    const traceId = newTraceId();
    const flow = await this.request<Flow>('POST', '/v1/flows', { body, traceId });
    if (flow && typeof flow.id === 'string' && !this.traceIds.has(flow.id)) {
      this.traceIds.set(flow.id, traceId);
    }
    this.remember(flow);
    return flow;
  }

  /** Start a native flow with a new PKCE pair. */
  async startNative(request: NativeStartRequest): Promise<NativeStart> {
    const pkce = await createPkcePair();
    const flow = await this.start({
      ...request,
      mode: 'native',
      code_challenge: pkce.challenge,
      code_challenge_method: pkce.method,
    });
    return { flow, pkce };
  }

  /** Read the current state of a flow. */
  async get(flowId: string): Promise<Flow> {
    const flow = await this.request<Flow>('GET', `/v1/flows/${encodeURIComponent(flowId)}`, { flowId });
    this.remember(flow);
    return flow;
  }

  /**
   * Send the values of the current step.
   *
   * If the values are not correct, the server returns the flow with messages in the nodes.
   * This function then returns that flow and does not throw. Use `flowMessages` to read them.
   */
  async submit(flow: Flow | StepRef, values: SubmitValues): Promise<Flow> {
    const flowId = flow.id;
    const step = typeof flow.step === 'string' ? flow.step : flow.step?.name;
    if (!step) {
      throw new OathIdError('no_step', 'The flow has no current step.');
    }
    if ('csrf_token' in flow && typeof flow.csrf_token === 'string') {
      this.csrfTokens.set(flowId, flow.csrf_token);
    }
    const next = await this.request<Flow>('POST', `/v1/flows/${encodeURIComponent(flowId)}/submit`, {
      flowId,
      body: { step, values },
      flowOn400: true,
      csrf: true,
    });
    this.remember(next);
    return next;
  }

  /** Cancel a flow. */
  async cancel(flowId: string): Promise<void> {
    await this.request<void>('DELETE', `/v1/flows/${encodeURIComponent(flowId)}`, { flowId, csrf: true });
    this.csrfTokens.delete(flowId);
    this.flowTokens.delete(flowId);
  }

  /** Read the current session. Returns `null` if no session exists. */
  async session(): Promise<Session | null> {
    try {
      return await this.request<Session>('GET', '/v1/session', {});
    } catch (error) {
      if (error instanceof OathIdError && 'status' in error && (error.status === 401 || error.status === 404)) {
        return null;
      }
      throw error;
    }
  }

  /** Sign out from the current session. */
  async signOut(): Promise<void> {
    await this.request<void>('DELETE', '/v1/session', {});
  }

  /** Read the theme of a client. */
  async theme(clientId?: string): Promise<Theme> {
    const query = clientId ? `?client_id=${encodeURIComponent(clientId)}` : '';
    return this.request<Theme>('GET', `/v1/theme${query}`, {});
  }

  /** Native mode: give the flow token of a flow, for example after the app restarts. */
  setFlowToken(flowId: string, token: string): void {
    this.flowTokens.set(flowId, token);
  }

  /** Native mode: read the flow token of a flow. */
  getFlowToken(flowId: string): string | undefined {
    return this.flowTokens.get(flowId);
  }

  private remember(flow: Flow): void {
    if (!isFlow(flow)) {
      return;
    }
    if (typeof flow.csrf_token === 'string' && flow.csrf_token) {
      this.csrfTokens.set(flow.id, flow.csrf_token);
    }
    if (typeof flow.flow_token === 'string' && flow.flow_token) {
      this.flowTokens.set(flow.id, flow.flow_token);
    }
  }

  private async request<T>(
    method: string,
    path: string,
    opts: { body?: unknown; flowId?: string; flowOn400?: boolean; csrf?: boolean; traceId?: string },
  ): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json', ...this.extraHeaders };
    let traceId = opts.traceId;
    if (this.tracing) {
      if (!traceId && opts.flowId) {
        traceId = this.traceIds.get(opts.flowId) ?? newTraceId();
        this.traceIds.set(opts.flowId, traceId);
      }
      traceId ??= newTraceId();
      headers[TRACEPARENT_HEADER] = traceparent(traceId);
    }
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.mode === 'browser' && opts.csrf && opts.flowId) {
      const csrf = this.csrfTokens.get(opts.flowId);
      if (csrf) {
        headers[CSRF_HEADER] = csrf;
      }
    }
    if (this.mode === 'native' && opts.flowId) {
      const token = this.flowTokens.get(opts.flowId);
      if (token) {
        headers[FLOW_TOKEN_HEADER] = token;
      }
    }
    const init: RequestInit = {
      method,
      headers,
      credentials: this.mode === 'browser' ? 'include' : 'omit',
    };
    if (opts.body !== undefined) {
      init.body = JSON.stringify(opts.body);
    }
    let response: Response;
    try {
      response = await this.fetchFn(this.baseUrl + path, init);
    } catch (error) {
      throw new NetworkError(error);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    if (response.ok) {
      const text = await response.text();
      return (text ? JSON.parse(text) : undefined) as T;
    }
    if (opts.flowOn400 && response.status === 400) {
      const type = response.headers.get('Content-Type') ?? '';
      if (!type.includes('problem+json')) {
        const body: unknown = await response
          .clone()
          .json()
          .catch(() => undefined);
        if (isFlow(body)) {
          return body as T;
        }
      }
    }
    throw await errorFromResponse(response, this.tracing ? traceId : undefined);
  }
}

/** Return the messages of the step and of all nodes. */
export function flowMessages(flow: Flow): Message[] {
  const out: Message[] = [...(flow.step?.messages ?? [])];
  for (const node of flow.step?.nodes ?? []) {
    out.push(...((node as FlowNode).messages ?? []));
  }
  return out;
}

/** Return true if the step or a node has an error message. */
export function hasErrors(flow: Flow): boolean {
  return flowMessages(flow).some((m) => m.type === 'error');
}
