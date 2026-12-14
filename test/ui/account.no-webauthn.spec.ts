import { expect, test, type Page, type Route } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { browserEngine, pressTab } from './browsers';
import { completed, passkeyEnroll, problem, recoveryCompleted, recoveryPasskey, signInCode } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';
import { hasWebAuthnApi, removeWebAuthnApi } from './webauthn';

/*
 * A browser without WebAuthn (oathid/sdk-node#54): no text of the screen points to a
 * passkey that the person cannot use. The WebKit of Playwright on Linux has no WebAuthn API.
 * Each test runs in each engine, and hasWebAuthnApi() selects the expectation, not the
 * name of the engine. Each test also runs with the API removed (removeWebAuthnApi()).
 * Thus the tests also examine the state without WebAuthn in Chromium, in Firefox and on macOS.
 */

const NOTICE = 'This browser cannot use passkeys. You can add a passkey on a different device.';
const RECOVERY_NOTICE = `Your account is recovered. ${NOTICE}`;
const LOCKED_NO_PASSKEY = 'Too many incorrect codes for this email address. Try again after some time, or recover your account.';
/* The problem title of the server for email_code_locked. It tells the person to use a passkey. */
const LOCKED_TITLE = 'Too many incorrect codes for this email address. Sign in with a passkey, or try again after some time.';
const RECOVERY_LINK = 'Cannot sign in? Recover your account';

const json = (body: unknown, status = 200) => ({
  status,
  contentType: status >= 400 ? 'application/problem+json' : 'application/json',
  body: JSON.stringify(body),
});

type Handler = (route: Route) => Promise<void> | void;
const fixed = (body: unknown, status = 200): Handler => (route) => route.fulfill(json(body, status));
const locked = () => ({ ...problem('email_code_locked', 429), title: LOCKED_TITLE });

async function mockApi(page: Page, mocks: { get: Handler; submit?: Handler }): Promise<void> {
  await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
  await page.route('**/v1/flows/*/submit', mocks.submit ?? ((route) => route.fulfill(json(completed()))));
  await page.route(/\/v1\/flows\/[^/?]+$/, mocks.get);
  await page.route('**/recovered**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>App</title><h1>The app</h1></html>' }),
  );
}

/* The lines of text of the card that tell about a passkey, also the names of its buttons and links. */
async function passkeyTexts(page: Page): Promise<string[]> {
  const text = await page.locator('.oathid-card').innerText();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /passkey/i.test(line));
}

/* The selectors of the gates do not use texts, because the gates also run in the pseudo-locales. */
async function submitCode(page: Page): Promise<void> {
  await page.locator('input[name="code"]').fill('000000');
  await page.locator('input[name="code"]').press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
}

const MODES = [
  { name: 'browser', removeApi: false },
  { name: 'WebAuthn API removed', removeApi: true },
] as const;

/* Open the screen, and return true if the page has the WebAuthn API. */
async function open(page: Page, mode: (typeof MODES)[number], path: string): Promise<boolean> {
  if (mode.removeApi) {
    await removeWebAuthnApi(page);
  }
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  const webAuthn = await hasWebAuthnApi(page);
  if (mode.removeApi) {
    expect(webAuthn, 'removeWebAuthnApi() removes the API').toBe(false);
  }
  return webAuthn;
}

for (const mode of MODES) {
  test.describe(`${mode.name}`, () => {
    test('the passkey_enroll step after a sign-in offers a passkey only with WebAuthn', async ({ page }) => {
      const bodies: unknown[] = [];
      await mockApi(page, {
        get: fixed(passkeyEnroll()),
        submit: (route) => {
          bodies.push(route.request().postDataJSON());
          return route.fulfill(json(completed()));
        },
      });
      const webAuthn = await open(page, mode, '/sign-in?flow=flw_signin');
      const card = page.locator('.oathid-card');
      if (webAuthn) {
        await expect(card.getByText('Sign in faster next time with a passkey.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Add a passkey' })).toHaveClass(/oathid-button-primary/);
        await expect(page.getByRole('button', { name: 'Not now' })).toHaveClass(/oathid-button-secondary/);
        await expect(card.getByText(NOTICE)).toHaveCount(0);
        await page.getByRole('button', { name: 'Not now' }).click();
      } else {
        await expect(card.getByText(NOTICE)).toBeVisible();
        /* The only text about a passkey tells that this browser cannot use passkeys. */
        expect(await passkeyTexts(page)).toEqual([NOTICE]);
        await expect(card.getByRole('button')).toHaveCount(1);
        const next = page.getByRole('button', { name: 'Continue' });
        await expect(next).toHaveClass(/oathid-button-primary/);
        await next.click();
      }
      await expect(page.getByText('You are signed in.')).toBeVisible();
      expect(bodies).toEqual([{ step: 'passkey_enroll', values: { action: 'skip' } }]);
    });

    test('the passkey_enroll step after a recovery offers a passkey only with WebAuthn', async ({ page }) => {
      const bodies: unknown[] = [];
      await mockApi(page, {
        get: fixed(recoveryPasskey()),
        submit: (route) => {
          bodies.push(route.request().postDataJSON());
          return route.fulfill(json(recoveryCompleted()));
        },
      });
      const webAuthn = await open(page, mode, '/recovery?flow=flw_rec');
      const card = page.locator('.oathid-card');
      if (webAuthn) {
        await expect(card.getByText('Your account is recovered. Add a passkey to sign in next time.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Add a passkey' })).toHaveClass(/oathid-button-primary/);
        await page.getByRole('button', { name: 'Not now' }).click();
      } else {
        await expect(card.getByText(RECOVERY_NOTICE)).toBeVisible();
        expect(await passkeyTexts(page)).toEqual([RECOVERY_NOTICE]);
        await expect(card.getByRole('button')).toHaveCount(1);
        await page.getByRole('button', { name: 'Continue' }).click();
      }
      await page.waitForURL(`${ACCOUNT_URL}/recovered`);
      expect(bodies).toEqual([{ step: 'passkey_enroll', values: { action: 'skip' } }]);
    });

    test('the email_code_locked banner offers a passkey only with WebAuthn, and keeps the recovery', async ({ page }) => {
      await mockApi(page, { get: fixed(signInCode()), submit: fixed(locked(), 429) });
      const webAuthn = await open(page, mode, '/sign-in?flow=flw_signin');
      await submitCode(page);
      if (webAuthn) {
        await expect(page.getByRole('alert')).toHaveText(LOCKED_TITLE);
        await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
      } else {
        await expect(page.getByRole('alert')).toHaveText(LOCKED_NO_PASSKEY);
        expect(await passkeyTexts(page)).toEqual([]);
      }
      /* The recovery is a next action in the two cases (oathid/sdk-node#41). */
      await expect(page.getByRole('link', { name: RECOVERY_LINK })).toHaveCount(1);
      await expect(page.getByRole('link', { name: RECOVERY_LINK })).toBeVisible();
    });
  });
}

