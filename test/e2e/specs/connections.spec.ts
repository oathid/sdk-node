import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures, requireStepUpConnection } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { authorize, discover } from '../support/oidc';
import {
  createUpstream,
  removeOldConnections,
  removeUpstream,
  requireUpstreamListener,
  routeUpstreamStart,
  signInAtUpstream,
  type Connection,
  type Upstream,
  type UpstreamStart,
} from '../support/upstream';

// Gate: the start of a sign-in through an upstream provider (oathid/sdk-node#38). The test
// makes an OAuth 2 connection in the dev tenant. The identifier step of the sign-in then
// has one redirect node, "Continue with {name}". A person goes to the link with the
// keyboard only and opens it. The server sends the browser to the authorization endpoint
// of the provider, with the callback URL of the connection and PKCE.
//
// The provider is not real: its host is in the reserved domain "example" (RFC 2606), thus
// the host does not resolve. The server sends the browser to the provider with a redirect,
// and Playwright routes only the first URL of a navigation. Thus a route of the start URL
// sends the request itself, keeps the redirect and gives a page of the provider. The test
// stops at the provider, and does not complete the sign-in. The server does not call the
// provider.
//
// Connections are a server feature of Preview 3. The gate skips if the server of the
// stack does not have them (support/capabilities.ts). The project "quickstart" runs this
// file before quickstart.spec.ts, with one worker. The test removes the connection at
// the end, thus the other gates do not see the redirect node. It also removes the
// connections of earlier runs that stopped before their end.

const PROVIDER = 'https://upstream.example';
const CLIENT_ID = 'oathid-e2e';
const NAME_PREFIX = 'E2E provider ';

let connection: Connection | undefined;

test.beforeAll(async () => {
  await requireServerFeatures('connections');
  const tenantId = await devTenantId();
  await removeOldConnections(NAME_PREFIX);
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
  /* The responses of the start URL: the status and the Location header. */
  const starts: Array<{ status: number; location: URL | undefined }> = [];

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

  await page.route(
    (url) => url.origin === start.origin && url.pathname === start.pathname,
    async (route) => {
      const res = await route.fetch({ maxRedirects: 0 });
      const location = res.headers()['location'];
      starts.push({ status: res.status(), location: location ? new URL(location, start) : undefined });
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Provider</title><h1>Provider</h1></html>',
      });
    },
  );
  await ui.tabTo(page, link);
  await page.keyboard.press('Enter');
  /* The page of the route shows. Only the status and the Location header below prove the redirect to the provider. */
  await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();

  expect(starts, 'the route of the start URL got the request').toHaveLength(1);
  expect(starts[0]!.status).toBe(303);
  const authorize = starts[0]!.location;
  expect(authorize?.origin, 'the start URL sends the browser to the provider').toBe(PROVIDER);
  expect(authorize?.pathname).toBe('/authorize');
  const params = authorize!.searchParams;
  expect(params.get('response_type')).toBe('code');
  expect(params.get('client_id')).toBe(CLIENT_ID);
  expect(params.get('redirect_uri')).toBe(created.callback_url);
  expect(params.get('scope')?.split(' ')).toContain('email');
  expect(params.get('state')).toBeTruthy();
  expect(params.get('code_challenge')).toBeTruthy();
  expect(params.get('code_challenge_method')).toBe('S256');
});

