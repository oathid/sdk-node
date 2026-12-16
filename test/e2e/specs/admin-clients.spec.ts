import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { authorize, client } from '../support/oidc';

// Gate: a person makes a client with the method client_secret_post in the admin app, with the
// keyboard only (oathid/sdk-node#119). The client then gets tokens from the token endpoint of
// the stack with client_id and client_secret in the form body, and PKCE (S256). A request with
// the secret in the HTTP Basic header gets invalid_client: a client must use the method of its
// registration. A request with two methods gets invalid_request.
//
// The server feature is of Preview 3 (oathid/oathid#118, release 0.33.0). Without it, the test
// skips, and the skip text gives the response of the server (support/capabilities.ts). The test
// makes its client in the dev tenant, and deletes it at the end. The test never writes the
// secret to a log or to the message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

const MANY_TABS = 120;
const NAME_PREFIX = 'E2E secret post';

/* The client of the test. The test deletes it at the end, also after a failure. */
let created = { tenantId: '', clientId: '' };

test.afterEach(async () => {
  const { tenantId, clientId } = created;
  created = { tenantId: '', clientId: '' };
  if (!clientId) return;
  const res = await admin(`/tenants/${tenantId}/clients/${encodeURIComponent(clientId)}`, { method: 'DELETE' });
  if (res.status !== 204) throw new Error(`DELETE the client ${clientId}: HTTP ${res.status}`);
});

interface TokenError {
  status: number;
  error: unknown;
}

/** Removes the clients of the dev tenant with the name prefix, for example of earlier runs that stopped before their end. */
async function removeOldClients(tenantId: string, prefix: string): Promise<void> {
  const old: string[] = [];
  let cursor: string | null = null;
  do {
    const list: { status: number; body: { data: Array<{ id: string; name: string }>; next_cursor: string | null } } = await admin(
      `/tenants/${tenantId}/clients?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    if (list.status !== 200) throw new Error(`GET clients: HTTP ${list.status}`);
    old.push(...list.body.data.filter((c) => c.name.startsWith(prefix)).map((c) => c.id));
    cursor = list.body.next_cursor;
  } while (cursor);
  for (const id of old) {
    const res = await admin(`/tenants/${tenantId}/clients/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.status !== 204) throw new Error(`DELETE the old client ${id}: HTTP ${res.status}`);
  }
}

/** Sends a token request that the server must refuse, and gives the status and the OAuth error code. */
async function refusedTokenRequest(endpoint: string, body: URLSearchParams, headers: Record<string, string>): Promise<TokenError> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body,
  });
  const text = await res.text();
  let error: unknown = null;
  try {
    error = (JSON.parse(text) as { error?: unknown }).error ?? null;
  } catch {
    error = null;
  }
  return { status: res.status, error };
}

