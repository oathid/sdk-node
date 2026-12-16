import { expect, test, type Page } from '@playwright/test';
import { admin, devTenantId } from './admin-api';
import { env } from './env';
import type { Inbox } from './mailpit';

// The test provider of the gates of the upstream connections. A second tenant of the same
// oathid container is the OIDC provider of a connection of the dev tenant. Thus the gates
// use no image of a provider.
//
// - The stack runs oathid in the dev role, and publishes its public listener at
//   env.upstreamUrl (deploy/compose.yaml). In the dev role only, oathid calls an upstream
//   server with http. OATHID_UPSTREAM_ALLOWED_NETWORKS lets it call its own loopback
//   address. The browser and oathid thus get to the issuer of the upstream tenant at the
//   same URL.
// - The account app serves the tenant of its host only. The authorize endpoint of the
//   upstream tenant sends the browser to the UI URL of that tenant with a redirect. A page
//   route does not get that request, because Playwright routes only the first URL of a
//   navigation. Thus the UI URL is an address that resolves:
//   a path of the published listener of oathid, which gives 404. The test then does the
//   sign-in at the upstream tenant through its Flow API, with the cookies of the browser
//   (signInAtUpstream).

const UPSTREAM_SLUG = 'e2e-upstream';
/** The issuer of the upstream tenant. */
export const upstreamIssuer = `${env.upstreamUrl}/t/${UPSTREAM_SLUG}`;
/* The UI URL of the upstream tenant: a path of the published listener of oathid without a page (404). */
const UPSTREAM_UI = `${env.upstreamUrl}/e2e-upstream-ui`;

interface Tenant {
  id: string;
  slug: string;
  issuer: string;
  ui_url?: string;
}

export interface Connection {
  id: string;
  name: string;
  callback_url: string;
}

/** A connection of the dev tenant to the upstream tenant, and its client at the upstream tenant. */
export interface Upstream {
  tenantId: string;
  clientId: string;
  connection: Connection;
}

/**
 * Gives the UI URL of this file to the upstream tenant. An earlier version of the tests
 * made the tenant with a host that does not resolve. The tenant is in the stack, thus the
 * change applies to each subsequent run on the same stack.
 */
async function keepUiUrl(tenant: Tenant): Promise<void> {
  if (tenant.ui_url === UPSTREAM_UI) return;
  const path = `/tenants/${tenant.id}`;
  const read = await admin(path);
  if (read.status !== 200) throw new Error(`GET the tenant ${UPSTREAM_SLUG}: HTTP ${read.status} ${JSON.stringify(read.body)}`);
  const etag = read.headers.get('etag');
  if (!etag) throw new Error(`The tenant ${UPSTREAM_SLUG} has no ETag: the test cannot send If-Match`);
  const res = await admin(path, {
    method: 'PATCH',
    headers: { 'If-Match': etag, 'Content-Type': 'application/merge-patch+json' },
    body: JSON.stringify({ ui_url: UPSTREAM_UI }),
  });
  if (res.status !== 200) throw new Error(`PATCH the UI URL of the tenant ${UPSTREAM_SLUG}: HTTP ${res.status} ${JSON.stringify(res.body)}`);
}

