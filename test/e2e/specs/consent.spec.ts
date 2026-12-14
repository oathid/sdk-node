import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { createClient } from '../support/admin-api';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { client, discover } from '../support/oidc';

// Gate: a third-party client (no first-party flag) gets a code only after the person
// gives consent. A denied consent gives the OAuth error access_denied at the redirect
// URI. Only the Preview 2 server has the consent step. The server image of CI does not
// have it at this time, thus the tests run only with OATHID_E2E_PREVIEW2.

test.skip(!process.env.OATHID_E2E_PREVIEW2, 'needs the Preview 2 server');

const SCOPE = 'openid profile email';

/** Makes a third-party client, and sends the page to the authorize endpoint. */
async function startAuthorization(page: Page, tag: string) {
  const created = await createClient({
    name: `Consent ${tag} ${env.runId}`,
    redirectUri: env.redirectUri,
    scopes: ['openid', 'profile', 'email'],
  });
  expect(created.first_party).toBe(false);
  const config = await discover(created.id, env.redirectUri);
  const verifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: env.redirectUri,
    scope: SCOPE,
    code_challenge: await client.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state,
  });
  // The redirect to the redirect URI ends the authorization. The sample app then shows
  // an error, because it did not start this authorization. That has no effect.
  const callback = page.waitForRequest((req) => req.url().startsWith(env.redirectUri), { timeout: 60_000 });
  await page.goto(url.href);
  return { config, verifier, state, callback };
}

// Each browser uses its own person D. Person A of the other gates gets more than 12
// flow submits with these two tests (rule identifier_velocity, block). With person D,
// the count of different identifiers from the IP address of the runner can get to 5
// (rule ip_identifiers, delay of 1.5 s for each submit), but it stays below 10 (block)
// before the attack simulator runs.
async function signIn(page: Page, browserName: string): Promise<void> {
  const email = personEmail('person-d', browserName);
  const inbox = await Inbox.open(email);
  await ui.signInWithEmailCode(page, email, inbox);
}

test('a person accepts the consent, and the third-party client gets a code', async ({ page, browserName }) => {
  const { config, verifier, state, callback } = await startAuthorization(page, 'accept');
  await signIn(page, browserName);
  await ui.answerConsent(page, true);

  const callbackUrl = new URL((await callback).url());
  expect(callbackUrl.searchParams.get('error'), 'authorization error').toBeNull();
  expect(callbackUrl.searchParams.get('code')).toBeTruthy();
  const tokens = await client.authorizationCodeGrant(config, callbackUrl, {
    pkceCodeVerifier: verifier,
    expectedState: state,
    idTokenExpected: true,
  });
  expect(tokens.access_token).toBeTruthy();
  // RFC 6749, section 5.1: without `scope`, the granted scope is the requested scope.
  expect((tokens.scope ?? SCOPE).split(' ').sort()).toEqual(SCOPE.split(' ').sort());
});

test('a person denies the consent, and the third-party client gets access_denied', async ({ page, browserName }) => {
  const { state, callback } = await startAuthorization(page, 'deny');
  await signIn(page, browserName);
  await ui.answerConsent(page, false);

  const callbackUrl = new URL((await callback).url());
  expect(callbackUrl.searchParams.get('error')).toBe('access_denied');
  expect(callbackUrl.searchParams.get('state')).toBe(state);
  expect(callbackUrl.searchParams.get('code')).toBeNull();
});
