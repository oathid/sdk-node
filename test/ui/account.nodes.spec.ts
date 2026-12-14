import { expect, test, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { grantClipboardRead, pressTab } from './browsers';
import { signInWithProviders, totpEnroll } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/*
 * The image node of the Flow API 1.0 (oathid/sdk-node#5), and the redirect node of the
 * Preview 3 contract (oathid/sdk-node#38).
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

function mockFlow(flow: unknown, submit?: (body: unknown) => unknown) {
  return async (page: Page) => {
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(flow)));
    await page.route('**/v1/flows/*/submit', (route) => route.fulfill(json(submit ? submit(route.request().postDataJSON()) : flow)));
  };
}

const imageScreen: GateScreen = {
  name: 'TOTP enrollment step with an image node',
  path: '/sign-in?flow=flw_totp',
  mock: mockFlow(totpEnroll()),
  ready: async (page) => {
    await expect(page.locator('.oathid-image img')).toBeVisible();
  },
};

const redirectScreen: GateScreen = {
  name: 'identifier step with redirect nodes',
  path: '/sign-in?flow=flw_signin',
  mock: mockFlow(signInWithProviders()),
  ready: async (page) => {
    await expect(page.locator('a.oathid-redirect[data-provider="google"]')).toBeVisible();
    await expect(page.locator('a.oathid-redirect[data-provider="saml"]')).toBeVisible();
  },
};

/* The redirect nodes also occur in the identifier step of the registration flow. */
const registrationRedirectScreen: GateScreen = {
  name: 'registration identifier step with redirect nodes',
  path: '/registration?flow=flw_signin',
  mock: mockFlow({ ...signInWithProviders(), type: 'registration' }),
  ready: redirectScreen.ready,
};

describeScreenGates('image and redirect nodes', [imageScreen, redirectScreen, registrationRedirectScreen]);

/* The start URL of a connection: the browser opens it as a top-level page. */
const START_URL = /\/v1\/flows\/flw_signin\/connections\/con_[a-z]+$/;

test.describe('image node', () => {
  test('the image has the text alternative of its label, and the secret shows as text', async ({ page }) => {
    await openScreen(page, imageScreen);
    await expect(page.getByRole('img', { name: 'QR code with the key for the authenticator app' })).toBeVisible();
    await expect(page.locator('.oathid-image-value')).toContainText('Setup key');
    await expect(page.locator('.oathid-image-value code')).toHaveText('JBSWY3DPEHPK3PXP');
    await expect(page.locator('code')).toHaveAttribute('translate', 'no');
    await expectKeyboardFocusVisible(page);
  });

  test('a person copies the secret and confirms the code with the keyboard only', async ({ page }) => {
    await grantClipboardRead(page);
    let body: unknown;
    await openScreen(page, {
      ...imageScreen,
      mock: mockFlow(totpEnroll(), (b) => {
        body = b;
        return { id: 'flw_totp', type: 'sign_in', state: 'completed', step: null, result: { type: 'session', redirect_to: null } };
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Copy' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The text is copied.' })).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('JBSWY3DPEHPK3PXP');
    await pressTab(page);
    await expect(page.getByLabel('Code from the authenticator app')).toBeFocused();
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(body).toEqual({ step: 'totp_enroll', values: { totp_code: '123456', action: 'submit' } });
  });
});

test.describe('redirect node', () => {
  test('each connection shows as a link with the name of the connection, in the same window', async ({ page }) => {
    await openScreen(page, redirectScreen);
    const google = page.getByRole('link', { name: 'Continue with Google' });
    await expect(google).toHaveAttribute('href', `${ACCOUNT_URL}/v1/flows/flw_signin/connections/con_google`);
    await expect(google).not.toHaveAttribute('target', /./);
    const saml = page.getByRole('link', { name: 'Continue with Acme Corp' });
    await expect(saml).toHaveAttribute('href', `${ACCOUNT_URL}/v1/flows/flw_signin/connections/con_saml`);
    await expectKeyboardFocusVisible(page);
  });

  test('a person goes to a connection with the keyboard only, and the same window opens the start URL', async ({ page }) => {
    const opened: string[] = [];
    await page.route(START_URL, (route) => {
      opened.push(route.request().url());
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Provider</title><h1>Provider</h1></html>' });
    });
    await openScreen(page, redirectScreen);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const link = page.getByRole('link', { name: 'Continue with Acme Corp' });
    for (let i = 0; i < 12; i++) {
      if (await link.evaluate((el) => el === document.activeElement)) {
        break;
      }
      await pressTab(page);
    }
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(START_URL);
    await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();
    expect(opened).toEqual([`${ACCOUNT_URL}/v1/flows/flw_signin/connections/con_saml`]);
    expect(page.context().pages()).toHaveLength(1);
  });

  test('the submit of the identifier step does not send a connection', async ({ page }) => {
    let body: unknown;
    await openScreen(page, {
      ...redirectScreen,
      mock: mockFlow(signInWithProviders(), (b) => {
        body = b;
        return { ...signInWithProviders(), state: 'completed', step: null, result: { type: 'session', redirect_to: null } };
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByLabel('Email address')).toBeFocused();
    await page.keyboard.type('ada@example.com');
    await page.keyboard.press('Enter');
    await expect.poll(() => body).toEqual({ step: 'identifier', values: { identifier: 'ada@example.com', method: 'email_code' } });
  });

  test('a start URL that is not safe gives no link', async ({ page }) => {
    const flow = signInWithProviders();
    const unsafe = (n: { type: string; provider?: unknown }) => n.type === 'redirect' && n.provider === 'saml';
    const nodes = flow.step.nodes.map((n) => (unsafe(n) ? { ...n, url: 'http://evil.example.com/start' } : n));
    await openScreen(page, {
      ...redirectScreen,
      mock: mockFlow({ ...flow, step: { ...flow.step, nodes } }),
      ready: async (p) => {
        await expect(p.getByRole('link', { name: 'Continue with Google' })).toBeVisible();
      },
    });
    await expect(page.locator('a.oathid-redirect')).toHaveCount(1);
    await expect(page.getByText('Acme Corp')).toHaveCount(0);
  });
});
