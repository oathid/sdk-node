import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';

// Gate: the start of a sign-in through an upstream provider (oathid/sdk-node#38). The test
// makes an OAuth 2 connection in the dev tenant. The identifier step of the sign-in then
// has one redirect node, "Continue with {name}". A person goes to the link with the
// keyboard only and opens it. The server sends the browser to the authorization endpoint
// of the provider, with the callback URL of the connection and PKCE.
//
// The provider is not real: its host is in the reserved domain "example" (RFC 2606). A
// route of the page answers the request to the provider. Thus the test stops at the
// provider, and does not complete the sign-in. The server does not call the provider.
//
// Connections are a server feature of Preview 3. The gate skips if the server of the
// stack does not have them (support/capabilities.ts). The project "quickstart" runs this
// file before quickstart.spec.ts, with one worker. The test removes the connection at
// the end, thus the other gates do not see the redirect node. It also removes the
// connections of earlier runs that stopped before their end.

const PROVIDER = 'https://upstream.example';
const CLIENT_ID = 'oathid-e2e';
const NAME_PREFIX = 'E2E provider ';

interface Connection {
  id: string;
  name: string;
  callback_url: string;
}

let connection: Connection | undefined;

/** Removes the connections of earlier runs that stopped before their end. */
async function removeOldConnections(tenantId: string): Promise<void> {
  const list = await admin<{ data: Connection[] }>(`/tenants/${tenantId}/connections?limit=200`);
  if (list.status !== 200) throw new Error(`GET connections: HTTP ${list.status}`);
  for (const old of list.body.data.filter((c) => c.name.startsWith(NAME_PREFIX))) {
    await admin(`/tenants/${tenantId}/connections/${old.id}`, { method: 'DELETE' });
  }
}

