import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { discover } from '../support/oidc';

// Gate: the confirmation of a sign-out (oathid/sdk-node#35, record 0023). An end session
// request without id_token_hint shows the logout screen of the account app. The
// confirmation with the keyboard ends the session. "Cancel" keeps the session. The
// logout flow is a server feature of Preview 2. The gate skips if the server of the
// stack does not have it (support/capabilities.ts).

test.beforeAll(() => requireServerFeatures('logout'));

// The dev seed registers this post-logout redirect URI for the sample client.
const postLogoutRedirectUri = `${env.sampleUrl}/`;

// The test uses a person of the other gates. A new identifier can start the rule
// ip_identifiers of the risk policy before the attack simulator runs.
async function signIn(page: Page): Promise<void> {
  const email = personEmail('person-a');
  const inbox = await Inbox.open(email);
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await ui.signInWithEmailCode(page, email, inbox);
  await ui.answerPasskeyOffer(page, false);
  await expect(page).toHaveURL(`${env.sampleUrl}/`);
  await expect(page.locator('#signed-in')).toBeVisible();
}

/** Gives the status of GET /v1/session with the cookies of the browser: 200 with a session, else 401. */
async function sessionStatus(page: Page): Promise<number> {
  const res = await page.request.get(`${env.issuer}/v1/session`, { headers: { Accept: 'application/json' } });
  return res.status();
}

/**
 * Sends the browser to the end session endpoint without id_token_hint, with the client
 * and a registered post-logout redirect URI.
 */
async function endSessionWithoutHint(page: Page, state: string): Promise<void> {
  const config = await discover();
  const endpoint = config.serverMetadata().end_session_endpoint;
  expect(endpoint, 'end_session_endpoint of the discovery document').toBeTruthy();
  const url = new URL(endpoint!);
  url.searchParams.set('client_id', env.clientId);
  url.searchParams.set('post_logout_redirect_uri', postLogoutRedirectUri);
  url.searchParams.set('state', state);
  await page.goto(url.href);
}

test('an end session request without id_token_hint shows the logout screen, and the confirmation with the keyboard ends the session', async ({
  page,
}) => {
  await signIn(page);
  expect(await sessionStatus(page), 'a session before the sign-out').toBe(200);

  const state = `logout-${env.runId}`;
  await endSessionWithoutHint(page, state);
  await ui.answerLogoutWithKeyboard(page, true);

  // The result signed_out sends the browser to the post-logout redirect URI with the state.
  await page.waitForURL((url) => url.href.startsWith(postLogoutRedirectUri) && url.searchParams.has('state'));
  expect(new URL(page.url()).searchParams.get('state')).toBe(state);
  expect(await sessionStatus(page), 'no session after the sign-out').toBe(401);
});

test('a person cancels the sign-out with the keyboard, and the session stays', async ({ page }) => {
  await signIn(page);
  expect(await sessionStatus(page), 'a session before the request').toBe(200);

  await endSessionWithoutHint(page, `cancel-${env.runId}`);
  await ui.answerLogoutWithKeyboard(page, false);

  // The result redirect has no URL: the screen shows the status and stays on the account app.
  await expect(page.getByRole('status').filter({ hasText: ui.labels.stillSignedIn })).toBeVisible();
  await expect(page).toHaveURL(/\/logout\?flow=/);
  expect(await sessionStatus(page), 'the session after "Cancel"').toBe(200);
});
