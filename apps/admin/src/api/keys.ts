import { apiRequest } from './client';
import type {
  ApiKey,
  ApiKeyCreate,
  ApiKeyWithSecret,
  IdentitySchema,
  IdentitySchemaCreate,
  ListQuery,
  ListResponse,
  SigningKey,
} from './types';

const seg = encodeURIComponent;

/**
 * The calls of the pages for schemas, signing keys and API keys. The client sends an
 * Idempotency-Key with each POST. The API key of a create response stays in the memory
 * of the page only: never put it in storage or in a log.
 */
export const keysApi = {
  listSchemas: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<IdentitySchema>>(`/tenants/${seg(tenantId)}/schemas`, { query, signal }),
  getSchema: (tenantId: string, schemaId: string, signal?: AbortSignal) =>
    apiRequest<IdentitySchema>(`/tenants/${seg(tenantId)}/schemas/${seg(schemaId)}`, { signal }),
  createSchema: (tenantId: string, body: IdentitySchemaCreate, idempotencyKey: string) =>
    apiRequest<IdentitySchema>(`/tenants/${seg(tenantId)}/schemas`, { method: 'POST', body, idempotencyKey }),

  // The API sends all keys that are not retired (at most three for each algorithm) in one page.
  listSigningKeys: (tenantId: string, signal?: AbortSignal) =>
    apiRequest<ListResponse<SigningKey>>(`/tenants/${seg(tenantId)}/keys`, { signal }),
  rotateSigningKeys: (tenantId: string, idempotencyKey: string) =>
    apiRequest<ListResponse<SigningKey>>(`/tenants/${seg(tenantId)}/keys/rotate`, { method: 'POST', idempotencyKey }),

  listApiKeys: (query: ListQuery, signal?: AbortSignal) => apiRequest<ListResponse<ApiKey>>('/api-keys', { query, signal }),
  createApiKey: (body: ApiKeyCreate, idempotencyKey: string) =>
    apiRequest<ApiKeyWithSecret>('/api-keys', { method: 'POST', body, idempotencyKey }),
  revokeApiKey: (keyId: string) => apiRequest<void>(`/api-keys/${seg(keyId)}`, { method: 'DELETE' }),
};