test.beforeAll(async () => {
  await requireServerFeatures('connections');
  const tenantId = await devTenantId();
  await removeOldConnections(tenantId);
  const res = await admin<Connection>(`/tenants/${tenantId}/connections`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({
      type: 'oauth2',
      name: `${NAME_PREFIX}${env.runId}`,
      enabled: true,
      client_id: CLIENT_ID,
      // The server must have a secret and the trust of the email claim. The test stops at the provider.
      client_secret: 'e2e-not-used',
      trust_email_verified: true,
      authorization_endpoint: `${PROVIDER}/authorize`,
      token_endpoint: `${PROVIDER}/token`,
      userinfo_endpoint: `${PROVIDER}/userinfo`,
      scopes: ['email'],
      mapping: { email: 'email' },
    }),
  });
  if (res.status !== 201) throw new Error(`POST connections: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  connection = res.body;
});

test.afterAll(async () => {
  if (!connection) return;
  const res = await admin(`/tenants/${await devTenantId()}/connections/${connection.id}`, { method: 'DELETE' });
  if (res.status !== 204) throw new Error(`DELETE connection ${connection.id}: HTTP ${res.status}`);
});

test('a person starts the sign-in through a connection with the keyboard only', async ({ page }) => {
  const created = connection!;
  const authorize: URL[] = [];
  await page.route(`${PROVIDER}/**`, (route) => {
    authorize.push(new URL(route.request().url()));
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>Provider</title><h1>Provider</h1></html>',
    });
  });

  await page.goto('/');
  await ui.tabTo(page, page.getByRole('button', { name: 'Sign in' }));
  await page.keyboard.press('Enter');
  await ui.expectSignInScreen(page);

  const link = page.getByRole('link', { name: `Continue with ${created.name}` });
  await expect(link).toBeVisible();
  const start = new URL((await link.getAttribute('href'))!);
  expect(start.origin).toBe(new URL(env.issuer).origin);
  expect(start.pathname).toMatch(new RegExp(`^/v1/flows/[^/]+/connections/${created.id}$`));
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the sign-in screen with a redirect node').toEqual([]);

  await ui.tabTo(page, link);
  await page.keyboard.press('Enter');
  await page.waitForURL(`${PROVIDER}/authorize**`);
  await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();

  expect(authorize).toHaveLength(1);
  const params = authorize[0]!.searchParams;
  expect(params.get('response_type')).toBe('code');
  expect(params.get('client_id')).toBe(CLIENT_ID);
  expect(params.get('redirect_uri')).toBe(created.callback_url);
  expect(params.get('scope')?.split(' ')).toContain('email');
  expect(params.get('state')).toBeTruthy();
  expect(params.get('code_challenge')).toBeTruthy();
  expect(params.get('code_challenge_method')).toBe('S256');
});

// Gate: a sign-in through an OIDC connection, from the button to the app (oathid/sdk-node#12).
// A second tenant of the same oathid container is the OIDC provider. Thus the test uses no
// image of a provider. The stack runs oathid in the dev role and publishes its public listener
// at env.upstreamUrl (deploy/compose.yaml). In the dev role only, oathid calls an upstream
// server with http. OATHID_UPSTREAM_ALLOWED_NETWORKS lets it call its own loopback address.
// The browser and oathid thus get to the issuer of the upstream tenant at the same URL.
//
// The person uses the keyboard only on the screens of the account app. The account app
// serves the tenant of its host only. Thus the test does the sign-in at the upstream tenant
// through its Flow API, with the cookies of the browser (see signInAtUpstream).
test.describe('a sign-in through an OIDC connection to a second tenant', () => {
  const UPSTREAM_SLUG = 'e2e-upstream';
  const upstreamIssuer = `${env.upstreamUrl}/t/${UPSTREAM_SLUG}`;
  /* The UI URL of the upstream tenant: a host in the reserved domain "example" (RFC 2606). A route of the page answers it. */
  const UPSTREAM_UI = 'https://upstream-ui.example';
  const CLIENT_PREFIX = 'E2E dev tenant ';

  interface Upstream {
    tenantId: string;
    clientId: string;
    connection: Connection;
  }

  let upstream: Upstream | undefined;

  /** Gives the ID of the upstream tenant. It makes the tenant if it does not exist. */
  async function upstreamTenantId(): Promise<string> {
    const list = await admin<{ data: Array<{ id: string; slug: string; issuer: string }> }>('/tenants?limit=200');
    if (list.status !== 200) throw new Error(`GET /tenants: HTTP ${list.status}`);
    const found = list.body.data.find((t) => t.slug === UPSTREAM_SLUG);
    if (found && found.issuer !== upstreamIssuer) {
      throw new Error(`The tenant ${UPSTREAM_SLUG} has the issuer ${found.issuer}, not ${upstreamIssuer}. Delete the tenant, or set OATHID_UPSTREAM_URL.`);
    }
    if (found) return found.id;
    const res = await admin<{ id: string }>('/tenants', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ slug: UPSTREAM_SLUG, name: 'E2E upstream provider', issuer: upstreamIssuer, ui_url: UPSTREAM_UI }),
    });
    if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.id;
  }

  /** Removes the clients of earlier runs that stopped before their end. */
  async function removeOldClients(tenantId: string): Promise<void> {
    const list = await admin<{ data: Array<{ id: string; name: string }> }>(`/tenants/${tenantId}/clients?limit=200`);
    if (list.status !== 200) throw new Error(`GET clients of the upstream tenant: HTTP ${list.status}`);
    for (const old of list.body.data.filter((c) => c.name.startsWith(CLIENT_PREFIX))) {
      await admin(`/tenants/${tenantId}/clients/${old.id}`, { method: 'DELETE' });
    }
  }

  /** Skips the test if the runner cannot get to the published listener of oathid. */
  async function requireUpstreamListener(): Promise<void> {
    const reachable = await fetch(`${env.upstreamUrl}/health/live`, { signal: AbortSignal.timeout(5_000) }).then(
      (res) => res.ok,
      () => false,
    );
    test.skip(
      !reachable,
      `The stack does not publish the public listener of oathid at ${env.upstreamUrl} (OATHID_UPSTREAM_URL). Use deploy/compose.yaml of this repository.`,
    );
  }

  test.beforeAll(async () => {
    await requireServerFeatures('connections');
    await requireUpstreamListener();
    const devTenant = await devTenantId();
    const tenantId = await upstreamTenantId();
    await removeOldClients(tenantId);

    // 1. The connection of the dev tenant. The client of the provider does not exist at this time.
    const created = await admin<Connection>(`/tenants/${devTenant}/connections`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        type: 'oidc',
        name: `${NAME_PREFIX}OIDC ${env.runId}`,
        enabled: true,
        client_id: 'pending',
        client_secret: 'pending',
        issuer: upstreamIssuer,
        scopes: ['openid', 'email', 'profile'],
        trust_email_verified: true,
      }),
    });
    if (created.status !== 201) throw new Error(`POST connections: HTTP ${created.status} ${JSON.stringify(created.body)}`);
    upstream = { tenantId, clientId: '', connection: created.body };

    // 2. The client of the connection in the upstream tenant. Its redirect URI is the callback URL.
    const client = await admin<{ id: string; client_secret?: string }>(`/tenants/${tenantId}/clients`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        name: `${CLIENT_PREFIX}${env.runId}`,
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
    const etag = created.headers.get('etag') ?? (await admin(path)).headers.get('etag') ?? '';
    const patched = await admin<Connection>(path, {
      method: 'PATCH',
      headers: { 'If-Match': etag, 'Content-Type': 'application/merge-patch+json' },
      body: JSON.stringify({ client_id: client.body.id, client_secret: client.body.client_secret }),
    });
    if (patched.status !== 200) throw new Error(`PATCH connection: HTTP ${patched.status} ${JSON.stringify(patched.body)}`);
  });

  test.afterAll(async () => {
    if (!upstream) return;
    const failed: string[] = [];
    const removed = await admin(`/tenants/${await devTenantId()}/connections/${upstream.connection.id}`, { method: 'DELETE' });
    if (removed.status !== 204) failed.push(`DELETE connection: HTTP ${removed.status}`);
    if (upstream.clientId) {
      const res = await admin(`/tenants/${upstream.tenantId}/clients/${upstream.clientId}`, { method: 'DELETE' });
      if (res.status !== 204) failed.push(`DELETE client of the upstream tenant: HTTP ${res.status}`);
    }
    upstream = undefined;
    if (failed.length) throw new Error(failed.join(', '));
  });

  /**
   * The part of the provider: the person signs in at the upstream tenant with an email code.
   * The authorize endpoint of the upstream tenant sends the browser to its UI path
   * (`{ui_url}/sign-in?flow=`). The account app does not serve that tenant, thus a route of
   * the page gives an empty page there. The test then sends the steps to the Flow API of the
   * upstream tenant through page.request, which has the cookies of the browser (the flow
   * cookie). At the end, the browser opens the `redirect_to` of the result. The upstream
   * tenant sends the browser to the callback URL of the connection.
   */
  async function signInAtUpstream(page: Page, email: string, inbox: Inbox): Promise<void> {
    await page.waitForURL(`${UPSTREAM_UI}/sign-in?flow=*`);
    const flowId = new URL(page.url()).searchParams.get('flow')!;
    const headers = { Accept: 'application/json', Origin: UPSTREAM_UI };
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

  interface UpstreamFlow {
    state: string;
    csrf_token?: string;
    step?: { name: string } | null;
    result?: { redirect_to?: unknown } | null;
  }

  test('a person signs in to the sample app through the OIDC connection with the keyboard only', async ({ page, browserName }) => {
    const created = upstream!.connection;
    const email = personEmail('upstream-oidc', browserName);
    const inbox = await Inbox.open(email);
    await page.route(`${UPSTREAM_UI}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Upstream</title><h1>Upstream provider</h1></html>',
      }),
    );

    await page.goto('/');
    await ui.tabTo(page, page.getByRole('button', { name: 'Sign in' }));
    await page.keyboard.press('Enter');
    await ui.expectSignInScreen(page);

    // The redirect nodes are one group. The link has the name of the connection.
    const link = page.getByRole('group').getByRole('link', { name: `Continue with ${created.name}` });
    await ui.tabTo(page, link);
    await page.keyboard.press('Enter');

    await signInAtUpstream(page, email, inbox);

    // The callback sends the browser back to the sign-in screen. The flow continues: the
    // offer of a passkey for the new identity, then the result.
    await page.waitForURL((url) => url.origin === new URL(env.issuer).origin || url.origin === new URL(env.sampleUrl).origin);
    const skip = page
      .getByRole('button', { name: ui.labels.skipPasskey })
      .or(page.getByRole('button', { name: ui.labels.skipPasskeyUnsupported }));
    const offered = await Promise.race([
      skip.waitFor({ state: 'visible', timeout: 30_000 }).then(
        () => true,
        () => false,
      ),
      page.waitForURL(`${env.sampleUrl}/**`, { timeout: 30_000 }).then(
        () => false,
        () => false,
      ),
    ]);
    if (offered) {
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await ui.tabTo(page, skip);
      await page.keyboard.press('Enter');
    }

    await expect(page).toHaveURL(`${env.sampleUrl}/`);
    await expect(page.locator('#signed-in')).toBeVisible();
    await expect(page.locator('#userinfo')).toContainText('"status": 200');
    const userinfo = JSON.parse((await page.locator('#userinfo').textContent()) ?? '{}') as { body: { email?: string } };
    expect(userinfo.body.email).toBe(email);
  });
});
