import { test, type Page } from '@playwright/test';
import { admin, devTenantId, type CreatedClient } from './admin-api';
import { env } from './env';
import { FlowClient, type ApiResponse } from './flow-api';

// The gates of the server features of Preview 2 run when the server image of the
// stack has the feature. Before a gate, a probe asks the server for the feature.
// Without the feature, the gate skips, and the skip text names the missing feature.
//
// The probes do not submit an identifier and do not send a code. Thus they do not
// change the counts of the risk rules of the suite (ip_identifiers,
// identifier_velocity, code_guessing).
//
// OATHID_E2E_PREVIEW2 changes the result of a probe:
//   not set  A gate runs if the server has the feature, and skips if not.
//   1        Each gate runs. A gate does not pass if the server does not have its feature.
//   0        Each gate of a Preview 2 server feature skips.
//
// The variable does not apply to the features of Preview 3 (PREVIEW3). Their gates run if
// the server has the feature, and skip if not.

const AAL2 = 'urn:oathid:aal2';

export type ServerFeature =
  | 'recovery'
  | 'settings'
  | 'sessions'
  | 'devices'
  | 'account_deletion'
  | 'step_up'
  | 'consent'
  | 'logout'
  | 'theme_dark'
  | 'admin_principal'
  | 'connections'
  | 'password'
  | 'sms_code'
  | 'identity_import'
  // Module configuration and tenant secrets (oathid/sdk-node#79).
  | 'admin_modules'
  | 'tenant_secrets'
  | 'module_config'
  | 'tenant_warnings'
  | 'account_linking'
  | 'magic_link'
  | 'link_client'
  | 'step_up_connection'
  // The directory module of a tenant (oathid/sdk-node#107).
  | 'directory_module'
  // The tenant summary of the role support_agent (oathid/sdk-node#114).
  | 'support_agent_tenants'
  // The client authentication method client_secret_post (oathid/sdk-node#119).
  | 'client_secret_post'
  // The value ["*"] for all tenants of an API key (oathid/sdk-node#120).
  | 'api_key_all_tenants';

/** The name of each feature in the skip text, with the issue of oathid/oathid. */
const TITLES: Record<ServerFeature, string> = {
  recovery: 'the recovery flow (oathid/oathid#17)',
  settings: 'the settings flow (oathid/oathid#18, #20)',
  sessions: 'the session endpoints (oathid/oathid#22)',
  devices: 'the known devices (oathid/oathid#142)',
  account_deletion: 'the account deletion and the data export (oathid/oathid#23)',
  step_up: 'the step_up flow and acr_values (oathid/oathid#19)',
  consent: 'the consent of a third-party client (oathid/oathid#24)',
  logout: 'the logout flow (oathid/oathid#10)',
  theme_dark: 'the dark colors of a theme (oathid/oathid#13)',
  admin_principal: 'the credential of the request, GET /admin/v1/me (oathid/oathid#185, Preview 3)',
  connections: 'the connections of an upstream sign-in (oathid/oathid#35, Preview 3)',
  password: 'the passwords (oathid/oathid#34, Preview 3)',
  sms_code: 'the SMS codes (oathid/oathid#33, Preview 3)',
  identity_import: 'the identity import (oathid/oathid#42, Preview 3)',
  admin_modules: 'the module catalog, GET /admin/v1/modules (oathid/oathid#30, Preview 3)',
  tenant_secrets: 'the tenant secrets (oathid/oathid#30, Preview 3)',
  module_config: 'the module configuration of a tenant (oathid/oathid#194, Preview 3)',
  tenant_warnings: 'the warnings of a tenant (oathid/oathid#34, Preview 3)',
  account_linking: 'the link of a connection on the account page (oathid/oathid#39, Preview 3)',
  magic_link: 'the magic links, POST /v1/links (oathid/oathid#32, Preview 3)',
  link_client: 'the client of the flow in the preview of a magic link (oathid/oathid#217, Preview 3)',
  step_up_connection: 'the step-up through an OIDC connection (oathid/oathid#36, Preview 3)',
  directory_module: 'the directory module for LDAP and Active Directory (oathid/oathid#38, Preview 3)',
  support_agent_tenants: 'the tenant summary of the role support_agent (oathid/oathid#234, #239, Preview 3)',
  client_secret_post: 'the client authentication method client_secret_post (oathid/oathid#118, Preview 3)',
  api_key_all_tenants: 'the value ["*"] for all tenants of an API key (oathid/oathid#237, #241, Preview 3)',
};

