import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import { defaultState, deviceItems, mockAccountApi, type AccountMockOptions } from './account-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { hasWebAuthnApi, removeWebAuthnApi } from './webauthn';

/*
 * The known devices on the account page (oathid/sdk-node#65): GET /v1/devices and
 * DELETE /v1/devices/{device_id}. Also the passkeys section in a browser without WebAuthn.
 */

const OVERVIEW = '/account?client_id=cli_sample';
const SESSION_CSRF = 'c2Vzc2lvbi1jc3Jm';
const PASSKEY_NOTICE = 'This browser cannot use passkeys. You can add a passkey on a different device.';
const CONFIRM_TEXT =
  'Revoke the known device of this browser? You stay signed in. Until you sign in again, this browser uses the shared limits for the sign-in codes of your email address.';

/* Wait until the sessions and the devices show. The selectors use no texts, because the gates also run in the pseudo-locales. */
async function devicesReady(page: Page): Promise<void> {
  await expect(page.locator('[data-section="devices"]')).toHaveAttribute('data-state', /^(ready|error)$/);
  await expect(page.locator('[data-section="sessions"] [role="status"]')).toHaveCount(0);
}

function overview(name: string, options: AccountMockOptions = {}, before?: (page: Page) => Promise<void>): GateScreen {
  return {
    name,
    path: OVERVIEW,
    mock: async (page) => {
      await before?.(page);
      await mockAccountApi(page, options);
    },
    ready: devicesReady,
  };
}

const confirmation: GateScreen = {
  name: 'confirmation of the revoke of this browser',
  path: OVERVIEW,
  mock: async (page) => {
    await mockAccountApi(page, { devices: deviceItems(2) });
  },
  ready: async (page) => {
    await devicesReady(page);
    await page.locator('[data-device="dvc_1"] button[data-action="revoke"]').press('Enter');
    await expect(page.locator('.oathid-device-confirm-text')).toBeFocused();
  },
};

const noWebAuthn = overview('passkeys section without WebAuthn and without a passkey', { state: { ...defaultState(), credentials: [] } }, removeWebAuthnApi);

describeScreenGates('known devices', [
  overview('known devices with 0 devices', { devices: [] }),
  overview('known devices with 1 device', { devices: deviceItems(1) }),
  overview('known devices with 3 devices', { devices: deviceItems(3) }),
  confirmation,
  noWebAuthn,
]);

