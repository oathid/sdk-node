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
//   server with http. OATHID_OUTBOUND_ALLOWED_NETWORKS lets it call its own loopback
//   address. The browser and oathid thus get to the issuer of the upstream tenant at the
//   same URL.
// - The account app serves the tenant of its host only. The UI URL of the upstream tenant
//   is a host in the reserved domain "example" (RFC 2606), and the browser never opens it.
//   Playwright routes only the first URL of a navigation, not the target of a redirect.
//   Thus a route of the start URL of the connection sends the request itself. It keeps the
//   redirect to the authorize endpoint of the upstream tenant (routeUpstreamStart). The
//   test then sends the authorize request and the steps of the upstream sign-in through
//   page.request, with the cookies of the browser (signInAtUpstream).

const UPSTREAM_SLUG = 'e2e-upstream';
/** The issuer of the upstream tenant. */
export const upstreamIssuer = `${env.upstreamUrl}/t/${UPSTREAM_SLUG}`;
/* The UI URL of the upstream tenant. The browser never opens it. */
const UPSTREAM_UI = 'https://upstream-ui.example';

interface Tenant {
  id: string;
  slug: string;
  issuer: string;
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
    if (found) return found.id;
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

/** The authorize URLs of the upstream tenant that the start URL of a connection gave. */
export interface UpstreamStart {
  /** Waits for the next authorize URL. */
  next(): Promise<string>;
  /** Gives all the authorize URLs that the route got, also the URLs that next() gave. */
  all(): string[];
}

/* The start URL of a connection: `{issuer}/v1/flows/{flow_id}/connections/{connection_id}`. */
const START_PATH = /^\/v1\/flows\/[^/]+\/connections\/[^/]+$/;

/* A page that replaces its location with a URL. WebKit cannot fulfill a request with a redirect status. */
const replacePage = (url: string) => `<!doctype html><html lang="en"><title>Redirect</title><script>location.replace(${JSON.stringify(url)})</script></html>`;

/**
 * Routes the start URLs of the connections of the dev tenant. Call it before the page opens
 * the link of a connection. The route sends the request with the cookies of the browser,
 * without the redirect. For a redirect to the upstream tenant, the route keeps the authorize
 * URL and gives a page of the provider. For each other
 * redirect (for example to the step `step_up` of the account page), the page goes to the
 * target of the redirect.
 */
export async function routeUpstreamStart(page: Page): Promise<UpstreamStart> {
  const issuer = new URL(env.issuer);
  const found: string[] = [];
  const all: string[] = [];
  await page.route(
    (url) => url.origin === issuer.origin && START_PATH.test(url.pathname),
    async (route) => {
      const res = await route.fetch({ maxRedirects: 0 });
      const location = res.headers()['location'];
      const target = location ? new URL(location, route.request().url()).href : undefined;
      if (target?.startsWith(`${upstreamIssuer}/oauth2/authorize?`)) {
        found.push(target);
        all.push(target);
        await route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<!doctype html><html lang="en"><title>Upstream</title><h1>Upstream provider</h1></html>',
        });
      } else if (target) {
        await route.fulfill({ status: 200, contentType: 'text/html', body: replacePage(target) });
      } else {
        await route.fulfill({ response: res });
      }
    },
  );
  return {
    async next() {
      await expect.poll(() => found.length, { message: 'the start URL of the connection sends the browser to the upstream tenant' }).toBeGreaterThan(0);
      return found.shift()!;
    },
    all: () => [...all],
  };
}

interface UpstreamFlow {
  state: string;
  csrf_token?: string;
  step?: { name: string } | null;
  result?: { redirect_to?: unknown } | null;
}

/*
 * The values of a step of the upstream flow: the sign-in, or with `stepUp` the step-up, with
 * an email code. Gives undefined for a different step.
 */
async function upstreamValues(step: string, email: string, inbox: Inbox, stepUp: boolean): Promise<Record<string, unknown> | undefined> {
  switch (step) {
    case 'identifier':
      return stepUp ? undefined : { identifier: email, method: 'email_code' };
    case 'step_up':
      return stepUp ? { method: 'email_code' } : undefined;
    case 'code':
      return { code: await inbox.nextCode() };
    case 'passkey_enroll':
      return { action: 'skip' };
    default:
      return undefined;
  }
}

/**
 * The part of the provider: the person signs in at the upstream tenant with an email code.
 * The test sends the authorize request that the start URL gave (see routeUpstreamStart).
 * The authorize endpoint gives the redirect to the UI path of the upstream tenant
 * (`{ui_url}/sign-in?flow=`). The start URL of a step-up sends `max_age=0`. If the browser
 * has a session at the upstream tenant, the redirect then goes to its step_up flow
 * (`{ui_url}/step-up?flow=`). Give `stepUp` for that redirect. The person then confirms with
 * an email code. No UI serves that
 * tenant, thus the test sends the steps to the Flow API of the upstream tenant. The requests
 * of page.request have the cookies of the browser. An example is the flow cookie of the authorize response. At the end, the browser opens the
 * `redirect_to` of the result. The upstream tenant sends the browser to the callback URL of
 * the connection.
 */
export async function signInAtUpstream(
  page: Page,
  start: UpstreamStart,
  email: string,
  inbox: Inbox,
  { stepUp = false }: { stepUp?: boolean } = {},
): Promise<void> {
  const headers = { Accept: 'application/json', Origin: new URL(UPSTREAM_UI).origin };
  const authorize = await page.request.get(await start.next(), { headers: { Accept: 'text/html' }, maxRedirects: 0 });
  expect([302, 303], 'the status of the authorize endpoint of the upstream tenant').toContain(authorize.status());
  const ui = new URL(authorize.headers()['location'] ?? '', UPSTREAM_UI);
  expect(`${ui.origin}${ui.pathname}`, 'the authorize endpoint sends the browser to the UI of the upstream tenant').toBe(
    `${UPSTREAM_UI}/${stepUp ? 'step-up' : 'sign-in'}`,
  );
  const flowId = ui.searchParams.get('flow');
  expect(flowId, 'the flow ID in the UI URL of the upstream tenant').toBeTruthy();
  const read = await page.request.get(`${upstreamIssuer}/v1/flows/${flowId}`, { headers });
  expect(read.status(), 'GET the flow of the upstream tenant').toBe(200);
  let flow = (await read.json()) as UpstreamFlow;
  for (let i = 0; i < 6 && flow.state === 'active'; i++) {
    const step = flow.step?.name ?? '';
    const values = await upstreamValues(step, email, inbox, stepUp);
    if (!values) throw new Error(`The upstream flow has the step "${step}". The test does not know it.`);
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
  // The callback sends the browser to a screen of the account app. A completed flow can open a
  // different page immediately, thus the caller waits for the next page.
  await page.goto(target as string, { waitUntil: 'commit' });
}
