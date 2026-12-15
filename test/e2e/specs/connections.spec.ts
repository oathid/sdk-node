import { expect, test } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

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