test.describe('known devices: focus indicators', () => {
  for (const screen of [overview('known devices with 3 devices', { devices: deviceItems(3) }), confirmation, noWebAuthn]) {
    test(`${screen.name}: each control has a visible focus indicator`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

/* Mock the API, open the overview, and wait for the devices. */
async function openOverview(page: Page, options: AccountMockOptions = {}) {
  const recorded = await mockAccountApi(page, options);
  await openScreen(page, { name: 'overview', path: OVERVIEW, mock: async () => undefined, ready: devicesReady });
  return recorded;
}

/* Press Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

function devicesSection(page: Page): Locator {
  return page.locator('[data-section="devices"]');
}

/* The keyboard only: Tab, Enter and Escape. No click(). */
test.describe('known devices', () => {
  test('the list shows the browser and the system, the dates and this browser, next to the sessions', async ({ page }) => {
    await openOverview(page);
    const headings = (await page.getByRole('heading', { level: 2 }).allTextContents()).map((h) => h.trim());
    expect(headings.slice(headings.indexOf('Sessions'), headings.indexOf('Sessions') + 3)).toEqual(['Sessions', 'Known devices', 'Your data']);
    const section = devicesSection(page);
    await expect(section.getByRole('heading', { level: 2 })).toHaveText('Known devices');
    await expect(section.getByRole('list', { name: 'Known devices' })).toBeVisible();
    const items = section.getByRole('listitem');
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText('Chrome on Android');
    await expect(items.nth(0)).toContainText('This browser');
    await expect(items.nth(0)).toContainText('Added: Nov 1, 2026');
    await expect(items.nth(0)).toContainText(/Last used: \S/);
    await expect(items.nth(0).getByRole('button')).toHaveText('Revoke');
    await expect(items.nth(1)).toContainText('Firefox on macOS');
    await expect(items.nth(1)).not.toContainText('This browser');
    await expect(items.nth(1).getByRole('button', { name: 'Revoke' })).toHaveAccessibleDescription('Firefox on macOS');
    await expect(items.nth(2)).toContainText('Edge on Windows');
  });

  test('a person revokes a different device with the keyboard only, and the list loads again', async ({ page }) => {
    const recorded = await openOverview(page);
    const section = devicesSection(page);
    const edge = section.getByRole('listitem').filter({ hasText: 'Edge on Windows' });
    await tabTo(page, edge.getByRole('button', { name: 'Revoke' }));
    await page.keyboard.press('Enter');
    await expect(section.getByRole('status')).toHaveText('The device is revoked.');
    await expect(section.getByRole('listitem')).toHaveCount(2);
    await expect(edge).toHaveCount(0);
    await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.revokedDevices).toEqual([{ id: 'dvc_3', csrf: SESSION_CSRF }]);
    expect(recorded.revoked).toEqual([]);
  });

  test('a person revokes this browser with the keyboard only, after the confirmation, and stays signed in', async ({ page }) => {
    const recorded = await openOverview(page);
    const section = devicesSection(page);
    const current = section.getByRole('listitem').filter({ hasText: 'This browser' });
    await tabTo(page, current.getByRole('button', { name: 'Revoke' }));
    await page.keyboard.press('Enter');
    const text = current.getByText(CONFIRM_TEXT);
    await expect(text).toBeFocused();
    await expect(current.getByRole('group', { name: CONFIRM_TEXT })).toBeVisible();
    expect(recorded.revokedDevices).toEqual([]);
    await pressTab(page);
    await expect(current.getByRole('button', { name: 'Revoke this browser' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(section.getByRole('status')).toHaveText('This browser is not a known device. You stay signed in.');
    await expect(section.getByRole('listitem')).toHaveCount(2);
    await expect(section.getByText('This browser', { exact: true })).toHaveCount(0);
    await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.revokedDevices).toEqual([{ id: 'dvc_1', csrf: SESSION_CSRF }]);
    /* The session stays: no sign-out, and the page keeps the account. */
    expect(recorded.signOuts).toEqual([]);
    await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
    await expect(page.locator('[data-section="sessions"]').getByRole('listitem')).toHaveCount(3);
  });

  test('"Cancel" and Escape keep this browser, and the focus goes back to its button', async ({ page }) => {
    const recorded = await openOverview(page);
    const current = devicesSection(page).getByRole('listitem').filter({ hasText: 'This browser' });
    const revoke = current.getByRole('button', { name: 'Revoke', exact: true });
    await tabTo(page, revoke);
    await page.keyboard.press('Enter');
    await expect(current.getByText(CONFIRM_TEXT)).toBeFocused();
    await tabTo(page, current.getByRole('button', { name: 'Cancel' }), 3);
    await page.keyboard.press('Enter');
    await expect(current.getByText(CONFIRM_TEXT)).toHaveCount(0);
    await expect(revoke).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(current.getByText(CONFIRM_TEXT)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(current.getByText(CONFIRM_TEXT)).toHaveCount(0);
    await expect(revoke).toBeFocused();
    expect(recorded.revokedDevices).toEqual([]);
  });

  test('"Show more" loads the next page of devices', async ({ page }) => {
    await openOverview(page, { devices: deviceItems(3), devicePageSize: 2 });
    const section = devicesSection(page);
    await expect(section.getByRole('listitem')).toHaveCount(2);
    await tabTo(page, section.getByRole('button', { name: 'Show more' }));
    await page.keyboard.press('Enter');
    await expect(section.getByRole('listitem')).toHaveCount(3);
    await expect(section.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
  });

  for (const { status, role, text } of [
    { status: 404, role: 'status', text: 'The device was revoked before, or it expired.' },
    { status: 500, role: 'alert', text: 'The device is not revoked. Try again.' },
  ] as const) {
    test(`a revoke that gets ${status} shows "${text}", and the list loads again`, async ({ page }) => {
      await openOverview(page);
      await page.route(/\/v1\/devices\/dvc_2$/, (route) =>
        route.fulfill({ status, contentType: 'application/problem+json', body: JSON.stringify({ status, code: status === 404 ? 'not_found' : 'internal', title: 'Error.' }) }),
      );
      const section = devicesSection(page);
      await tabTo(page, section.getByRole('listitem').filter({ hasText: 'Firefox on macOS' }).getByRole('button', { name: 'Revoke' }));
      await page.keyboard.press('Enter');
      await expect(section.getByRole(role)).toHaveText(text);
      await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
      await expect(section.getByRole('listitem')).toHaveCount(3);
    });
  }

  test('a list that does not load shows an alert and "Try again"', async ({ page }) => {
    await openOverview(page, { devicesStatus: 500 });
    const section = devicesSection(page);
    await expect(section.getByRole('alert')).toHaveText('The list of devices did not load. Try again.');
    await expect(section.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('a 404 of the list shows the error state of the section', async ({ page }) => {
    await openOverview(page, { devicesStatus: 404 });
    const section = devicesSection(page);
    await expect(section).toHaveAttribute('data-state', 'error');
    await expect(section.getByRole('alert')).toHaveText('The list of devices did not load. Try again.');
    await expect(section.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.locator('[data-section="export"]')).toBeVisible();
  });
});

/* oathid/sdk-node#65, comment: in a browser without WebAuthn, the passkeys section must not look empty. */
for (const removeApi of [false, true]) {
  test.describe(removeApi ? 'passkeys section, WebAuthn API removed' : 'passkeys section, browser', () => {
    for (const passkeys of [0, 2]) {
      test(`with ${passkeys} passkeys: the section offers "Add a passkey" only with WebAuthn, else it tells that this browser cannot use passkeys`, async ({
        page,
      }) => {
        if (removeApi) {
          await removeWebAuthnApi(page);
        }
        const state = defaultState();
        state.credentials = state.credentials.slice(0, passkeys);
        await openOverview(page, { state });
        const webAuthn = await hasWebAuthnApi(page);
        if (removeApi) {
          expect(webAuthn, 'removeWebAuthnApi() removes the API').toBe(false);
        }
        const section = page.locator('[data-section="group:passkey"]');
        await expect(section.getByRole('heading', { level: 2 })).toHaveText('Passkeys');
        await expect(section.getByRole('button', { name: 'Remove' })).toHaveCount(passkeys);
        if (webAuthn) {
          await expect(section.getByRole('button', { name: 'Add a passkey' })).toBeVisible();
          await expect(section.getByText(PASSKEY_NOTICE)).toHaveCount(0);
        } else {
          await expect(section.getByText(PASSKEY_NOTICE)).toBeVisible();
          await expect(section.getByRole('button', { name: 'Add a passkey' })).toHaveCount(0);
        }
      });
    }
  });
}
