import { t } from '../i18n';
import { getApiKey } from '../auth';
import type {
  AuditEvent,
  Client,
  ClientCreate,
  ClientWithSecret,
  Credential,
  FlowDefinition,
  FlowDefinitionUpdate,
  FlowType,
  Identity,
  IdentityCreate,
  ListQuery,
  ListResponse,
  ProblemDetails,
  ProblemFieldError,
  RiskPolicy,
  RiskPolicyWrite,
  Session,
  Tenant,
  TenantCreate,
  TenantRead,
  Theme,
  ThemePatch,
  ThemeWrite,
  Webhook,
  WebhookCreate,
  WebhookTestResult,
  WebhookUpdate,
  WebhookWithSecret,
} from './types';

/** The base path of the Admin API. The app calls it on the same origin. */
export const ADMIN_API_BASE = '/admin/v1';

/** The page size for lists. */
export const PAGE_SIZE = '50';

/** The status of the problem `precondition_failed`: the resource changed after the read. */
export const PRECONDITION_FAILED = 412;

/** The status of the problem `precondition_required`: the update did not send If-Match. */
export const PRECONDITION_REQUIRED = 428;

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
  if (status === 0) return t('api.noAnswer');
  if (status === 401) return t('api.unauthenticated');
  if (status === 403) return t('api.forbidden');
  if (status === 404) return t('api.notFound');
  if (status === PRECONDITION_FAILED) return t('api.changed');
  if (status >= 500) return t('api.serverError');
  return t('api.failedStatus', { status });
}

