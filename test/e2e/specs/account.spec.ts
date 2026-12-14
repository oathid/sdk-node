import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { createThirdPartyClient, requireServerFeatures } from '../support/capabilities';
import { env, personEmail, uniqueEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { authorize, client, discover } from '../support/oidc';
import { addVirtualAuthenticator } from '../support/webauthn';

// Gate: the account page (oathid/sdk-node#7). Each section of the page operates
// against the server: profile, passkeys, sessions, known devices, consents and the
// deletion of the account. A revocation of a session on the page ends that session.
// A revocation of a known device stops the device cookie of that browser, and its
// session stays (oathid/sdk-node#65). The deletion signs the person out, and the
// identity does not exist after it.
//
// The settings flow, the session endpoints, the known devices, the consent and the
// deletion are server features of Preview 2. A test skips if the server of the stack does not have its
// feature (support/capabilities.ts).

test.describe.configure({ mode: 'serial' });
test.beforeAll(() => requireServerFeatures('settings'));

const ACCOUNT = `${env.issuer}/account?client_id=${encodeURIComponent(env.clientId)}`;

/**
 * Opens the account page. Without a session, the page goes to the sign-in, and comes back after it.
 *
 * The account page shows its h1 before the settings flow loads. Without a session, the page
 * then goes to the sign-in page. Thus the h1 does not tell if the page has a session
 * (oathid/sdk-node#78). Wait for a form of the settings flow or for the field of the sign-in.
 */
async function openAccount(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.goto(ACCOUNT);
  const heading = page.getByRole('heading', { level: 1, name: 'Your account' });
  // A form of the steps settings and overview (SETTINGS_STEPS of the account element). A
  // form with only hidden inputs has no size. Thus find a form that a person can see.
  const settings = page
    .locator('oathid-account form[data-step="settings"], oathid-account form[data-step="overview"]')
    .filter({ visible: true })
    .first();
  // The account page also has the section "Email address" and the field "New email
  // address". Thus find the field of the sign-in by its exact name.
  const signIn = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
  await expect(settings.or(signIn)).toBeVisible();
  if (await signIn.isVisible()) {
    await ui.signInWithEmailCode(page, email, inbox);
    await ui.answerPasskeyOffer(page, false);
    await page.waitForURL(/\/account\?/);
  }
  await expect(heading).toBeVisible();
  await expect(settings).toBeVisible();
  await expect(section(page, 'sessions').getByText('The sessions load.')).toHaveCount(0);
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
  const thirdParty = (await createThirdPartyClient({ name: `Notes ${env.runId}`, redirectUri: env.redirectUri })).id;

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
  await page.goto(url.href);
  await page.getByRole('button', { name: 'Allow' }).click();
  // Wait for the end of the navigation to the redirect URI. A new navigation before it
  // interrupts it.
  await page.waitForURL((u) => u.href.startsWith(env.redirectUri));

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
  await requireServerFeatures('sessions');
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

interface DeviceSummary {
  id: string;
  current: boolean;
}

/** The status and the items of GET /v1/devices in a browser context, with its cookies. */
async function devicesOf(context: BrowserContext): Promise<{ status: number; data: DeviceSummary[] }> {
  const res = await context.request.get(`${env.issuer}/v1/devices`, { headers: { Accept: 'application/json' } });
  const data = res.ok() ? ((await res.json()) as { data: DeviceSummary[] }).data : [];
  return { status: res.status(), data };
}

/** The device cookie of a browser context: `oathid_device`, with the prefix and the suffix of the tenant cookie rules. */
async function deviceCookie(context: BrowserContext): Promise<string | undefined> {
  return (await context.cookies(env.issuer)).find((c) => /oathid_device/.test(c.name))?.value;
}

test('devices: a revocation on the page stops the known device of a second browser, and its session stays', async ({
  page,
  context,
  browser,
}) => {
  await requireServerFeatures('devices');
  // A new person: the list has only the devices of this test.
  const email = uniqueEmail('account-dev');
  const inbox = await Inbox.open(email);

  // 1. This browser signs in. The page shows it as the current known device.
  await openAccount(page, email, inbox);
  const devices = section(page, 'devices');
  const items = devices.getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('This browser');
  expect((await devicesOf(context)).data.filter((d) => d.current)).toHaveLength(1);

  // 2. A second browser signs in, and gets a second known device.
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await openAccount(otherPage, email, inbox);
  const second = (await devicesOf(other)).data.find((d) => d.current);
  expect(second, 'the current device of the second browser').toBeTruthy();
  expect(await deviceCookie(other), 'the device cookie of the second browser').toBeTruthy();

  // 3. This browser revokes the device of the second browser on the page.
  await openAccount(page, email, inbox);
  await expect(items).toHaveCount(2);
  const secondItem = devices.locator(`[data-device="${second!.id}"]`);
  await expect(secondItem).not.toContainText('This browser');
  await secondItem.getByRole('button', { name: 'Revoke' }).click();
  await expect(devices.getByRole('status')).toContainText('The device is revoked.');
  await expect(items).toHaveCount(1);
  await expect(secondItem).toHaveCount(0);

  // 4. The session of the second browser stays. Its device cookie is not a known device
  // after the revocation: its list has no current device. The contract gives such a
  // cookie the shared counters of the email address.
  expect(await sessionStatus(other)).toBe(200);
  const afterRevoke = await devicesOf(other);
  expect(afterRevoke.status).toBe(200);
  expect(afterRevoke.data.map((d) => d.id)).not.toContain(second!.id);
  expect(afterRevoke.data.filter((d) => d.current)).toEqual([]);
  await other.close();

  // 5. This browser revokes its own device after the confirmation. The server removes the
  // device cookie, and the session stays.
  expect(await deviceCookie(context), 'the device cookie of this browser').toBeTruthy();
  const current = items.filter({ hasText: 'This browser' });
  await current.getByRole('button', { name: 'Revoke', exact: true }).click();
  await current.getByRole('button', { name: 'Revoke this browser' }).click();
  await expect(devices.getByRole('status')).toContainText('This browser is not a known device.');
  await expect(items).toHaveCount(0);
  expect(await deviceCookie(context)).toBeUndefined();
  expect(await sessionStatus(context)).toBe(200);
});

test('deletion: the person is signed out, and the identity does not exist after it', async ({ page, context }) => {
  await requireServerFeatures('account_deletion');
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
