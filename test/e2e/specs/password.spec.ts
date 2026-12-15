import { expect, test, type Locator, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env, uniqueEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { discover } from '../support/oidc';

// Gate: the passwords (oathid/sdk-node#11, Preview 3). The test adds the method password
// to the flow definitions sign_in and registration with the Admin API, and restores them
// at the end. A person registers with a password on the registration screen and signs out
// on the logout screen. Then the person signs in to the sample app with the password. Each
// step uses the keyboard only: Tab, Enter, Space and typed text.
//
// The passwords are a server feature of Preview 3 (oathid v0.15.0). The gate skips if the
// server of the stack does not have it (support/capabilities.ts). The sign-out uses the
// logout flow of Preview 2.

test.describe.configure({ mode: 'serial' });

interface FlowDefinition {
  enabled: boolean;
  methods: string[];
  [member: string]: unknown;
}

const restores: Array<() => Promise<void>> = [];

/** Adds a method to a flow definition with If-Match, and gives the function that restores the definition. */
async function addMethod(flowType: string, method: string): Promise<() => Promise<void>> {
  const path = `/tenants/${await devTenantId()}/flow-definitions/${flowType}`;
  const before = await admin<FlowDefinition>(path);
  expect(before.status, `GET ${flowType}`).toBe(200);
  const { type: _type, updated_at: _updated, ...original } = before.body;
  if (!original.methods.includes(method)) {
    const put = await admin(path, {
      method: 'PUT',
      headers: { 'If-Match': before.headers.get('etag') ?? '' },
      body: JSON.stringify({ ...original, methods: [...original.methods, method] }),
    });
    expect(put.status, `PUT ${flowType} with the method ${method}: ${JSON.stringify(put.body)}`).toBe(200);
  }
  return async () => {
    const now = await admin(path);
    const res = await admin(path, { method: 'PUT', headers: { 'If-Match': now.headers.get('etag') ?? '' }, body: JSON.stringify(original) });
    expect(res.status, `PUT ${flowType} (restore)`).toBe(200);
  };
}

test.beforeAll(async () => {
  await requireServerFeatures('password', 'logout');
  restores.push(await addMethod('sign_in', 'password'));
  restores.push(await addMethod('registration', 'password'));
});

test.afterAll(async () => {
  for (const restore of restores.splice(0).reverse()) {
    await restore();
  }
});

// The dev seed registers this post-logout redirect URI for the sample client.
const postLogoutRedirectUri = `${env.sampleUrl}/`;

/** Skips the passkey offer with the keyboard, if the account app shows it. */
async function skipPasskeyOffer(page: Page, done: Locator): Promise<void> {
  const skip = page
    .getByRole('button', { name: ui.labels.skipPasskey })
    .or(page.locator('form').filter({ hasText: ui.labels.passkeyUnsupported }).getByRole('button', { name: ui.labels.skipPasskeyUnsupported }));
  await expect(skip.or(done).first()).toBeVisible({ timeout: 30_000 });
  if (await skip.first().isVisible()) {
    await ui.tabTo(page, skip.first());
    await page.keyboard.press('Enter');
  }
}

/** Selects the text of the focused field and types a new value. */
async function replaceText(page: Page, text: string): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  await page.keyboard.type(text);
}

