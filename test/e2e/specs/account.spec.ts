import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { env, personEmail, uniqueEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { authorize, client, discover } from '../support/oidc';
import { addVirtualAuthenticator } from '../support/webauthn';

// Gate: the account page (oathid/sdk-node#7). Each section of the page operates
// against the server: profile, passkeys, sessions, consents and the deletion of
// the account. A revocation of a session on the page ends that session. The
// deletion signs the person out, and the identity does not exist after it.
//
// The Preview 2 server has the settings flow and the session endpoints. The
// image of CI does not have them yet. Thus the suite runs only with
// OATHID_E2E_PREVIEW2=1.

test.skip(!process.env.OATHID_E2E_PREVIEW2, 'needs the Preview 2 server');
test.describe.configure({ mode: 'serial' });

const ACCOUNT = `${env.issuer}/account?client_id=${encodeURIComponent(env.clientId)}`;

/** Opens the account page. Without a session, the page goes to the sign-in, and comes back after it. */
async function openAccount(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.goto(ACCOUNT);
  const heading = page.getByRole('heading', { level: 1, name: 'Your account' });
  const signIn = page.getByLabel(ui.labels.identifier);
  await expect(heading.or(signIn)).toBeVisible();
  if (await signIn.isVisible()) {
    await ui.signInWithEmailCode(page, email, inbox);
    await ui.answerPasskeyOffer(page, false);
  }
  await page.waitForURL(/\/account\?/);
  await expect(heading).toBeVisible();
  await expect(page.locator('[data-section="sessions"]').getByText('The sessions load.')).toHaveCount(0);
}

function section(page: Page, key: string) {
  return page.locator(`[data-section="${key}"]`);
}

/** The status of GET /v1/session in a browser context, with its cookies. */
async function sessionStatus(context: BrowserContext): Promise<number> {
  const res = await context.request.get(`${env.issuer}/v1/session`, { headers: { Accept: 'application/json' } });
  return res.status();
}

test('profile: a person changes the name and saves it', async ({ page, browserName }) => {
  const email = personEmail('account-a', browserName);
  const inbox = await Inbox.open(email);
  await openAccount(page, email, inbox);
  const name = page.getByLabel('Name');
  await name.fill('Ada Lovelace');
  await section(page, 'group:profile').getByRole('button', { name: 'Save' }).click();
  await expect(section(page, 'group:profile').getByRole('status')).toContainText('The profile is saved.');
  await page.reload();
  await expect(page.getByLabel('Name')).toHaveValue('Ada Lovelace');
});

test('passkeys: a person adds a passkey and removes it', async ({ page, browserName }) => {
  const authenticator = await addVirtualAuthenticator(page);
  const email = personEmail('account-a', browserName);
  const inbox = await Inbox.open(email);
  await openAccount(page, email, inbox);
  const passkeys = section(page, 'group:passkey');
  const before = await passkeys.getByRole('button', { name: 'Remove' }).count();
  await passkeys.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(passkeys.getByRole('status')).toContainText('The credential is added.');
  await expect(passkeys.getByRole('button', { name: 'Remove' })).toHaveCount(before + 1);
  expect(await authenticator.credentialCount()).toBe(1);

  await passkeys.getByRole('button', { name: 'Remove' }).last().click();
  // A recent sign-in is necessary for a change of a credential. The session of
  // this test is new, thus the server does not ask for a step_up.
  await expect(passkeys.getByRole('status')).toContainText('The credential is removed.');
  await expect(passkeys.getByRole('button', { name: 'Remove' })).toHaveCount(before);
});

test('consents: a person revokes the consent of a third-party app', async ({ page, browserName }) => {
  // A third-party client: the authorize endpoint shows the consent step.
  const tenant = await devTenantId();
  const created = await admin<{ id: string }>(`/tenants/${tenant}/clients`, {
    method: 'POST',
    headers: { 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({
      name: `Notes ${env.runId}`,
      token_endpoint_auth_method: 'none',
      first_party: false,
      redirect_uris: [env.redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
    }),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const thirdParty = created.body.id;

  const email = personEmail('account-a', browserName);
  const inbox = await Inbox.open(email);
  await openAccount(page, email, inbox);
  const verifier = client.randomPKCECodeVerifier();
  const url = new URL(`${env.issuer}/oauth2/authorize`);
  url.search = new URLSearchParams({
    client_id: thirdParty,
    redirect_uri: env.redirectUri,
    response_type: 'code',
    scope: 'openid email',
    code_challenge: await client.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state: 'consent-test',
  }).toString();
  const callback = page.waitForRequest((req) => req.url().startsWith(env.redirectUri));
  await page.goto(url.href);
  await page.getByRole('button', { name: 'Allow' }).click();
  await callback;

  await openAccount(page, email, inbox);
  const consents = section(page, 'group:consent');
  await expect(consents.getByText(`Notes ${env.runId} has access to`)).toBeVisible();
  await consents
    .getByRole('button', { name: 'Revoke' })
    .last()
    .click();
  await expect(page.getByText('The consent is revoked.')).toBeVisible();
  await expect(page.getByText(`Notes ${env.runId} has access to`)).toHaveCount(0);
});

test('sessions: a revocation on the page ends that session', async ({ page, browser, browserName }) => {
  const email = personEmail('account-a', browserName);
  const inbox = await Inbox.open(email);

  // 1. A second browser signs in, and gets a refresh token.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  const config = await discover();
  const { tokens } = await authorize(otherPage, config, async (p) => {
    await ui.signInWithEmailCode(p, email, inbox);
    await ui.answerPasskeyOffer(p, false);
  });
  expect(tokens.refresh_token, 'refresh token').toBeTruthy();
  expect(await sessionStatus(other)).toBe(200);

  // 2. The first browser opens the account page and revokes the other session.
  await openAccount(page, email, inbox);
  const sessions = section(page, 'sessions');
  const items = sessions.getByRole('listitem');
  await expect(items.filter({ hasText: 'This device' })).toHaveCount(1);
  const count = await items.count();
  expect(count).toBeGreaterThanOrEqual(2);
  // The newest session that is not the current session is the session of step 1.
  await items
    .filter({ hasNotText: 'This device' })
    .first()
    .getByRole('button', { name: 'Revoke' })
    .click();
  await expect(sessions.getByRole('status')).toContainText('The session is ended.');
  await expect(items).toHaveCount(count - 1);

  // 3. The session of the second browser is ended, and its refresh token does not operate.
  expect(await sessionStatus(other)).toBe(401);
  const refresh = await client.refreshTokenGrant(config, tokens.refresh_token!).catch((e: unknown) => e);
  expect(refresh).toBeInstanceOf(client.ResponseBodyError);
  expect((refresh as InstanceType<typeof client.ResponseBodyError>).error).toBe('invalid_grant');
  await other.close();
});

test('deletion: the person is signed out, and the identity does not exist after it', async ({ page, context }) => {
  const email = uniqueEmail('account-del');
  const inbox = await Inbox.open(email);
  await openAccount(page, email, inbox);
  expect(await sessionStatus(context)).toBe(200);

  await page.getByRole('button', { name: 'Delete the account' }).click();
  const confirm = page.getByLabel('I want to delete my account');
  await expect(confirm).toBeVisible();
  await confirm.check();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByText('Your account is deleted.')).toBeVisible();

  expect(await sessionStatus(context)).toBe(401);
  const tenant = await devTenantId();
  const list = await admin<{ data: unknown[] }>(`/tenants/${tenant}/identities?identifier=${encodeURIComponent(email)}`);
  expect(list.status).toBe(200);
  expect(list.body.data).toEqual([]);
});
