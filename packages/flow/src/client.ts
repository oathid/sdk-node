import { CONNECTION_RETURN_STEP, parseConnectionReturn, type ConnectionReturn } from './connections';
import { CsrfInvalidError, NetworkError, OathIDError, errorFromResponse } from './errors';
import { createPkcePair, type PkcePair } from './pkce';
import { newTraceId, traceparent } from './trace';
import type {
  DevicePage,
  Flow,
  FlowMode,
  FlowType,
  FlowNode,
  LinkPreview,
  LinkResult,
  Message,
  Session,
  SessionPage,
  StartFlowRequest,
  SubmitValues,
  Theme,
} from './types';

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

/** The options of `listSessions`. */
export interface ListSessionsOptions {
  /** The `next_cursor` of the page before. */
  cursor?: string;
  /** The maximum number of items on the page: 1 to 200. The server default is 50. */
  limit?: number;
}

/** The options of `listDevices`. */
export interface ListDevicesOptions {
  /** The `next_cursor` of the page before. */
  cursor?: string;
  /** The maximum number of items on the page: 1 to 200. The server default is 50. */
  limit?: number;
}

/* The query of a list request: `?cursor=...&limit=...`, or an empty string. */
function pageQuery(options: { cursor?: string; limit?: number }): string {
  const query = new URLSearchParams();
  if (options.cursor) {
    query.set('cursor', options.cursor);
  }
  if (options.limit !== undefined) {
    query.set('limit', String(options.limit));
  }
  const search = query.toString();
  return search ? `?${search}` : '';
}

/* A list page with a `data` array and a `next_cursor` that is a string or null. */
function listPage<T extends { data: unknown[]; next_cursor: string | null }>(page: T | undefined): T {
  return {
    ...(page as T),
    data: Array.isArray(page?.data) ? page.data : [],
    next_cursor: typeof page?.next_cursor === 'string' && page.next_cursor ? page.next_cursor : null,
  };
}

/** The result of `exportData`: the file and its name. */
export interface DataExport {
  /** The JSON document of the export (`IdentityExport`), as a file. */
  data: Blob;
  /** The file name from `Content-Disposition`, else `oathid-export.json`. */
  filename: string;
}

/**
 * The result of `startNative`: the flow and the PKCE pair. Keep the verifier for the token
 * request, and for the step `connection_return` of an upstream sign-in.
 */
export interface NativeStart {
  flow: Flow;
  pkce: PkcePair;
}

/** The options of `completeConnection`. */
export interface CompleteConnectionOptions {
  /**
   * The PKCE verifier of the `code_challenge` of the start of the flow. The default is the
   * verifier of `startNative()` or of `setCodeVerifier()`.
   */
  codeVerifier?: string;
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
  private readonly codeVerifiers = new Map<string, string>();
  private sessionCsrfToken: string | undefined;