test('a person registers with a password, signs out, and signs in with the password with the keyboard only', async ({ page }) => {
  const email = uniqueEmail('password');
  const password = `horse-battery-staple-${Math.random().toString(36).slice(2, 10)}`;
  const inbox = await Inbox.open(email);

  // 1. Register with a password on the registration screen.
  await page.goto(`${env.issuer}/registration?client_id=${encodeURIComponent(env.clientId)}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Register' })).toBeVisible();
  const registerButton = page.getByRole('button', { name: 'Register with a password' });
  await expect(registerButton).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the identifier step').toEqual([]);
  await ui.tabTo(page, page.getByRole('textbox', { name: ui.labels.identifier, exact: true }));
  await page.keyboard.type(email);
  await ui.tabTo(page, registerButton);
  await page.keyboard.press('Enter');

  const code = page.getByLabel(ui.labels.code);
  await expect(code).toBeVisible();
  await ui.tabTo(page, code);
  await page.keyboard.type(await inbox.nextCode());
  await page.keyboard.press('Enter');

  // The step password_create: first the identifier as a read-only username field, then the new password.
  const newPassword = page.getByLabel('New password');
  await expect(newPassword).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await ui.pressTab(page);
  const username = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
  await expect(username).toBeFocused();
  await expect(username).toHaveValue(email);
  await expect(username).toHaveAttribute('readonly', '');
  await expect(username).toHaveAttribute('autocomplete', 'username');
  await ui.pressTab(page);
  await expect(newPassword).toBeFocused();
  await expect(newPassword).toHaveAttribute('autocomplete', 'new-password');
  const hint = (await page.locator('.oathid-field-hint').textContent())?.trim() ?? '';
  expect(hint).toMatch(/^Use \d+ to \d+ characters\.$/);
  await expect(newPassword).toHaveAccessibleDescription(hint);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the step password_create').toEqual([]);

  // A short password gets the length error of the server.
  await page.keyboard.type('short');
  await page.keyboard.press('Enter');
  await expect(newPassword).toHaveAttribute('aria-invalid', 'true');
  await expect(newPassword).toBeFocused();
  await expect(newPassword).toHaveAccessibleDescription(`${hint} ${hint}`);
  await replaceText(page, password);
  await page.keyboard.press('Enter');

  const signedIn = page.getByText('You are signed in.');
  await skipPasskeyOffer(page, signedIn);
  await expect(signedIn).toBeVisible();

  // 2. Sign out on the logout screen of the account app.
  const config = await discover();
  const endSession = new URL(config.serverMetadata().end_session_endpoint!);
  endSession.searchParams.set('client_id', env.clientId);
  endSession.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri);
  await page.goto(endSession.href);
  await ui.answerLogoutWithKeyboard(page, true);
  await page.waitForURL((url) => url.href.startsWith(postLogoutRedirectUri));
  const session = await page.request.get(`${env.issuer}/v1/session`, { headers: { Accept: 'application/json' } });
  expect(session.status(), 'no session after the sign-out').toBe(401);

  // 3. Sign in to the sample app with the password.
  await page.goto('/');
  await ui.tabTo(page, page.getByRole('button', { name: 'Sign in' }));
  await page.keyboard.press('Enter');
  const identifier = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
  await expect(identifier).toBeVisible();
  await ui.tabTo(page, identifier);
  await page.keyboard.type(email);
  await ui.tabTo(page, page.getByRole('button', { name: 'Sign in with a password' }));
  await page.keyboard.press('Enter');

  // The step password: an incorrect password first, then the correct password.
  const passwordField = page.getByLabel('Password', { exact: true });
  await expect(passwordField).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await ui.pressTab(page);
  await expect(username).toBeFocused();
  await expect(username).toHaveValue(email);
  await ui.pressTab(page);
  await expect(passwordField).toBeFocused();
  await expect(passwordField).toHaveAttribute('autocomplete', 'current-password');
  await expect(page.getByRole('link', { name: 'Forgot your password?' })).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the step password').toEqual([]);
  await page.keyboard.type(`${password}-incorrect`);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('The identifier or the password is not correct.');

  await ui.tabTo(page, passwordField);
  await replaceText(page, password);
  await ui.pressTab(page);
  const show = page.getByRole('button', { name: 'Show the password' });
  await expect(show).toBeFocused();
  await page.keyboard.press('Space');
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  await expect(passwordField).toHaveAttribute('type', 'text');
  await expect(passwordField).toHaveValue(password);
  await page.keyboard.press('Space');
  await expect(passwordField).toHaveAttribute('type', 'password');
  await ui.pressTab(page);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');

  const sample = page.locator('#signed-in');
  await skipPasskeyOffer(page, sample);
  await expect(page).toHaveURL(`${env.sampleUrl}/`);
  await expect(sample).toBeVisible();
  const claims = JSON.parse((await page.locator('#claims').textContent()) ?? '{}') as { amr?: string[] };
  // RFC 8176 and record 0032: a password gives the method pwd.
  expect(claims.amr ?? []).toEqual(expect.arrayContaining(['pwd']));
  expect(page.url()).not.toContain(password);
});
