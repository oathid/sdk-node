import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { addVirtualAuthenticator } from '../support/webauthn';

// Gate: a person recovers the account with an email code, adds a passkey, and signs in
// with the passkey (oathid/sdk-node#6). The recovery flow is a server feature of
// Preview 2. The gate skips if the server of the stack does not have it
// (support/capabilities.ts).

test.beforeAll(() => requireServerFeatures('recovery'));

interface Claims {
  sub: string;
  amr?: string[];
}

async function expectSignedIn(page: Page): Promise<Claims> {
  await expect(page).toHaveURL(`${env.sampleUrl}/`);
  await expect(page.locator('#signed-in')).toBeVisible();
  return JSON.parse((await page.locator('#claims').textContent()) ?? '{}') as Claims;
}

async function signOut(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(`${env.sampleUrl}/**`);
  await expect(page.locator('#signed-out')).toBeVisible();
}

test('a person recovers the account with an email code, adds a passkey and signs in with it', async ({ page, context }) => {
  const email = personEmail('person-recovery');
  const inbox = await Inbox.open(email);

  // 1. Register with an email code. Do not add a passkey.
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await ui.signInWithEmailCode(page, email, inbox);
  await ui.answerPasskeyOffer(page, false);
  const registered = await expectSignedIn(page);
  await signOut(page);
  await context.clearCookies();

  // 2. Recover the account from the link of the sign-in screen, with an email code.
  const authenticator = await addVirtualAuthenticator(page);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await ui.startRecovery(page);
  await expect(page).toHaveURL(/\/recovery\?/);
  expect(new URL(page.url()).searchParams.get('client_id')).toBe(env.clientId);
  await ui.recoverWithEmailCode(page, email, inbox);

  // 3. Add a passkey in the last step. The result goes back to the app.
  await ui.addPasskeyAfterRecovery(page);
  const recovered = await expectSignedIn(page);
  expect(recovered.sub).toBe(registered.sub);
  expect(await authenticator.credentialCount()).toBe(1);

  // 4. Sign out, remove the cookies, and sign in with the new passkey only.
  await signOut(page);
  await context.clearCookies();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await ui.signInWithPasskey(page);
  const again = await expectSignedIn(page);
  expect(again.sub).toBe(registered.sub);
  expect(again.amr ?? []).toEqual(expect.arrayContaining(['hwk']));
});