  constructor(options: FlowClientOptions = {}) {
    this.mode = options.mode ?? 'browser';
    this.baseUrl = (options.baseUrl ?? '').replace(/\/+$/, '');
    const f = options.fetch ?? globalThis.fetch;
    if (typeof f !== 'function') {
      throw new OathIDError('fetch_unavailable', 'The global fetch function is not available.');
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
      throw new OathIDError('pkce_required', 'A native flow needs a PKCE code_challenge. Use startNative().');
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
    if (isFlow(flow)) {
      this.codeVerifiers.set(flow.id, pkce.verifier);
    }
    return { flow, pkce };
  }

  /**
   * Native mode: continue a flow after an upstream sign-in. The app opens the start URL of
   * a `redirect` node in the system browser (see `connectionStartUrl`). Then OathID sends
   * the browser to the `return_to` of the flow. Give that return URI to this function:
   *
   * - With `code`: the function submits the step `connection_return` with `code` and the
   *   PKCE `code_verifier` of the start of the flow.
   * - With `error` (for example `connection_failed`): the function reads the flow. The step
   *   of the `redirect` nodes (`identifier`, or `step_up` for a step-up) then has the step
   *   message `error.connection_failed`.
   *
   * The function returns the next flow: the next step or the result. If the person closes
   * the system browser, submit `action` = `cancel` in the step `connection_return`.
   */
  async completeConnection(returnUri: string | URL | ConnectionReturn, options: CompleteConnectionOptions = {}): Promise<Flow> {
    if (this.mode !== 'native') {
      throw new OathIDError('native_only', 'Only a native flow gets a return URI. A browser flow returns to the UI.');
    }
    const parsed = typeof returnUri === 'object' && 'flowId' in returnUri ? returnUri : parseConnectionReturn(returnUri);
    if (!parsed?.flowId || (!parsed.code && !parsed.error)) {
      throw new OathIDError('connection_return_invalid', 'The return URI must have the query parameter flow, with code or error.');
    }
    if (parsed.error || !parsed.code) {
      return this.get(parsed.flowId);
    }
    const codeVerifier = options.codeVerifier ?? this.codeVerifiers.get(parsed.flowId);
    if (!codeVerifier) {
      throw new OathIDError(
        'pkce_required',
        'The step connection_return needs the PKCE verifier of the start of the flow. Use setCodeVerifier().',
      );
    }
    return this.submit({ id: parsed.flowId, step: CONNECTION_RETURN_STEP }, { code: parsed.code, code_verifier: codeVerifier });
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
      throw new OathIDError('no_step', 'The flow has no current step.');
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
    this.codeVerifiers.delete(flowId);
  }

  /**
   * Read the current session. Returns `null` if no session exists (401). Each other error,
   * for example a 404, throws.
   * In browser mode, the SDK keeps the `csrf_token` of the response for `signOut`, `revokeSession`
   * and `revokeDevice`.
   */
  async session(): Promise<Session | null> {
    try {
      const session = await this.request<Session>('GET', '/v1/session', {});
      this.sessionCsrfToken = typeof session?.csrf_token === 'string' && session.csrf_token ? session.csrf_token : undefined;
      return session;
    } catch (error) {
      if (error instanceof OathIDError && 'status' in error && error.status === 401) {
        this.sessionCsrfToken = undefined;
        return null;
      }
      throw error;
    }
  }

  /*
   * Browser mode: the CSRF token of the session (record 0024). If the SDK does not have it,
   * it reads `GET /v1/session` first. Native mode sends no header.
   */
  private async sessionCsrf(): Promise<string | undefined> {
    if (this.mode !== 'browser') {
      return undefined;
    }
    if (!this.sessionCsrfToken) {
      /* If the read fails, send the request without the header. The server then decides. */
      await this.session().catch(() => undefined);
    }
    return this.sessionCsrfToken;
  }

  /**
   * Sign out from the current session. In browser mode, the SDK sends the `csrf_token` of
   * `GET /v1/session` in the `X-OathID-CSRF` header. It reads the session first if necessary.
   */
  async signOut(): Promise<void> {
    await this.sessionDelete('/v1/session');
    this.sessionCsrfToken = undefined;
  }

  /**
   * Read a page of the sessions of the signed-in person (`GET /v1/sessions`).
   * Without a session, the server returns 401: the SDK throws a `ProblemError`.
   */
  async listSessions(options: ListSessionsOptions = {}): Promise<SessionPage> {
    return listPage(await this.request<SessionPage>('GET', `/v1/sessions${pageQuery(options)}`, {}));
  }

  /**
   * End a session of the signed-in person (`DELETE /v1/sessions/{session_id}`).
   * A session of a different person gives a `ProblemError` with the status 404.
   * As `signOut`, this request sends the cookie and the CSRF token of the session.
   */
  async revokeSession(sessionId: string): Promise<void> {
    await this.sessionDelete(`/v1/sessions/${encodeURIComponent(sessionId)}`);
  }

  /**
   * Read a page of the known devices of the signed-in person (`GET /v1/devices`), the
   * newest first. The item of the device cookie of this browser has `current: true`.
   * Without a session, the server returns 401: the SDK throws a `ProblemError`.
   */
  async listDevices(options: ListDevicesOptions = {}): Promise<DevicePage> {
    return listPage(await this.request<DevicePage>('GET', `/v1/devices${pageQuery(options)}`, {}));
  }

  /**
   * Revoke a known device of the signed-in person (`DELETE /v1/devices/{device_id}`).
   * Then the device cookie of that browser uses the shared counters of the email address
   * again. The sessions stay. For the current device, the server also removes the device
   * cookie of this browser. An unknown, foreign, revoked or expired device gives a
   * `ProblemError` with the status 404. As `signOut`, this request sends the cookie and
   * the CSRF token of the session.
   */
  async revokeDevice(deviceId: string): Promise<void> {
    await this.sessionDelete(`/v1/devices/${encodeURIComponent(deviceId)}`);
  }

  /**
   * Download the data of the signed-in person (`GET /v1/session/export`, record 0023).
   * Without a recent sign-in, the server returns 403: the SDK throws a
   * `ReauthenticationRequiredError`. Start a `step_up` flow, then call this function again.
   */
  async exportData(): Promise<DataExport> {
    const headers: Record<string, string> = { Accept: 'application/json', ...this.extraHeaders };
    const traceId = this.tracing ? newTraceId() : undefined;
    if (traceId) {
      headers[TRACEPARENT_HEADER] = traceparent(traceId);
    }
    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/v1/session/export`, {
        method: 'GET',
        headers,
        credentials: this.mode === 'browser' ? 'include' : 'omit',
      });
    } catch (error) {
      throw new NetworkError(error);
    }
    if (!response.ok) {
      throw await errorFromResponse(response, traceId);
    }
    const disposition = response.headers.get('Content-Disposition') ?? '';
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    return { data: await response.blob(), filename: match?.[1] ?? 'oathid-export.json' };
  }

  /* A DELETE of a session with the CSRF token. After `403 csrf_invalid`, read the token again and try one more time. */
  private async sessionDelete(path: string): Promise<void> {
    try {
      await this.request<void>('DELETE', path, { csrfToken: await this.sessionCsrf() });
    } catch (error) {
      if (this.mode !== 'browser' || !(error instanceof CsrfInvalidError)) {
        throw error;
      }
      this.sessionCsrfToken = undefined;
      await this.request<void>('DELETE', path, { csrfToken: await this.sessionCsrf() });
    }
  }

  /** Read the theme of a client. */
  async theme(clientId?: string): Promise<Theme> {
    const query = clientId ? `?client_id=${encodeURIComponent(clientId)}` : '';
    return this.request<Theme>('GET', `/v1/theme${query}`, {});
  }

  /**
   * Preview the token of a magic link (`POST /v1/links` with the token alone). The token
   * stays valid. The response has the masked email address of the flow, the flow type, and
   * the `client_id` and the `return_to` of the flow.
   * An unknown, expired or used token gives a `FlowExpiredError`: its `problem` can have
   * the `client_id` and the `return_to` of the flow. Do not keep the token in a log or a
   * storage.
   */
  async previewLink(token: string): Promise<LinkPreview> {
    return this.request<LinkPreview>('POST', '/v1/links', { body: { token } });
  }

  /**
   * Use the token of a magic link (`POST /v1/links` with `confirm` = `true`). The response
   * sets a new flow cookie: this browser gets the flow and its session. Read the flow at the
   * UI path of its type. The errors are the errors of `previewLink`.
   */
  async useLink(token: string): Promise<LinkResult> {
    return this.request<LinkResult>('POST', '/v1/links', { body: { token, confirm: true } });
  }

  /** Native mode: give the flow token of a flow, for example after the app restarts. */
  setFlowToken(flowId: string, token: string): void {
    this.flowTokens.set(flowId, token);
  }

  /** Native mode: read the flow token of a flow. */
  getFlowToken(flowId: string): string | undefined {
    return this.flowTokens.get(flowId);
  }

  /**
   * Native mode: give the PKCE verifier of a flow, for example after the app restarts while
   * the system browser shows the provider. `completeConnection` sends it.
   */
  setCodeVerifier(flowId: string, verifier: string): void {
    this.codeVerifiers.set(flowId, verifier);
  }

  /** Native mode: read the PKCE verifier of a flow. */
  getCodeVerifier(flowId: string): string | undefined {
    return this.codeVerifiers.get(flowId);
  }

  private remember(flow: Flow): void {
    if (!isFlow(flow)) {
      return;
    }
    if (flow.state === 'completed' || flow.state === 'failed' || flow.state === 'expired') {
      /* Only an active flow can get the step connection_return. */
      this.codeVerifiers.delete(flow.id);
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
    opts: {
      body?: unknown;
      flowId?: string;
      flowOn400?: boolean;
      csrf?: boolean;
      csrfToken?: string | undefined;
      traceId?: string;
    },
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
    if (this.mode === 'browser' && opts.csrfToken) {
      headers[CSRF_HEADER] = opts.csrfToken;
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
