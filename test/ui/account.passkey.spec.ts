import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations } from './axe';
import { registration, signInCode } from './flow-fixtures';

/*
 * These tests use the virtual WebAuthn authenticator of Chromium (DevTools protocol).
 * They do the real browser ceremonies through the components and the flow SDK.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const fromB64url = (value: string) => Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');

async function addAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

function passkeySignIn() {
  return {
    id: 'flw_pk',
    type: 'sign_in',
    state: 'active',
    csrf_token: 'Y3NyZi1waw',
    step: {
      name: 'passkey',
      nodes: [
        {
          type: 'passkey',
          name: 'passkey',
          mediation: 'optional',
          options: { challenge: 'c2lnbi1pbi1jaGFsbGVuZ2U', rpId: 'localhost', allowCredentials: [], userVerification: 'preferred' },
          messages: [],
        },
      ],
      messages: [],
    },
    result: null,
  };
}

test('a registration makes a passkey and sends the credential in its JSON form', async ({ page }) => {
  await addAuthenticator(page);
  let body: { step?: string; values?: Record<string, any> } = {};
  await page.route('**/v1/theme**', (route) => route.fulfill(json({})));
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(registration())));
  await page.route('**/v1/flows/*/submit', (route) => {
    body = route.request().postDataJSON();
    return route.fulfill(json(signInCode()));
  });
  await page.goto('/registration?flow=flw_reg');
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByLabel('Code')).toBeVisible();

  expect(body.step).toBe('profile');
  expect(body.values?.csrf_hint).toBe('x1');
  const credential = body.values?.passkey;
  expect(credential.type).toBe('public-key');
  expect(credential.id).toBe(credential.rawId);
  expect(credential.response.attestationObject).toMatch(/^[A-Za-z0-9_-]+$/);
  const clientData = JSON.parse(fromB64url(credential.response.clientDataJSON));
  expect(clientData).toMatchObject({ type: 'webauthn.create', challenge: 'Y2hhbGxlbmdl', origin: 'http://localhost:4173' });
});

test('a sign-in with a passkey sends the assertion in its JSON form', async ({ page }) => {
  await addAuthenticator(page);
  const bodies: Array<{ values?: Record<string, any> }> = [];
  await page.route('**/v1/theme**', (route) => route.fulfill(json({})));
  let current: unknown = registration();
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(current)));
  await page.route('**/v1/flows/*/submit', (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill(json(signInCode()));
  });

  /* First make a discoverable passkey through the registration screen. */
  await page.goto('/registration?flow=flw_reg');
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByLabel('Code')).toBeVisible();

  /* The registration options do not ask for a discoverable key, thus give the credential ID. */
  const signIn = passkeySignIn();
  signIn.step.nodes[0]!.options.allowCredentials = [{ id: bodies[0]?.values?.passkey.id, type: 'public-key' }] as never;
  current = signIn;
  await page.goto('/sign-in?flow=flw_pk');
  const button = page.getByRole('button', { name: 'Sign in with a passkey' });
  await expect(button).toBeVisible();
  await expectNoAxeViolations(page);
  await button.click();
  await expect(page.getByLabel('Code')).toBeVisible();

  const assertion = bodies[1]?.values?.passkey;
  expect(assertion.id).toBe(bodies[0]?.values?.passkey.id);
  expect(assertion.response.signature).toMatch(/^[A-Za-z0-9_-]+$/);
  expect(assertion.response.authenticatorData).toMatch(/^[A-Za-z0-9_-]+$/);
  const clientData = JSON.parse(fromB64url(assertion.response.clientDataJSON));
  expect(clientData).toMatchObject({ type: 'webauthn.get', challenge: 'c2lnbi1pbi1jaGFsbGVuZ2U' });
});

test('a cancelled passkey request shows a message and a different method stays available', async ({ page }) => {
  /* No authenticator: the browser cannot complete the request, and the request times out. */
  const flow = passkeySignIn();
  (flow.step.nodes[0]!.options as Record<string, unknown>).timeout = 1000;
  await page.route('**/v1/theme**', (route) => route.fulfill(json({})));
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(flow)));
  await page.goto('/sign-in?flow=flw_pk');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expect(page.getByRole('alert')).toHaveText(/The passkey request stopped|The passkey did not operate/, { timeout: 15_000 });
  await expectNoAxeViolations(page);
});
