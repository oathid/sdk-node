import { apiRequest, apiRequestTagged } from './client';
import type { Connection, ConnectionCreate, ConnectionPatch, IdentityImport, IdentityImportSource, ListQuery, ListResponse } from './types';

// The calls of the pages for connections and identity imports (oathid/sdk-node#15).
// Each read of a connection gives the ETag, and each update sends it in If-Match.
// Each POST sends an Idempotency-Key.

const seg = encodeURIComponent;

/** The media type of the body of an identity import: one JSON object on each line. */
export const NDJSON = 'application/x-ndjson';

/** The body of an import from the directory module of the tenant. */
export const DIRECTORY_IMPORT: IdentityImportSource = { source: 'directory' };

export const connectionsApi = {
  listConnections: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<Connection>>(`/tenants/${seg(tenantId)}/connections`, { query, signal }),
  getConnection: (tenantId: string, connectionId: string, signal?: AbortSignal) =>
    apiRequestTagged<Connection>(`/tenants/${seg(tenantId)}/connections/${seg(connectionId)}`, { signal }),
  createConnection: (tenantId: string, body: ConnectionCreate, idempotencyKey: string) =>
    apiRequest<Connection>(`/tenants/${seg(tenantId)}/connections`, { method: 'POST', body, idempotencyKey }),
  // A JSON Merge Patch (RFC 7396): null removes a member.
  updateConnection: (tenantId: string, connectionId: string, patch: ConnectionPatch, etag: string | null) =>
    apiRequestTagged<Connection>(`/tenants/${seg(tenantId)}/connections/${seg(connectionId)}`, {
      method: 'PATCH',
      body: patch,
      contentType: 'application/merge-patch+json',
      ifMatch: etag,
    }),
  deleteConnection: (tenantId: string, connectionId: string) =>
    apiRequest<void>(`/tenants/${seg(tenantId)}/connections/${seg(connectionId)}`, { method: 'DELETE' }),

  listIdentityImports: (tenantId: string, query: ListQuery, signal?: AbortSignal) =>
    apiRequest<ListResponse<IdentityImport>>(`/tenants/${seg(tenantId)}/identity-imports`, { query, signal }),
  getIdentityImport: (tenantId: string, importId: string, signal?: AbortSignal) =>
    apiRequest<IdentityImport>(`/tenants/${seg(tenantId)}/identity-imports/${seg(importId)}`, { signal }),
  /** Send the file as it is. The server reads it as a stream. */
  startIdentityImport: (tenantId: string, file: Blob, idempotencyKey: string) =>
    apiRequest<IdentityImport>(`/tenants/${seg(tenantId)}/identity-imports`, {
      method: 'POST',
      body: file,
      contentType: NDJSON,
      idempotencyKey,
    }),
  /**
   * Import the accounts of the directory module of the tenant (oathid/sdk-node#107): the JSON body
   * {"source": "directory"}. The server reads the directory before the response. It gives 409 or
   * 503 if it cannot read the directory, and then it makes no job.
   */
  startDirectoryImport: (tenantId: string, idempotencyKey: string) =>
    apiRequest<IdentityImport>(`/tenants/${seg(tenantId)}/identity-imports`, {
      method: 'POST',
      body: DIRECTORY_IMPORT,
      contentType: 'application/json',
      idempotencyKey,
    }),
};
