import { expect, test, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { grantClipboardRead, pressTab } from './browsers';
import { signInWithProviders, totpEnroll } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/* The image and redirect nodes of the Flow API 1.0 (oathid/sdk-node#5). */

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
  },
};

describeScreenGates('image and redirect nodes', [imageScreen, redirectScreen]);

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
  test('each provider shows as a link with the name of the provider', async ({ page }) => {
    await openScreen(page, redirectScreen);
    await expect(page.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute(
      'href',
      `${ACCOUNT_URL}/upstream/google?flow=flw_signin`,
    );
    await expect(page.getByRole('link', { name: 'Continue with GitHub' })).toBeVisible();
    await expectKeyboardFocusVisible(page);
  });

  test('a person goes to a provider with the keyboard only', async ({ page }) => {
    await page.route('**/upstream/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Upstream</title><h1>Upstream</h1></html>' }),
    );
    await openScreen(page, redirectScreen);
    const link = page.getByRole('link', { name: 'Continue with Google' });
    for (let i = 0; i < 12; i++) {
      await pressTab(page);
      if (await link.evaluate((el) => el === document.activeElement)) {
        break;
      }
    }
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/upstream/google?flow=flw_signin');
    await expect(page.getByRole('heading', { name: 'Upstream' })).toBeVisible();
  });
});