/** Change any thrown value to an AdminApiError. */
export function toApiError(error: unknown): AdminApiError {
  if (error instanceof AdminApiError) return error;
  return new AdminApiError(0, {
    title: t('api.unexpected'),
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
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: ListQuery | undefined;
  body?: unknown;
  /** The media type of the body. The default is application/json. */
  contentType?: 'application/json' | 'application/merge-patch+json' | 'application/x-ndjson';
  /** One key for each submit attempt. The client makes one if it is not given. */
  idempotencyKey?: string;
  /** The ETag of the resource for an update. The client sends it in If-Match. */
  ifMatch?: string | null;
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

/** A resource and its version. Send the ETag in If-Match with an update of the resource. */
export interface Tagged<T> {
  data: T;
  /** The ETag header of the response, or null if the response has none. */
  etag: string | null;
}

/** Tell if an error is a 412 response: a different person changed the resource after the read. */
export function isConflict(error: unknown): boolean {
  return error instanceof AdminApiError && error.status === PRECONDITION_FAILED;
}

/** Tell if an error is a 428 response: the update did not send the ETag of the resource. */
export function isVersionMissing(error: unknown): boolean {
  return error instanceof AdminApiError && error.status === PRECONDITION_REQUIRED;
}

/** Send a request to the Admin API. Return the body and the ETag. Throw an AdminApiError if the request is not successful. */
export async function apiRequestTagged<T>(path: string, options: RequestOptions = {}): Promise<Tagged<T>> {
  const method = options.method ?? 'GET';
  const key = options.apiKey ?? getApiKey();
  const headers: Record<string, string> = { Accept: 'application/json, application/problem+json' };
  if (key) headers.Authorization = `Bearer ${key}`;
  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = options.contentType ?? 'application/json';
    // A file goes as it is, for example the NDJSON file of an identity import.
    body = options.body instanceof Blob ? options.body : JSON.stringify(options.body);
  }
  if (method === 'POST') {
    headers['Idempotency-Key'] = options.idempotencyKey ?? crypto.randomUUID();
  }
  if (options.ifMatch) {
    headers['If-Match'] = options.ifMatch;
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
    throw new AdminApiError(0, { detail: t('api.network') });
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
  return { data: data as T, etag: response.headers.get('ETag') };
}

/** Send a request to the Admin API. Throw an AdminApiError if it fails. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return (await apiRequestTagged<T>(path, options)).data;
}

const seg = encodeURIComponent;

/** The calls that the admin app uses. */
export const api = {
  // The role support_agent gets a TenantSummary for each tenant (oathid/sdk-node#114).
  listTenants: (query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<TenantRead>>('/tenants', { query, signal }),
  getTenant: (tenantId: string, signal?: AbortSignal) =>
    apiRequest<TenantRead>(`/tenants/${seg(tenantId)}`, { signal }),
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

  // The configuration resources (oathid/sdk-node#14). Each read gives the ETag, and each update sends it in If-Match.
  listThemes: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Theme>>(`/tenants/${seg(tenantId)}/themes`, { query, signal }),
  getTheme: (tenantId: string, themeId: string, signal?: AbortSignal) =>
    apiRequestTagged<Theme>(`/tenants/${seg(tenantId)}/themes/${seg(themeId)}`, { signal }),
  createTheme: (tenantId: string, body: ThemeWrite, idempotencyKey: string) =>
    apiRequest<Theme>(`/tenants/${seg(tenantId)}/themes`, { method: 'POST', body, idempotencyKey }),
  // A JSON Merge Patch (RFC 7396): null removes a member.
  updateTheme: (tenantId: string, themeId: string, patch: ThemePatch, etag: string | null) =>
    apiRequestTagged<Theme>(`/tenants/${seg(tenantId)}/themes/${seg(themeId)}`, {
      method: 'PATCH',
      body: patch,
      contentType: 'application/merge-patch+json',
      ifMatch: etag,
    }),
  deleteTheme: (tenantId: string, themeId: string) =>
    apiRequest<void>(`/tenants/${seg(tenantId)}/themes/${seg(themeId)}`, { method: 'DELETE' }),

  getRiskPolicy: (tenantId: string, signal?: AbortSignal) =>
    apiRequestTagged<RiskPolicy>(`/tenants/${seg(tenantId)}/risk-policy`, { signal }),
  updateRiskPolicy: (tenantId: string, body: RiskPolicyWrite, etag: string | null) =>
    apiRequestTagged<RiskPolicy>(`/tenants/${seg(tenantId)}/risk-policy`, { method: 'PUT', body, ifMatch: etag }),

  getFlowDefinition: (tenantId: string, flowType: FlowType, signal?: AbortSignal) =>
    apiRequestTagged<FlowDefinition>(`/tenants/${seg(tenantId)}/flow-definitions/${seg(flowType)}`, { signal }),
  updateFlowDefinition: (tenantId: string, flowType: FlowType, body: FlowDefinitionUpdate, etag: string | null) =>
    apiRequestTagged<FlowDefinition>(`/tenants/${seg(tenantId)}/flow-definitions/${seg(flowType)}`, {
      method: 'PUT',
      body,
      ifMatch: etag,
    }),

  listWebhooks: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Webhook>>(`/tenants/${seg(tenantId)}/webhooks`, { query, signal }),
  getWebhook: (tenantId: string, webhookId: string, signal?: AbortSignal) =>
    apiRequestTagged<Webhook>(`/tenants/${seg(tenantId)}/webhooks/${seg(webhookId)}`, { signal }),
  createWebhook: (tenantId: string, body: WebhookCreate, idempotencyKey: string) =>
    apiRequest<WebhookWithSecret>(`/tenants/${seg(tenantId)}/webhooks`, { method: 'POST', body, idempotencyKey }),
  updateWebhook: (tenantId: string, webhookId: string, patch: WebhookUpdate, etag: string | null) =>
    apiRequestTagged<Webhook>(`/tenants/${seg(tenantId)}/webhooks/${seg(webhookId)}`, {
      method: 'PATCH',
      body: patch,
      contentType: 'application/merge-patch+json',
      ifMatch: etag,
    }),
  deleteWebhook: (tenantId: string, webhookId: string) =>
    apiRequest<void>(`/tenants/${seg(tenantId)}/webhooks/${seg(webhookId)}`, { method: 'DELETE' }),
  testWebhook: (tenantId: string, webhookId: string, idempotencyKey: string) =>
    apiRequest<WebhookTestResult>(`/tenants/${seg(tenantId)}/webhooks/${seg(webhookId)}/test`, {
      method: 'POST',
      idempotencyKey,
    }),
};