/** The features of Preview 3. OATHID_E2E_PREVIEW2 does not change their probes. */
const PREVIEW3: ReadonlySet<ServerFeature> = new Set<ServerFeature>([
  'admin_principal',
  'connections',
  'password',
  'sms_code',
  'identity_import',
  'admin_modules',
  'tenant_secrets',
  'module_config',
  'tenant_warnings',
  'account_linking',
  'magic_link',
  'link_client',
  'step_up_connection',
  'directory_module',
  'support_agent_tenants',
  'client_secret_post',
  'api_key_all_tenants',
]);

/*
 * The features whose probe must have more than the server: a session, a client, a magic link
 * token or an API key. Refer to requireAccountLinking, requireStepUpConnection,
 * createThirdPartyClient, linkClientSkip and requireSupportAgentTenants.
 */
type ProbedLater = 'consent' | 'account_linking' | 'link_client' | 'step_up_connection' | 'support_agent_tenants';

/** A probe gives null if the server has the feature, else the response that shows the missing feature. */
type Probe = () => Promise<string | null>;

function summary(res: ApiResponse<unknown>): string {
  const code = (res.body as { code?: unknown } | null)?.code;
  return `HTTP ${res.status}${typeof code === 'string' ? ` ${code}` : ''}`;
}

async function discovery(): Promise<Record<string, unknown>> {
  const res = await fetch(`${env.issuer}/.well-known/openid-configuration`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET /.well-known/openid-configuration: HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

const PROBES: Record<Exclude<ServerFeature, ProbedLater>, Probe> = {
  // A server without the recovery flow refuses the flow type with 400.
  async recovery() {
    const res = await new FlowClient().start('recovery');
    return res.status === 201 ? null : `POST /v1/flows {"type":"recovery"} gave ${summary(res)}, not 201`;
  },
  // The settings flow starts only with a session: 401 without a session. An earlier server gives 400.
  async settings() {
    const res = await new FlowClient().start('settings');
    return res.status === 401 ? null : `POST /v1/flows {"type":"settings"} without a session gave ${summary(res)}, not 401`;
  },
  async sessions() {
    const res = await new FlowClient().request('GET', '/v1/sessions');
    return res.status === 401 ? null : `GET /v1/sessions without a session gave ${summary(res)}, not 401`;
  },
  // A server without the known devices has no route: 404, not 401.
  async devices() {
    const res = await new FlowClient().request('GET', '/v1/devices');
    return res.status === 401 ? null : `GET /v1/devices without a session gave ${summary(res)}, not 401`;
  },
  async account_deletion() {
    const res = await new FlowClient().request('GET', '/v1/session/export');
    return res.status === 401 ? null : `GET /v1/session/export without a session gave ${summary(res)}, not 401`;
  },
  async step_up() {
    const values = (await discovery()).acr_values_supported;
    return Array.isArray(values) && values.includes(AAL2)
      ? null
      : `acr_values_supported of the discovery document is ${JSON.stringify(values ?? null)}, without ${AAL2}`;
  },
  // The discovery document lists client_secret_post for the token endpoint (Preview 3, release 0.33.0). An earlier server does not list it.
  async client_secret_post() {
    const methods = (await discovery()).token_endpoint_auth_methods_supported;
    return Array.isArray(methods) && methods.includes('client_secret_post')
      ? null
      : `token_endpoint_auth_methods_supported of the discovery document is ${JSON.stringify(methods ?? null)}, without client_secret_post`;
  },
  // Without id_token_hint, the end session endpoint starts a logout flow and sends the browser to the logout screen.
  async logout() {
    const endpoint = (await discovery()).end_session_endpoint;
    if (typeof endpoint !== 'string') return 'the discovery document has no end_session_endpoint';
    const url = new URL(endpoint);
    url.searchParams.set('client_id', env.clientId);
    const res = await fetch(url, { redirect: 'manual' });
    const location = res.headers.get('location');
    const target = location ? new URL(location, env.issuer) : undefined;
    const isScreen = target?.pathname.endsWith('/logout') && target.searchParams.has('flow');
    return [302, 303].includes(res.status) && isScreen
      ? null
      : `GET end_session_endpoint without id_token_hint gave HTTP ${res.status}${location ? ` to ${target?.pathname}` : ''}, not a redirect to /logout?flow=`;
  },
  // The theme schema of the Admin API has tokens_dark: a value of an incorrect type gets an error at
  // /tokens_dark. An earlier server ignores the member. The body has no name, thus no server makes a theme.
  async theme_dark() {
    const res = await admin<{ errors?: Array<{ pointer?: string }> }>(`/tenants/${await devTenantId()}/themes`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ tokens_dark: 'probe' }),
    });
    const pointers = (res.body?.errors ?? []).map((e) => e.pointer ?? '');
    return res.status === 400 && pointers.some((p) => p.startsWith('/tokens_dark'))
      ? null
      : `POST /admin/v1/tenants/{tenant_id}/themes with an incorrect tokens_dark gave HTTP ${res.status} without an error at /tokens_dark`;
  },
  // GET /me gives the role of the API key (Preview 3). An earlier server has no route: 404.
  async admin_principal() {
    const res = await admin<{ role?: unknown }>('/me');
    return res.status === 200 && typeof res.body?.role === 'string'
      ? null
      : `GET /admin/v1/me gave HTTP ${res.status}${typeof res.body?.role === 'string' ? '' : ' without a role'}, not 200 with a role`;
  },
  // The Admin API lists the connections of a tenant (Preview 3). An earlier server has no
  // route. It gives 404, and the body can be a text that is not JSON.
  async connections() {
    const path = `/tenants/${await devTenantId()}/connections?limit=1`;
    let res: Awaited<ReturnType<typeof admin<{ data?: unknown }>>>;
    try {
      res = await admin<{ data?: unknown }>(path);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return `GET /admin/v1/tenants/{tenant_id}/connections gave a body that is not JSON (${error.message}), not 200 with a list`;
    }
    return res.status === 200 && Array.isArray(res.body?.data)
      ? null
      : `GET /admin/v1/tenants/{tenant_id}/connections gave HTTP ${res.status}, not 200 with a list`;
  },
  password: () => flowMethodProbe('password'),
  sms_code: () => flowMethodProbe('sms_code'),
  // The Admin API lists the identity import jobs of a tenant (Preview 3). An earlier server
  // has no route: 404, and the body can be a text that is not JSON.
  async identity_import() {
    const path = `/tenants/${await devTenantId()}/identity-imports?limit=1`;
    let res: Awaited<ReturnType<typeof admin<{ data?: unknown }>>>;
    try {
      res = await admin<{ data?: unknown }>(path);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      return `GET /admin/v1/tenants/{tenant_id}/identity-imports gave a body that is not JSON (${error.message}), not 200 with a list`;
    }
    return res.status === 200 && Array.isArray(res.body?.data)
      ? null
      : `GET /admin/v1/tenants/{tenant_id}/identity-imports gave HTTP ${res.status}, not 200 with a list`;
  },
  // The Admin API lists the modules of the binary (Preview 3). An earlier server has no route: 404.
  admin_modules: () => listProbe('/modules'),
  // The Admin API lists the secrets of a tenant (Preview 3). An earlier server has no route: 404.
  async tenant_secrets() {
    return listProbe(`/tenants/${await devTenantId()}/secrets?limit=1`);
  },
  // The read of a tenant gives `settings.module_config` (Preview 3). An earlier server does not give the member.
  async module_config() {
    const res = await admin<{ settings?: { module_config?: unknown } }>(`/tenants/${await devTenantId()}`);
    const config = res.body?.settings?.module_config;
    return res.status === 200 && typeof config === 'object' && config !== null && !Array.isArray(config)
      ? null
      : `GET /admin/v1/tenants/{tenant_id} gave HTTP ${res.status} without the object settings.module_config`;
  },
  // The read of one tenant gives the list warnings (Preview 3). An earlier server does not give the member.
  async tenant_warnings() {
    const res = await admin<{ warnings?: unknown }>(`/tenants/${await devTenantId()}`);
    return res.status === 200 && Array.isArray(res.body?.warnings)
      ? null
      : `GET /admin/v1/tenants/{tenant_id} gave HTTP ${res.status} without the list warnings`;
  },
  // POST /v1/links with an unknown token gives 410 flow_expired. The request does not use a
  // token and changes no data. An earlier server has no route: 404.
  async magic_link() {
    const res = await new FlowClient().request<{ code?: unknown }>('POST', '/v1/links', { token: 'capability-probe' });
    return res.status === 410 && (res.body as { code?: unknown } | null)?.code === 'flow_expired'
      ? null
      : `POST /v1/links with an unknown token gave ${summary(res)}, not 410 flow_expired`;
  },
  // The module catalog has the permitted module directory.ldap in the slot directory (Preview 3).
  // An earlier server has no such module, or no module catalog (404).
  async directory_module() {
    const missing = await listProbe('/modules');
    if (missing) return missing;
    const res = await admin<{ data: Array<{ id?: unknown; slot?: unknown; permitted?: unknown }> }>('/modules');
    const found = res.body.data.find((m) => m.id === 'directory.ldap' && m.slot === 'directory' && m.permitted === true);
    return found ? null : 'GET /admin/v1/modules gave no permitted module directory.ldap in the slot directory';
  },
  // A key of a role that is not owner must have tenants: ["*"] or tenant IDs (server release 0.33.1).
  // Without tenant_ids, the server gives the code required at /tenant_ids. An earlier server accepts
  // such a key for all tenants. The body has no name, thus no server makes a key.
  async api_key_all_tenants() {
    const res = await admin<{ errors?: Array<{ pointer?: string; code?: string }> }>('/api-keys', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name: '', role: 'auditor' }),
    });
    const errors = res.body?.errors ?? [];
    const examined = errors.some((e) => e.pointer === '/name');
    const required = errors.some((e) => e.pointer === '/tenant_ids' && e.code === 'required');
    return res.status === 400 && examined && required
      ? null
      : `POST /admin/v1/api-keys without a name and without tenant_ids gave HTTP ${res.status}${required ? '' : ' without the code required at /tenant_ids'}`;
  },
};

