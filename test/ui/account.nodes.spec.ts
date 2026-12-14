import { expect, test, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { totpEnroll } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/* The image node of the Flow API 1.0 (oathid/sdk-node#5). */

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

describeScreenGates('image node', [imageScreen]);

test.describe('image node', () => {
  test('the image has the text alternative of its label, and the secret shows as text', async ({ page }) => {
    await openScreen(page, imageScreen);
    await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
    await expect(page.locator('.oathid-image-value')).toContainText('Setup key');
    await expect(page.locator('.oathid-image-value code')).toHaveText('JBSWY3DPEHPK3PXP');
    await expect(page.locator('code')).toHaveAttribute('translate', 'no');
    await expectKeyboardFocusVisible(page);
  });

  test('a person copies the secret and confirms the code with the keyboard only', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    let body: unknown;
    await openScreen(page, {
      ...imageScreen,
      mock: mockFlow(totpEnroll(), (b) => {
        body = b;
        return { id: 'flw_totp', type: 'sign_in', state: 'completed', step: null, result: { type: 'session', redirect_to: null } };
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Copy' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The text is copied.' })).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('JBSWY3DPEHPK3PXP');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Code from the app')).toBeFocused();
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(body).toEqual({ step: 'totp_enroll', values: { code: '123456', action: 'submit' } });
  });
});