// Gate: a sign-in through an OIDC connection, from the button to the app (oathid/sdk-node#12).
// A second tenant of the same oathid container is the OIDC provider (support/upstream.ts).
// The stack runs oathid in the dev role and publishes its public listener at
// env.upstreamUrl (deploy/compose.yaml).
//
// The person uses the keyboard only on the screens of the account app. The account app
// serves the tenant of its host only. Thus the test does the sign-in at the upstream tenant
// through its Flow API, with the cookies of the browser (see signInAtUpstream).
test.describe('a sign-in through an OIDC connection to a second tenant', () => {
  let upstream: Upstream | undefined;

  test.beforeAll(async () => {
    await requireServerFeatures('connections');
    await requireUpstreamListener();
    upstream = await createUpstream(`${NAME_PREFIX}OIDC ${env.runId}`, 'E2E dev tenant ');
  });

  test.afterAll(async () => {
    if (!upstream) return;
    const created = upstream;
    upstream = undefined;
    await removeUpstream(created);
  });

  test('a person signs in to the sample app through the OIDC connection with the keyboard only', async ({ page, browserName }) => {
    const created = upstream!.connection;
    const email = personEmail('upstream-oidc', browserName);
    const inbox = await Inbox.open(email);

    await page.goto('/');
    await ui.tabTo(page, page.getByRole('button', { name: 'Sign in' }));
    await page.keyboard.press('Enter');
    await ui.expectSignInScreen(page);

    // The redirect nodes are one group. The link has the name of the connection.
    const link = page.getByRole('group').getByRole('link', { name: `Continue with ${created.name}` });
    const start = await routeUpstreamStart(page);
    await ui.tabTo(page, link);
    await page.keyboard.press('Enter');

    await signInAtUpstream(page, start, email, inbox);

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

// Gate: a step-up through an OIDC connection (oathid/sdk-node#108). The test provider is the
// upstream tenant of the gate above. A person signs in to the sample app through the
// connection. Then the authorization request of the sample app has `max_age=0`. The session
// exists, thus OathID starts a step_up flow, and the step-up screen shows the link of the
// connection of the identity. The person confirms through the provider with the keyboard
// only, and the sample app gets a new code.
//
// The start URL of the step-up sends `max_age=0` to the provider. The browser has a session
// at the upstream tenant, thus that tenant starts its own step_up flow (see signInAtUpstream).
//
// The step-up through a connection is a server feature of Preview 3 (server release
// 0.29.0). The probe of the feature must have a session, thus it reads the flow of the
// step-up screen (requireStepUpConnection). Without the feature, the test skips.
test.describe('a step-up through an OIDC connection to a second tenant', () => {
  let upstream: Upstream | undefined;

  test.beforeAll(async () => {
    await requireServerFeatures('connections', 'step_up');
    await requireUpstreamListener();
    upstream = await createUpstream(`${NAME_PREFIX}Step-up ${env.runId}`, 'E2E step-up ');
  });

  test.afterAll(async () => {
    if (!upstream) return;
    const created = upstream;
    upstream = undefined;
    await removeUpstream(created);
  });

  /* The offer of a passkey after the first sign-in, if the screen shows it: the person skips it with the keyboard. */
  async function skipPasskeyOffer(page: Page): Promise<void> {
    const skip = page
      .getByRole('button', { name: ui.labels.skipPasskey })
      .or(page.getByRole('button', { name: ui.labels.skipPasskeyUnsupported }));
    const offered = await Promise.race([
      skip.waitFor({ state: 'visible', timeout: 30_000 }).then(
        () => true,
        () => false,
      ),
      page.waitForURL((url) => url.origin !== new URL(env.issuer).origin, { timeout: 30_000 }).then(
        () => false,
        () => false,
      ),
    ]);
    if (!offered) return;
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await ui.tabTo(page, skip);
    await page.keyboard.press('Enter');
  }

  test('the sample app asks for a new sign-in, and the person confirms it through the connection with the keyboard only', async ({ page, browserName }) => {
    const created = upstream!.connection;
    const email = personEmail('upstream-step-up', browserName);
    const inbox = await Inbox.open(email);
    const config = await discover();
    const routed = await routeUpstreamStart(page);
    /* The authorize URLs of the upstream tenant that the start URLs gave. */
    const authorizeUrls: string[] = [];
    const start: UpstreamStart = {
      async next() {
        const url = await routed.next();
        authorizeUrls.push(url);
        return url;
      },
    };

    // 1. The person signs in through the connection. OathID makes an identity with the
    //    credential of the connection.
    const first = await authorize(page, config, async (p) => {
      await ui.expectSignInScreen(p);
      await ui.tabTo(p, p.getByRole('group').getByRole('link', { name: `Continue with ${created.name}` }));
      await p.keyboard.press('Enter');
      await signInAtUpstream(p, start, email, inbox);
      await skipPasskeyOffer(p);
    });
    const signedIn = first.tokens.claims()!;
    // The claim auth_time has a resolution of one second. Thus the test waits for more than
    // one second. Then the auth_time of the step-up is larger, also on a fast computer.
    await page.waitForTimeout(1_100);

    // 2. The authorization request of the sample app has `max_age=0`. OathID sends the browser
    //    to the step-up screen. The step step_up has the link of the connection in the group
    //    connection.
    const second = await authorize(
      page,
      config,
      async (p) => {
        await p.waitForURL(/\/step-up\?flow=/);
        await expect(p.getByRole('heading', { level: 1, name: ui.labels.stepUpTitle })).toBeFocused();
        await requireStepUpConnection(p, created.id);
        const link = p.locator('[data-section="group:connection"]').getByRole('group').getByRole('link', { name: `Continue with ${created.name}` });
        await expect(link).toBeVisible();
        expect(await axeViolations(p), 'WCAG 2.2 AA violations on the step-up screen with a connection').toEqual([]);
        expect(authorizeUrls, 'the step-up screen does not open the provider without a click').toHaveLength(1);

        // 3. The person opens the link. The provider confirms the person, and the callback
        //    sends the browser back to the step-up screen. The flow is completed, and the
        //    screen opens the authorize endpoint again. The sample app gets a new code.
        await ui.tabTo(p, link);
        await p.keyboard.press('Enter');
        await signInAtUpstream(p, start, email, inbox);
      },
      undefined,
      { max_age: '0' },
    );
    const steppedUp = second.tokens.claims()!;
    expect(steppedUp.sub, 'the step-up keeps the identity').toBe(signedIn.sub);
    expect(steppedUp.auth_time, 'the step-up gives a new authentication time').toBeGreaterThan(signedIn.auth_time!);
    expect(authorizeUrls).toHaveLength(2);
    expect(new URL(authorizeUrls[1]!).searchParams.get('max_age'), 'the start URL of the step-up asks the provider for a new sign-in').toBe('0');
  });
});