/*
 * The acceptance criterion of oathid/sdk-node#54 names the WebKit of Playwright on Linux as a
 * browser without the WebAuthn API. If a new Playwright version adds the API, this test
 * fails. Then the tests in the mode "browser" do not examine the state without WebAuthn in
 * that engine, and only the mode "WebAuthn API removed" examines it.
 */
test('the WebKit of Playwright on Linux has no WebAuthn API', async ({ page }) => {
  test.skip(browserEngine(page) !== 'webkit' || process.platform !== 'linux', 'Only the WebKit of Playwright on Linux has no WebAuthn API.');
  await mockApi(page, { get: fixed(passkeyEnroll()) });
  await page.goto('/sign-in?flow=flw_signin');
  expect(await hasWebAuthnApi(page)).toBe(false);
});

/* The changed screens, without the WebAuthn API in each engine. */
const enrollScreen: GateScreen = {
  name: 'passkey_enroll step without WebAuthn',
  path: '/sign-in?flow=flw_signin',
  mock: async (page) => {
    await removeWebAuthnApi(page);
    await mockApi(page, { get: fixed(passkeyEnroll()) });
  },
  ready: async (page) => {
    await expect(page.locator('button[value="skip"]')).toBeVisible();
  },
};

const recoveryEnrollScreen: GateScreen = {
  name: 'recovery passkey_enroll step without WebAuthn',
  path: '/recovery?flow=flw_rec',
  mock: async (page) => {
    await removeWebAuthnApi(page);
    await mockApi(page, { get: fixed(recoveryPasskey()) });
  },
  ready: async (page) => {
    await expect(page.locator('button[value="skip"]')).toBeVisible();
  },
};

const lockedScreen: GateScreen = {
  name: 'email code lock without WebAuthn',
  path: '/sign-in?flow=flw_signin',
  mock: async (page) => {
    await removeWebAuthnApi(page);
    await mockApi(page, { get: fixed(signInCode()), submit: fixed(locked(), 429) });
  },
  ready: async (page) => {
    await submitCode(page);
    await expect(page.locator('a[data-action="recovery"]')).toBeVisible();
  },
};

const SCREENS = [enrollScreen, recoveryEnrollScreen, lockedScreen];

describeScreenGates('screens without WebAuthn', SCREENS);

test.describe('screens without WebAuthn: focus indicators', () => {
  for (const screen of SCREENS) {
    test(`${screen.name}: each control has a visible focus indicator`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

/* The keyboard only: Tab and Enter. No click(). */
test.describe('keyboard only, without WebAuthn', () => {
  for (const flow of [
    { name: 'sign-in', path: '/sign-in?flow=flw_signin', step: passkeyEnroll(), result: completed() },
    { name: 'recovery', path: '/recovery?flow=flw_rec', step: recoveryPasskey(), result: recoveryCompleted() },
  ]) {
    test(`${flow.name}: Continue is the first control, and Enter sends skip`, async ({ page }) => {
      const bodies: unknown[] = [];
      await removeWebAuthnApi(page);
      await mockApi(page, {
        get: fixed(flow.step),
        submit: (route) => {
          bodies.push(route.request().postDataJSON());
          return route.fulfill(json(flow.result));
        },
      });
      await page.goto(flow.path);
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await pressTab(page);
      await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect.poll(() => bodies.length).toBe(1);
      expect(bodies).toEqual([{ step: 'passkey_enroll', values: { action: 'skip' } }]);
    });
  }
});