/** A server with a list of the Admin API gives 200 with the member data. An earlier server gives 404, and the body can be a text that is not JSON. */
async function listProbe(path: string): Promise<string | null> {
  let res: Awaited<ReturnType<typeof admin<{ data?: unknown }>>>;
  try {
    res = await admin<{ data?: unknown }>(path);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return `GET /admin/v1${path.replace(/\?.*$/, '')} gave a body that is not JSON (${error.message}), not 200 with a list`;
  }
  return res.status === 200 && Array.isArray(res.body?.data)
    ? null
    : `GET /admin/v1${path.replace(/\?.*$/, '')} gave HTTP ${res.status}, not 200 with a list`;
}

/**
 * A server with a flow method accepts it in the `methods` of a flow definition. The probe
 * sends a definition without `enabled`. Thus each server refuses the body before it reads
 * the ETag of `If-Match`, and the definition does not change. The server gives all errors
 * of the body: the error at `/enabled` shows that it examined the body. A server without
 * the method also gives the error `invalid_enum` at `/methods/0`.
 */
async function flowMethodProbe(method: string): Promise<string | null> {
  const res = await admin<{ errors?: Array<{ pointer?: string; code?: string }> }>(`/tenants/${await devTenantId()}/flow-definitions/sign_in`, {
    method: 'PUT',
    headers: { 'If-Match': '"probe"' },
    body: JSON.stringify({ methods: [method] }),
  }).catch(() => undefined);
  const errors = res?.body?.errors ?? [];
  const refused = errors.some((e) => e.pointer === '/methods/0' && e.code === 'invalid_enum');
  const examined = errors.some((e) => e.pointer === '/enabled');
  return res?.status === 400 && examined && !refused
    ? null
    : `PUT /admin/v1/tenants/{tenant_id}/flow-definitions/sign_in with the method ${method} gave ${res ? `HTTP ${res.status}` : 'a body that is not JSON'}${refused ? ' with invalid_enum at /methods/0' : examined ? '' : ' without an error at /enabled'}`;
}

