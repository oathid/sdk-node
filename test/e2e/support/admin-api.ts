import { env } from './env';

// A small client of the Admin API, with the API key of the dev stack.
// The contract is api/openapi/admin.yaml.

export interface AuditEvent {
  id: string;
  time: string;
  action: string;
  actor: { type: string; id: string | null };
  target: { type: string; id: string | null };
  cause_codes: string[];
  details?: Record<string, unknown>;
  ip_address?: string | null;
  trace_id?: string | null;
}

async function admin<T>(path: string, init: RequestInit = {}): Promise<{ status: number; headers: Headers; body: T }> {
  const res = await fetch(`${env.adminUrl}/admin/v1${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${env.adminKey}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: (text ? JSON.parse(text) : null) as T };
}

let tenantId: string | undefined;

/** Gives the ID of the dev tenant. */
/**
 * The issuer of a tenant that a gate makes. It is on the host of env.upstreamUrl, not on
 * the host of the dev tenant: a host of a tenant with a domain serves only that tenant.
 * Tenants without a domain can share a host.
 */
export function tenantIssuer(slug: string): string {
  return `${env.upstreamUrl}/t/${slug}`;
}

export async function devTenantId(): Promise<string> {
  if (tenantId) return tenantId;
  const res = await admin<{ data: { id: string; slug?: string }[] }>('/tenants?limit=200');
  if (res.status !== 200) throw new Error(`GET /admin/v1/tenants: HTTP ${res.status}`);
  const tenant = res.body.data.find((t) => t.slug === env.tenantSlug);
  if (!tenant) throw new Error(`No tenant with the slug "${env.tenantSlug}"`);
  tenantId = tenant.id;
  return tenantId;
}

/** Lists the audit events of the dev tenant for one action, newest first. */
export async function auditEvents(action: string, limit = 200): Promise<AuditEvent[]> {
  const t = await devTenantId();
  const res = await admin<{ data: AuditEvent[] }>(
    `/tenants/${t}/audit-events?action=${encodeURIComponent(action)}&limit=${limit}`,
  );
  if (res.status !== 200) throw new Error(`GET audit-events: HTTP ${res.status}`);
  return res.body.data;
}

export interface CreatedClient {
  id: string;
  first_party: boolean;
  redirect_uris: string[];
}

/**
 * Makes a public client of the dev tenant (PKCE, no secret). Without `firstParty`, the
 * client is a third-party client, and the person must give consent (Preview 2). Without
 * `scopes`, the client gets the default scopes of the server.
 */
export async function createClient(options: { name: string; redirectUri: string; scopes?: string[]; firstParty?: boolean }): Promise<CreatedClient> {
  const t = await devTenantId();
  const res = await admin<CreatedClient>(`/tenants/${t}/clients`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      name: options.name,
      first_party: options.firstParty ?? false,
      redirect_uris: [options.redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      ...(options.scopes ? { scopes: options.scopes } : {}),
      token_endpoint_auth_method: 'none',
    }),
  });
  if (res.status !== 201) throw new Error(`POST clients: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Makes a public client of the dev tenant without the first-party flag. The person must give consent. */
export function createThirdPartyClient(options: { name: string; redirectUri: string; scopes?: string[] }): Promise<CreatedClient> {
  return createClient({ ...options, firstParty: false });
}

export { admin };

export type RiskPolicy = Record<string, unknown> & {
  code_guessing?: { max_failures?: number; lock_seconds?: number; free_codes?: number; max_code_wait_seconds?: number };
  delay_ms?: number;
};

/** The velocity rules of the risk policy. */
export const VELOCITY_RULES = ['ip_velocity', 'identifier_velocity', 'ip_identifiers'] as const;

/**
 * Gives a copy of the policy with the velocity rules turned off: their thresholds become
 * too high to reach. The rules in `keep` stay as they are.
 */
export function withoutVelocityRules(policy: RiskPolicy, keep: ReadonlyArray<(typeof VELOCITY_RULES)[number]> = []): RiskPolicy {
  const out: RiskPolicy = { ...policy };
  for (const rule of VELOCITY_RULES) {
    if (keep.includes(rule)) continue;
    out[rule] = { ...(policy[rule] as Record<string, unknown> | undefined), delay_threshold: 1_000_000, block_threshold: 1_000_000 };
  }
  return out;
}

/**
 * Changes the risk policy of the dev tenant for one test, and gives a function that
 * restores the original policy. `change` gets a copy of the policy and returns the new
 * policy. The read-only member `updated_at` is not sent back.
 */
export async function withRiskPolicy(change: (policy: RiskPolicy) => RiskPolicy): Promise<{ policy: RiskPolicy; restore: () => Promise<void> }> {
  const path = `/tenants/${await devTenantId()}/risk-policy`;
  const current = await admin<RiskPolicy>(path);
  if (current.status !== 200) throw new Error(`GET ${path}: HTTP ${current.status}`);
  const { updated_at: _readOnly, ...original } = current.body;
  const policy = change(structuredClone(original) as RiskPolicy);
  const etag = current.headers.get('etag');
  const put = await admin<unknown>(path, { method: 'PUT', body: JSON.stringify(policy), headers: etag ? { 'If-Match': etag } : {} });
  if (put.status !== 200) throw new Error(`PUT ${path}: HTTP ${put.status} ${JSON.stringify(put.body)}`);
  return {
    policy,
    restore: async () => {
      const now = await admin<unknown>(path);
      const tag = now.headers.get('etag');
      const res = await admin<unknown>(path, { method: 'PUT', body: JSON.stringify(original), headers: tag ? { 'If-Match': tag } : {} });
      if (res.status !== 200) throw new Error(`PUT ${path} (restore): HTTP ${res.status}`);
    },
  };
}
