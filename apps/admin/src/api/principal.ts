import { t } from '../i18n';
import { AdminApiError, apiRequest } from './client';
import type { ApiObject } from './types';

/**
 * The credential of the requests of the admin app: `GET /admin/v1/me` (admin.yaml, Principal).
 * The app keeps it in memory only. The role of an unknown value gets no permission.
 */
export interface Principal extends ApiObject {
  /** The type of the credential, for example "api_key". A server of a subsequent release can send a different value. */
  type: string;
  id: string;
  name: string;
  role: string;
  /** The assigned tenants. `["*"]` gives access to all tenants. An owner key has an empty list and all tenants. */
  tenant_ids: string[];
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Make a principal from the response body. A member with an incorrect type becomes empty. */
export function toPrincipal(body: unknown): Principal {
  const value = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const tenants = Array.isArray(value.tenant_ids) ? value.tenant_ids.filter((id): id is string => typeof id === 'string') : [];
  return { ...value, type: text(value.type), id: text(value.id), name: text(value.name), role: text(value.role), tenant_ids: tenants };
}

export interface PrincipalRequest {
  /** Use this key, not the stored key. The sign-in page uses this. */
  apiKey?: string;
  /** Set to false to keep the user on the page when the API sends 401. */
  redirectOn401?: boolean;
  signal?: AbortSignal;
}

/**
 * Read the credential of the API key: `GET /me`. A server without this operation sends 404.
 * Then the function gives null, and the app shows all actions. The Admin API examines the
 * role of each request.
 */
export async function readPrincipal(options: PrincipalRequest = {}): Promise<Principal | null> {
  let body: unknown;
  try {
    body = await apiRequest<unknown>('/me', options);
  } catch (error) {
    if (error instanceof AdminApiError && error.status === 404) return null;
    throw error;
  }
  // A body without a role, for example a page of a proxy, is not a credential. Show an error.
  const role = body && typeof body === 'object' ? (body as Record<string, unknown>).role : undefined;
  if (typeof role !== 'string') {
    throw new AdminApiError(0, { title: t('api.unexpected'), detail: t('principal.invalid') });
  }
  return toPrincipal(body);
}