const results = new Map<ServerFeature, Promise<string | null>>();

function preview2Mode(): 'probe' | 'all' | 'none' {
  const value = (process.env.OATHID_E2E_PREVIEW2 ?? '').trim();
  if (value === '') return 'probe';
  return value === '0' ? 'none' : 'all';
}

/** Skips the test or the group when OATHID_E2E_PREVIEW2=0. */
function skipIfDisabled(): void {
  test.skip(preview2Mode() === 'none', 'OATHID_E2E_PREVIEW2=0 skips the gates of the Preview 2 server features.');
}

/** Applies the result of a probe: skip (no OATHID_E2E_PREVIEW2) or an error (OATHID_E2E_PREVIEW2=1). */
function apply(feature: ServerFeature, missing: string | null): void {
  if (missing === null) return;
  const text = `The server has no ${TITLES[feature]}: ${missing}.`;
  if (preview2Mode() === 'all' && !PREVIEW3.has(feature)) {
    throw new Error(`OATHID_E2E_PREVIEW2=1, but the feature is missing. ${text}`);
  }
  test.skip(true, `${text} The gate runs when the server image of the stack has the feature.`);
}

/**
 * Makes sure that the server has each feature. Call it in `test.beforeAll` (for a group)
 * or at the start of a test. Without a feature, the test skips, or it does not pass (OATHID_E2E_PREVIEW2=1).
 * Each process asks the server one time for each feature.
 */
