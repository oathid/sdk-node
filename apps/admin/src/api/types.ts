// The types of the Admin API. The schemas are not final.
// The OpenAPI document replaces this file later.
// Each type accepts unknown fields. The read pages show them in a JSON view.

export interface ApiObject {
  [extra: string]: unknown;
}

/** A page of a list. */
export interface ListResponse<T> {
  data: T[];
  next_cursor: string | null;
  [extra: string]: unknown;
}

export interface Tenant extends ApiObject {
  id: string;
  slug?: string;
  name?: string;
  issuer?: string;
  created_at?: string;
}

export type ClientType = 'public' | 'confidential';

export interface Client extends ApiObject {
  id: string;
  name?: string;
  type?: ClientType | string;
  redirect_uris?: string[];
  grant_types?: string[];
  first_party?: boolean;
  created_at?: string;
}

/** The create response can contain the client secret. The API shows it one time only. */
export interface ClientCreated extends Client {
  client_secret?: string;
}

export interface Identity extends ApiObject {
  id: string;
  state?: string;
  traits?: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface Credential extends ApiObject {
  id?: string;
  type?: string;
  identifiers?: string[];
  created_at?: string;
  updated_at?: string;
}

export interface Session extends ApiObject {
  id: string;
  created_at?: string;
  expires_at?: string;
  authenticated_at?: string;
}

export interface AuditEvent extends ApiObject {
  id: string;
  time?: string;
  action?: string;
  actor?: unknown;
  target?: unknown;
  outcome?: string;
}

export interface TenantCreate {
  slug: string;
  name: string;
}

export interface ClientCreate {
  name: string;
  type: ClientType;
  redirect_uris: string[];
  first_party: boolean;
}

export interface IdentityCreate {
  traits: { email: string };
}

/** One validation error in a problem. The pointer is a JSON Pointer, for example "/name". */
export interface ProblemFieldError {
  pointer: string;
  code: string;
  [extra: string]: unknown;
}

/** RFC 9457 Problem Details, with the OathId fields. */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  code?: string;
  trace_id?: string;
  errors?: ProblemFieldError[];
  [extra: string]: unknown;
}

export interface ListQuery {
  limit?: string;
  cursor?: string;
  [filter: string]: string | undefined;
}