/** Gives the ID of the upstream tenant. It makes the tenant if it does not exist. */
async function upstreamTenantId(): Promise<string> {
  let cursor: string | null = null;
  do {
    const page: { status: number; body: { data: Tenant[]; next_cursor: string | null } } = await admin(
      `/tenants?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    if (page.status !== 200) throw new Error(`GET /tenants: HTTP ${page.status}`);
    const found = page.body.data.find((t) => t.slug === UPSTREAM_SLUG);
    if (found && found.issuer !== upstreamIssuer) {
      throw new Error(`The tenant ${UPSTREAM_SLUG} has the issuer ${found.issuer}, not ${upstreamIssuer}. Delete the tenant, or set OATHID_UPSTREAM_URL.`);
    }
    if (found) {
      await keepUiUrl(found);
      return found.id;
    }
    cursor = page.body.next_cursor;
  } while (cursor);
  const res = await admin<{ id: string }>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug: UPSTREAM_SLUG, name: 'E2E upstream provider', issuer: upstreamIssuer, ui_url: UPSTREAM_UI }),
  });
  if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.id;
}

/** Removes the clients of the upstream tenant with the name prefix, for example of earlier runs that stopped before their end. */
async function removeOldClients(tenantId: string, prefix: string): Promise<void> {
  const list = await admin<{ data: Array<{ id: string; name: string }> }>(`/tenants/${tenantId}/clients?limit=200`);
  if (list.status !== 200) throw new Error(`GET clients of the upstream tenant: HTTP ${list.status}`);
  for (const old of list.body.data.filter((c) => c.name.startsWith(prefix))) {
    await admin(`/tenants/${tenantId}/clients/${old.id}`, { method: 'DELETE' });
  }
}

/** Removes the connections of the dev tenant with the name prefix, for example of earlier runs that stopped before their end. */
export async function removeOldConnections(prefix: string): Promise<void> {
  const tenantId = await devTenantId();
  const list = await admin<{ data: Connection[] }>(`/tenants/${tenantId}/connections?limit=200`);
  if (list.status !== 200) throw new Error(`GET connections: HTTP ${list.status}`);
  for (const old of list.body.data.filter((c) => c.name.startsWith(prefix))) {
    await admin(`/tenants/${tenantId}/connections/${old.id}`, { method: 'DELETE' });
  }
}

/** Skips the test if the runner cannot get to the published listener of oathid. */
export async function requireUpstreamListener(): Promise<void> {
  const reachable = await fetch(`${env.upstreamUrl}/health/live`, { signal: AbortSignal.timeout(5_000) }).then(
    (res) => res.ok,
    () => false,
  );
  test.skip(
    !reachable,
    `The stack does not publish the public listener of oathid at ${env.upstreamUrl} (OATHID_UPSTREAM_URL). Use deploy/compose.yaml of this repository.`,
  );
}

/**
 * Makes an enabled OIDC connection with a button in the dev tenant, and its client in the
 * upstream tenant. It first removes the clients of earlier runs with `clientPrefix`. Call
 * `removeUpstream` at the end: else each sign-in screen of the other gates shows the
 * connection.
 */
export async function createUpstream(connectionName: string, clientPrefix: string): Promise<Upstream> {
  const devTenant = await devTenantId();
  const tenantId = await upstreamTenantId();
  await removeOldClients(tenantId, clientPrefix);

  // 1. The connection of the dev tenant. The client of the provider does not exist at this time.
  const created = await admin<Connection>(`/tenants/${devTenant}/connections`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      type: 'oidc',
      name: connectionName,
      enabled: true,
      client_id: 'pending',
      client_secret: 'pending',
      issuer: upstreamIssuer,
      scopes: ['openid', 'email', 'profile'],
      trust_email_verified: true,
    }),
  });
  if (created.status !== 201) throw new Error(`POST connections: HTTP ${created.status} ${JSON.stringify(created.body)}`);
  const upstream: Upstream = { tenantId, clientId: '', connection: created.body };

  try {
    // 2. The client of the connection in the upstream tenant. Its redirect URI is the callback URL.
    const client = await admin<{ id: string; client_secret?: string }>(`/tenants/${tenantId}/clients`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        name: `${clientPrefix}${env.runId}`,
        first_party: true,
        redirect_uris: [created.body.callback_url],
        grant_types: ['authorization_code'],
        scopes: ['openid', 'email', 'profile'],
        token_endpoint_auth_method: 'client_secret_basic',
      }),
    });
    if (client.status !== 201 || !client.body.client_secret) {
      throw new Error(`POST clients of the upstream tenant: HTTP ${client.status}, ${client.body.client_secret ? 'a' : 'no'} secret`);
    }
    upstream.clientId = client.body.id;

    // 3. The connection gets the client ID and the secret.
    const path = `/tenants/${devTenant}/connections/${created.body.id}`;
    const etag = created.headers.get('etag') ?? (await admin(path)).headers.get('etag');
    if (!etag) throw new Error(`The connection ${created.body.id} has no ETag: the test cannot send If-Match`);
    const patched = await admin<Connection>(path, {
      method: 'PATCH',
      headers: { 'If-Match': etag, 'Content-Type': 'application/merge-patch+json' },
      body: JSON.stringify({ client_id: client.body.id, client_secret: client.body.client_secret }),
    });
    if (patched.status !== 200) throw new Error(`PATCH connection: HTTP ${patched.status} ${JSON.stringify(patched.body)}`);
  } catch (error) {
    /* Keep the cause of the failure. */
    await removeUpstream(upstream).catch(() => undefined);
    throw error;
  }
  return upstream;
}

/** Removes the connection of the dev tenant and its client in the upstream tenant. */
export async function removeUpstream(upstream: Upstream): Promise<void> {
  const failed: string[] = [];
  const removed = await admin(`/tenants/${await devTenantId()}/connections/${upstream.connection.id}`, { method: 'DELETE' });
  if (removed.status !== 204) failed.push(`DELETE connection: HTTP ${removed.status}`);
  if (upstream.clientId) {
    const res = await admin(`/tenants/${upstream.tenantId}/clients/${upstream.clientId}`, { method: 'DELETE' });
    if (res.status !== 204) failed.push(`DELETE client of the upstream tenant: HTTP ${res.status}`);
  }
  if (failed.length) throw new Error(failed.join(', '));
}

interface UpstreamFlow {
  state: string;
  csrf_token?: string;
  step?: { name: string } | null;
  result?: { redirect_to?: unknown } | null;
}

/**
 * The part of the provider: the person signs in at the upstream tenant with an email code.
 * The authorize endpoint of the upstream tenant sends the browser to its UI path
 * (`{ui_url}/sign-in?flow=`). No UI serves that tenant: the browser gets a 404 page there.
 * The test then sends the steps to the Flow API of the upstream tenant through
 * page.request, which has the cookies of the browser (the flow cookie). At the end, the browser opens the `redirect_to` of the result.
 * The upstream tenant sends the browser to the callback URL of the connection.
 */
export async function signInAtUpstream(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.waitForURL((url) => url.href.startsWith(`${UPSTREAM_UI}/sign-in?`));
  const flowId = new URL(page.url()).searchParams.get('flow');
  expect(flowId, 'the flow ID in the UI URL of the upstream tenant').toBeTruthy();
  const headers = { Accept: 'application/json', Origin: new URL(UPSTREAM_UI).origin };
  const read = await page.request.get(`${upstreamIssuer}/v1/flows/${flowId}`, { headers });
  expect(read.status(), 'GET the flow of the upstream tenant').toBe(200);
  let flow = (await read.json()) as UpstreamFlow;
  for (let i = 0; i < 6 && flow.state === 'active'; i++) {
    const step = flow.step?.name ?? '';
    const values: Record<string, unknown> =
      step === 'identifier'
        ? { identifier: email, method: 'email_code' }
        : step === 'code'
          ? { code: await inbox.nextCode() }
          : step === 'passkey_enroll'
            ? { action: 'skip' }
            : {};
    if (!Object.keys(values).length) throw new Error(`The upstream flow has the step "${step}". The test does not know it.`);
    const res = await page.request.post(`${upstreamIssuer}/v1/flows/${flowId}/submit`, {
      headers: { ...headers, 'X-OathID-CSRF': flow.csrf_token ?? '' },
      data: { step, values },
    });
    expect(res.status(), `POST the step ${step} of the upstream flow`).toBeLessThan(300);
    flow = (await res.json()) as UpstreamFlow;
  }
  expect(flow.state, 'the state of the upstream flow').toBe('completed');
  const target = flow.result?.redirect_to;
  expect(typeof target, 'the redirect_to of the upstream result').toBe('string');
  await page.goto(target as string);
}