export async function requireServerFeatures(...features: Array<Exclude<ServerFeature, ProbedLater>>): Promise<void> {
  if (features.some((feature) => !PREVIEW3.has(feature))) skipIfDisabled();
  for (const feature of features) {
    let result = results.get(feature);
    if (!result) {
      result = PROBES[feature]();
      results.set(feature, result);
    }
    apply(feature, await result);
  }
}

/**
 * Makes a public client without the first-party flag (PKCE, no secret). The person must
 * give consent. Release 0.1 refuses this client with `consent_not_supported` at
 * `/first_party`: then the test skips, or it does not pass (OATHID_E2E_PREVIEW2=1). Call it in
 * `test.beforeAll` or in a test.
 */
export async function createThirdPartyClient(options: { name: string; redirectUri: string; scopes?: string[] }): Promise<CreatedClient> {
  skipIfDisabled();
  const res = await admin<CreatedClient & { code?: string; errors?: Array<{ pointer?: string; code?: string }> }>(
    `/tenants/${await devTenantId()}/clients`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        name: options.name,
        first_party: false,
        redirect_uris: [options.redirectUri],
        grant_types: ['authorization_code', 'refresh_token'],
        ...(options.scopes ? { scopes: options.scopes } : {}),
        token_endpoint_auth_method: 'none',
      }),
    },
  );
  const refused =
    res.status === 400 &&
    (res.body?.code === 'consent_not_supported' || (res.body?.errors ?? []).some((e) => e.code === 'consent_not_supported'));
  apply('consent', refused ? 'POST /admin/v1/tenants/{tenant_id}/clients with first_party false gave HTTP 400 consent_not_supported' : null);
  if (res.status !== 201) throw new Error(`POST clients: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/**
 * Makes sure that the server has the link of a connection in the `settings` flow (Preview 3).
 * A session is necessary for the probe: call it in a test, when the page shows the account page of a
 * person with a session. The probe reads the `settings` flow of the page with the cookies of
 * the browser. The step `settings` must have the redirect node `link_connection` of the
 * connection, an enabled connection with a button that the identity does not have. Without
 * the node, the test skips. The probe reads the flow only: it does not start a flow, and
 * it does not change the flow cookie of the page.
 */
export async function requireAccountLinking(page: Page, connectionId: string): Promise<void> {
  const flow = await pageFlow(page, 'requireAccountLinking');
  const node = (flow.step?.nodes ?? []).find((n) => n.type === 'redirect' && n.name === 'link_connection' && n.value === connectionId);
  apply(
    'account_linking',
    node && node.group === 'connection'
      ? null
      : `the step ${flow.step?.name ?? '(none)'} of the settings flow has no redirect node link_connection in the group connection for an enabled connection with a button`,
  );
}

/**
 * The preview of a magic link (`POST /v1/links` without `confirm`) gives the client of the
 * flow of the token (Preview 3). A token is necessary for the probe. Thus the magic link test
 * gives the preview response of the link page, and the probe sends no request. Gives null if
 * the server has the feature. Else it gives the skip text of the steps that use the feature:
 * those steps skip, and the other steps of the test run.
 */
export function linkClientSkip(preview: unknown): string | null {
  const client = (preview as { client_id?: unknown } | null)?.client_id;
  if (typeof client === 'string' && client !== '') return null;
  return `The server has no ${TITLES.link_client}: the preview gave ${JSON.stringify(client ?? null)} as client_id. The steps run when the server image of the stack has the feature.`;
}

interface PageFlow {
  step?: { name?: string; nodes?: Array<{ type?: string; name?: string; value?: string; group?: string }> };
}

/* Reads the flow of the page (the query parameter flow) with the cookies of the browser. It does not start a flow. */
async function pageFlow(page: Page, caller: string): Promise<PageFlow> {
  const flowId = new URL(page.url()).searchParams.get('flow');
  if (!flowId) throw new Error(`${caller}: the URL of the page has no flow: ${page.url()}`);
  const res = await page.request.get(`${env.issuer}/v1/flows/${encodeURIComponent(flowId)}`, { headers: { Accept: 'application/json' } });
  if (res.status() !== 200) throw new Error(`${caller}: GET /v1/flows/{flow_id} of the page: HTTP ${res.status()}`);
  return (await res.json()) as PageFlow;
}

/**
 * Makes sure that the step `step_up` offers the OIDC connection of the identity (Preview 3,
 * server release 0.29.0). A session is necessary for the probe. Call it in a test when the
 * page shows the step `step_up` of a person who signed in through the connection. The probe
 * reads the flow of the page with the cookies of the browser. The step must have the
 * redirect node `connection` of the connection in the group `connection`. Without the node,
 * the test skips. The probe reads the flow only: it does not start a flow, and it does not
 * change the flow cookie of the page.
 */
export async function requireStepUpConnection(page: Page, connectionId: string): Promise<void> {
  const flow = await pageFlow(page, 'requireStepUpConnection');
  const step = flow.step?.name ?? '(none)';
  const node = (flow.step?.nodes ?? []).find((n) => n.type === 'redirect' && n.name === 'connection' && n.value === connectionId);
  apply(
    'step_up_connection',
    step === 'step_up' && node?.group === 'connection'
      ? null
      : `the step ${step} of the flow of the page has no redirect node connection in the group connection for the OIDC connection of the identity`,
  );
}

/**
 * Makes sure that the role `support_agent` reads a summary of the tenants of its API key
 * (Preview 3, server releases 0.32.0 and 0.32.1). The probe uses an API key of that role with
 * one or more tenants. Thus call it in a test, after the test makes the key.
 * `GET /admin/v1/tenants` with that key must give `200` with a `TenantSummary` for each tenant:
 * no member `settings`. An earlier server gives `403`, or a full `Tenant`: then the test skips.
 * A different response stops the test with an error. The probe changes no data.
 */
export async function requireSupportAgentTenants(apiKey: string): Promise<void> {
  const res = await fetch(`${env.adminUrl}/admin/v1/tenants?limit=1`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
  });
  if (res.status === 403) {
    await res.body?.cancel();
    apply('support_agent_tenants', 'GET /admin/v1/tenants with a support_agent key gave HTTP 403, not 200');
    return;
  }
  if (res.status !== 200) {
    await res.body?.cancel();
    throw new Error(`requireSupportAgentTenants: GET /admin/v1/tenants with the support_agent key gave HTTP ${res.status}`);
  }
  const items = ((await res.json()) as { data?: Array<Record<string, unknown>> }).data ?? [];
  if (items.length === 0) throw new Error('requireSupportAgentTenants: the support_agent key has no tenant, thus the probe cannot examine the shape');
  apply(
    'support_agent_tenants',
    items.every((item) => !('settings' in item))
      ? null
      : 'GET /admin/v1/tenants with a support_agent key gave a Tenant with settings, not a TenantSummary',
  );
}
