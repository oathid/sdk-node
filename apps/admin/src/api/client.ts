import { getApiKey } from '../auth';
import type {
  AuditEvent,
  Client,
  ClientCreate,
  ClientWithSecret,
  Credential,
  Identity,
  IdentityCreate,
  ListQuery,
  ListResponse,
  ProblemDetails,
  ProblemFieldError,
  Session,
  Tenant,
  TenantCreate,
} from './types';

/** The base path of the Admin API. The app calls it on the same origin. */
export const ADMIN_API_BASE = '/admin/v1';

/** The page size for lists. */
export const PAGE_SIZE = '50';

/** An error from the Admin API. It holds the fields of the problem. */
export class AdminApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string | undefined;
  readonly code: string | undefined;
  readonly traceId: string | undefined;
  readonly fieldErrors: ProblemFieldError[];
  readonly problem: ProblemDetails;

  constructor(status: number, problem: ProblemDetails) {
    const title = typeof problem.title === 'string' && problem.title ? problem.title : defaultTitle(status);
    super(title);
    this.name = 'AdminApiError';
    this.status = status;
    this.title = title;
    this.detail = typeof problem.detail === 'string' ? problem.detail : undefined;
    this.code = typeof problem.code === 'string' ? problem.code : undefined;
    this.traceId = typeof problem.trace_id === 'string' ? problem.trace_id : undefined;
    this.fieldErrors = Array.isArray(problem.errors)
      ? problem.errors.filter((e): e is ProblemFieldError => typeof e?.pointer === 'string')
      : [];
    this.problem = problem;
  }
}

function defaultTitle(status: number): string {
  if (status === 0) return 'The server did not answer.';
  if (status === 401) return 'The API key is not valid.';
  if (status === 403) return 'The API key does not give access to this item.';
  if (status === 404) return 'The item does not exist.';
  if (status >= 500) return 'The server has a problem.';
  return `The request failed with status ${status}.`;
}

/** Change any thrown value to an AdminApiError. */
export function toApiError(error: unknown): AdminApiError {
  if (error instanceof AdminApiError) return error;
  return new AdminApiError(0, {
    title: 'An unexpected error occurred.',
    detail: error instanceof Error ? error.message : String(error),
  });
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

let unauthorizedHandler: (() => void) | null = null;

/** Set the function that runs when the API sends 401. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export interface RequestOptions {
  method?: 'GET' | 'POST';
  query?: ListQuery | undefined;
  body?: unknown;
  /** One key for each submit attempt. The client makes one if it is not given. */
  idempotencyKey?: string;
  /** Use this key, not the stored key. The sign-in page uses this. */
  apiKey?: string;
  /** Set to false to keep the user on the page when the API sends 401. */
  redirectOn401?: boolean;
  signal?: AbortSignal | undefined;
}

export function buildUrl(path: string, query?: ListQuery): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') params.append(name, value);
  }
  const search = params.toString();
  return `${ADMIN_API_BASE}${path}${search ? `?${search}` : ''}`;
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** Send a request to the Admin API. Throw an AdminApiError if it fails. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const key = options.apiKey ?? getApiKey();
  const headers: Record<string, string> = { Accept: 'application/json, application/problem+json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (method === 'POST') {
    headers['Idempotency-Key'] = options.idempotencyKey ?? crypto.randomUUID();
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body,
      credentials: 'omit',
      cache: 'no-store',
      signal: options.signal,
    });
  } catch (error) {
    if (isAbortError(error)) throw error;
    throw new AdminApiError(0, { detail: 'Make sure that the network connection operates. Then try again.' });
  }

  const data = await readBody(response);
  if (!response.ok) {
    const problem = data && typeof data === 'object' && !Array.isArray(data) ? (data as ProblemDetails) : {};
    const error = new AdminApiError(response.status, problem);
    if (response.status === 401 && options.redirectOn401 !== false) {
      unauthorizedHandler?.();
    }
    throw error;
  }
  return data as T;
}

const seg = encodeURIComponent;

/** The calls that the admin app uses. */
export const api = {
  listTenants: (query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Tenant>>('/tenants', { query, signal }),
  getTenant: (tenantId: string, signal?: AbortSignal) =>
    apiRequest<Tenant>(`/tenants/${seg(tenantId)}`, { signal }),
  createTenant: (body: TenantCreate, idempotencyKey: string) =>
    apiRequest<Tenant>('/tenants', { method: 'POST', body, idempotencyKey }),

  listClients: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Client>>(`/tenants/${seg(tenantId)}/clients`, { query, signal }),
  getClient: (tenantId: string, clientId: string, signal?: AbortSignal) =>
    apiRequest<Client>(`/tenants/${seg(tenantId)}/clients/${seg(clientId)}`, { signal }),
  createClient: (tenantId: string, body: ClientCreate, idempotencyKey: string) =>
    apiRequest<ClientWithSecret>(`/tenants/${seg(tenantId)}/clients`, { method: 'POST', body, idempotencyKey }),

  listIdentities: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Identity>>(`/tenants/${seg(tenantId)}/identities`, { query, signal }),
  getIdentity: (tenantId: string, identityId: string, signal?: AbortSignal) =>
    apiRequest<Identity>(`/tenants/${seg(tenantId)}/identities/${seg(identityId)}`, { signal }),
  createIdentity: (tenantId: string, body: IdentityCreate, idempotencyKey: string) =>
    apiRequest<Identity>(`/tenants/${seg(tenantId)}/identities`, { method: 'POST', body, idempotencyKey }),
  listCredentials: (tenantId: string, identityId: string, signal?: AbortSignal) =>
    apiRequest<ListResponse<Credential>>(
      `/tenants/${seg(tenantId)}/identities/${seg(identityId)}/credentials`,
      { signal },
    ),
  // The API returns only active sessions by default. The read page shows all, with a status.
  listSessions: (tenantId: string, identityId: string, signal?: AbortSignal) =>
    apiRequest<ListResponse<Session>>(`/tenants/${seg(tenantId)}/identities/${seg(identityId)}/sessions`, {
      query: { limit: PAGE_SIZE, active: 'false' },
      signal,
    }),

  listAuditEvents: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<AuditEvent>>(`/tenants/${seg(tenantId)}/audit-events`, { query, signal }),
};