test('a person makes a client_secret_post client with the keyboard only, and the client gets tokens with the secret in the form body and PKCE', async ({
  page,
  browserName,
}) => {
  await requireServerFeatures('client_secret_post');
  const tenantId = await devTenantId();
  const prefix = `${NAME_PREFIX} ${browserName} `;
  await removeOldClients(tenantId, prefix);

  // 1. The admin app, with the keyboard only: Tab, an arrow key, Space, Enter and typed text.
  await page.addInitScript((key) => sessionStorage.setItem('oathid.admin.apiKey', key), env.adminKey);
  await page.goto(`${env.adminUrl}/#/tenants/${tenantId}/clients/new`);
  await expect(page.getByRole('heading', { level: 1, name: 'Create a client' })).toBeVisible();
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
  await ui.tabTo(page, page.getByLabel('Name'), MANY_TABS);
  await page.keyboard.type(`${prefix}${env.runId}`);
  await ui.pressTab(page);
  await expect(page.getByRole('radio', { name: 'Client secret (HTTP Basic)' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Client secret (form body)' })).toBeChecked();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the create form').toEqual([]);
  await ui.pressTab(page);
  await expect(page.getByLabel('Redirect URIs')).toBeFocused();
  await page.keyboard.type(env.redirectUri);
  // A first-party client gets no consent step.
  await ui.tabTo(page, page.getByLabel('First-party client'), MANY_TABS);
  await page.keyboard.press('Space');
  await expect(page.getByLabel('First-party client')).toBeChecked();
  await ui.tabTo(page, page.getByRole('button', { name: 'Create client' }), MANY_TABS);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'The client is created.' })).toBeFocused();
  const clientId = ((await page.locator('.properties code').first().textContent()) ?? '').trim();
  expect(clientId).toMatch(/^cli_/);
  created = { tenantId, clientId };
  const secret = ((await page.locator('#client-secret').textContent()) ?? '').trim();
  expect(secret.length > 0, 'the page shows the client secret').toBe(true);
  await expect(page.locator('.properties')).toContainText('Client secret (form body)');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the new client').toEqual([]);

  // 2. The Admin API keeps the method, and its read gives no secret.
  const stored = await admin<Record<string, unknown>>(`/tenants/${tenantId}/clients/${clientId}`);
  expect(stored.status).toBe(200);
  expect(stored.body.token_endpoint_auth_method).toBe('client_secret_post');
  expect(stored.body.type).toBe('confidential');
  expect(Object.hasOwn(stored.body, 'client_secret'), 'the read has client_secret').toBe(false);

  // 3. A standard OIDC client library gets the tokens. The test records each token request.
  const config = await client.discovery(
    new URL(env.issuer),
    clientId,
    { redirect_uris: [env.redirectUri], token_endpoint_auth_method: 'client_secret_post' },
    client.ClientSecretPost(secret),
    // The dev stack uses http on localhost. A production issuer uses https.
    { execute: [client.allowInsecureRequests] },
  );
  const meta = config.serverMetadata();
  expect(meta.token_endpoint_auth_methods_supported).toContain('client_secret_post');
  const tokenEndpoint = meta.token_endpoint ?? '';
  const authorizationEndpoint = meta.authorization_endpoint ?? '';
  const sent: Array<{ headers: string[]; body: URLSearchParams }> = [];
  config[client.customFetch] = (url, options) => {
    if (url === tokenEndpoint) {
      sent.push({ headers: Object.keys(options.headers).map((name) => name.toLowerCase()), body: new URLSearchParams(String(options.body)) });
    }
    return fetch(url, options as RequestInit);
  };
  const authorizeRequest = page.waitForRequest((req) => req.url().startsWith(authorizationEndpoint), { timeout: 60_000 });
  // If the sign-in stops with an error, nothing waits for this promise.
  authorizeRequest.catch(() => undefined);

  const email = personEmail('secret-post', browserName);
  const inbox = await Inbox.open(email);
  const { tokens } = await authorize(page, config, async (p) => {
    await ui.signInWithEmailCode(p, email, inbox);
    await ui.answerPasskeyOffer(p, false);
  });

  // PKCE with S256. The code verifier of the token request gives the code challenge of the authorization request.
  const authorizeUrl = new URL((await authorizeRequest).url());
  expect(authorizeUrl.searchParams.get('client_id')).toBe(clientId);
  expect(authorizeUrl.searchParams.get('code_challenge_method')).toBe('S256');
  expect(sent).toHaveLength(1);
  const exchange = sent[0]!;
  const verifier = exchange.body.get('code_verifier') ?? '';
  expect(createHash('sha256').update(verifier).digest('base64url')).toBe(authorizeUrl.searchParams.get('code_challenge'));
  // The method client_secret_post sends client_id and client_secret in the form body, with no Authorization header.
  expect(exchange.body.get('grant_type')).toBe('authorization_code');
  expect(exchange.body.get('client_id')).toBe(clientId);
  expect(exchange.body.get('client_secret') === secret, 'the form body has the client secret').toBe(true);
  expect(exchange.headers).not.toContain('authorization');
  expect(tokens.access_token).toBeTruthy();
  expect([tokens.claims()?.aud].flat()).toContain(clientId);
  expect(tokens.refresh_token, 'a refresh token for offline_access').toBeTruthy();

  // 4. The client must use the method of its registration. A failed client authentication
  // does not use the refresh token.
  const basic = `Basic ${Buffer.from(`${encodeURIComponent(clientId)}:${encodeURIComponent(secret)}`).toString('base64')}`;
  const refresh = { grant_type: 'refresh_token', refresh_token: tokens.refresh_token ?? '' };
  expect(await refusedTokenRequest(tokenEndpoint, new URLSearchParams(refresh), { Authorization: basic }), 'the secret in the HTTP Basic header').toEqual({
    status: 401,
    error: 'invalid_client',
  });
  expect(
    await refusedTokenRequest(tokenEndpoint, new URLSearchParams({ ...refresh, client_id: clientId, client_secret: secret }), { Authorization: basic }),
    'the secret in the HTTP Basic header and in the form body',
  ).toEqual({ status: 400, error: 'invalid_request' });
  const refreshed = await client.refreshTokenGrant(config, tokens.refresh_token ?? '');
  expect(refreshed.access_token).toBeTruthy();
  expect(sent).toHaveLength(2);
  expect(sent[1]!.body.get('client_secret') === secret, 'the form body of the refresh request has the client secret').toBe(true);
});
