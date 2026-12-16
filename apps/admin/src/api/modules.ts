import { t } from '../i18n';
import { AdminApiError, apiRequest, apiRequestTagged, type Tagged } from './client';
import { isFullTenant } from './types';
import type { ListQuery, ListResponse, Module, Tenant, TenantHooksPatch, TenantPatch, TenantRead, TenantSecret, TenantSecretWrite } from './types';

// The calls of the pages for the module configuration and the tenant secrets
// (oathid/sdk-node#79). The read of the tenant gives the ETag, and the update sends it in
// If-Match. The value of a secret goes to the server only: no response gives it.

const seg = encodeURIComponent;

/** The size of a page of the secret list. */
const SECRET_PAGE = '200';

/** The maximum count of pages of secrets that the select of a secret loads. */
const MAX_SECRET_PAGES = 50;

export const modulesApi = {
  /** The modules of the binary. The list has no pages. */
  listModules: (signal?: AbortSignal) => apiRequest<ListResponse<Module>>('/modules', { signal }),
  /**
   * Read the full tenant and its ETag, for the pages that change the tenant. A TenantSummary (role
   * support_agent) has no `settings` and no ETag. Thus the read then gives an error, and no page
   * sends If-Match for a summary (oathid/sdk-node#114).
   */
  getTenant: async (tenantId: string, signal?: AbortSignal): Promise<Tagged<Tenant>> => {
    const res = await apiRequestTagged<TenantRead>(`/tenants/${seg(tenantId)}`, { signal });
    if (!isFullTenant(res.data)) throw new AdminApiError(0, { title: t('tenant.summaryOnly') });
    return { data: res.data, etag: res.etag };
  },
  // A JSON Merge Patch (RFC 7396): null removes a member. The hook page sends a patch of its hook (oathid/sdk-node#107).
  updateTenant: (tenantId: string, patch: TenantPatch | TenantHooksPatch, etag: string | null) =>
    apiRequestTagged<Tenant>(`/tenants/${seg(tenantId)}`, {
      method: 'PATCH',
      body: patch,
      contentType: 'application/merge-patch+json',
      ifMatch: etag,
    }),

  listSecrets: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<TenantSecret>>(`/tenants/${seg(tenantId)}/secrets`, { query, signal }),
  putSecret: (tenantId: string, name: string, body: TenantSecretWrite) =>
    apiRequest<TenantSecret>(`/tenants/${seg(tenantId)}/secrets/${seg(name)}`, { method: 'PUT', body }),
  deleteSecret: (tenantId: string, name: string) =>
    apiRequest<void>(`/tenants/${seg(tenantId)}/secrets/${seg(name)}`, { method: 'DELETE' }),
};

/** Load the names of all secrets of a tenant, page by page, for the select of a secret. */
export async function listSecretNames(tenantId: string, signal?: AbortSignal): Promise<string[]> {
  const names: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_SECRET_PAGES; page++) {
    const result = await modulesApi.listSecrets(tenantId, { limit: SECRET_PAGE, cursor }, signal);
    for (const secret of Array.isArray(result?.data) ? result.data : []) {
      if (typeof secret?.name === 'string') names.push(secret.name);
    }
    if (!result?.next_cursor) break;
    cursor = result.next_cursor;
  }
  return names;
}
