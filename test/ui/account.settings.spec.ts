import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import {
  accountDeleted,
  defaultState,
  deleteAccountStep,
  mockAccountApi,
  sessionItems,
  settingsTotpEnroll,
  type AccountMockOptions,
} from './account-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/* The account page (oathid/sdk-node#7): the settings flow and the session endpoints. */

const OVERVIEW = '/account?client_id=cli_sample';

async function sessionsReady(page: Page): Promise<void> {
  const section = page.locator('[data-section="sessions"]');
  await expect(section).toBeVisible();
  await expect(section.getByText('The sessions load.')).toHaveCount(0);
}

function overview(name: string, options: AccountMockOptions = {}): GateScreen {
  return {
    name,
    path: OVERVIEW,
    mock: async (page) => {
      await mockAccountApi(page, options);
    },
    ready: sessionsReady,
  };
}

describeScreenGates('account page', [
  overview('account overview with all sections'),
  {
    name: 'TOTP enrollment step of the settings flow',
    path: '/account?flow=flw_set',
    mock: async (page) => {
      await mockAccountApi(page, { flow: settingsTotpEnroll() });
    },
    ready: async (page) => {
      await expect(page.locator('.oathid-image img')).toBeVisible();
    },
  },
  {
    name: 'account deletion confirmation',
    path: '/account?flow=flw_set',
    mock: async (page) => {
      await mockAccountApi(page, { flow: deleteAccountStep() });
    },
    ready: async (page) => {
      await expect(page.locator('input[name="confirm"]')).toBeVisible();
    },
  },
  {
    name: 'deleted account',
    path: '/account?flow=flw_set',
    mock: async (page) => {
      await mockAccountApi(page, { flow: accountDeleted() });
    },
    ready: async (page) => {
      await expect(page.locator('[role="status"]').filter({ hasText: /deleted|ďéĺéţéď/ })).toBeVisible();
    },
  },
  overview('sessions list with 0 sessions', { sessions: [] }),
  overview('sessions list with 1 session', { sessions: sessionItems(1) }),
  overview('sessions list with 3 sessions', { sessions: sessionItems(3) }),
]);

/* Mock the API, open the overview, and wait for the sessions. */
async function openOverview(page: Page, options: AccountMockOptions = {}) {
  const recorded = await mockAccountApi(page, options);
  await openScreen(page, { name: 'overview', path: OVERVIEW, mock: async () => undefined, ready: sessionsReady });
  return recorded;
}

/* Press Tab until the element has the focus. */
async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

function section(page: Page, key: string): Locator {
  return page.locator(`[data-section="${key}"]`);
}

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

test.describe('account page', () => {
  test('starts a settings flow with the client ID, and shows the sections in the order of the groups', async ({ page }) => {
    const recorded = await openOverview(page);
    expect(recorded.starts[0]).toMatchObject({ type: 'settings', mode: 'browser', client_id: 'cli_sample' });
    await expect(page).toHaveTitle('Your account');
    await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeFocused();
    await expect(page).toHaveURL(/flow=flw_set/);
    const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
    expect(headings.map((h) => h.trim())).toEqual([
      'Profile',
      'Email address',
      'Passkeys',
      'Authenticator app',
      'Recovery codes',
      'Apps with access',
      'Sessions',
      'Your data',
      'Delete your account',
    ]);
    await expectKeyboardFocusVisible(page);
  });

  test('without a session, the page goes to the sign-in page with return_to and the client ID', async ({ page }) => {
    await mockAccountApi(page, { unauthenticated: true });
    await page.route(/\/sign-in\?/, (route) => route.continue());
    await page.goto(OVERVIEW);
    await page.waitForURL(/\/sign-in\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe('http://localhost:4173/account?client_id=cli_sample');
  });

  test('a person changes the name and saves it with the keyboard only', async ({ page }) => {
    const recorded = await openOverview(page);
    const name = page.getByLabel('Name');
    await tabTo(page, name);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('Ada Lovelace');
    await page.keyboard.press('Enter');
    const profile = section(page, 'group:profile');
    await expect(profile.getByRole('status')).toHaveText('The profile is saved.');
    await expect(profile.getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.submits[0]).toEqual({ step: 'settings', values: { 'traits.name': 'Ada Lovelace', action: 'save_profile' } });
    await expect(name).toHaveValue('Ada Lovelace');
  });

  test('a person adds a passkey with the keyboard only', async ({ page }) => {
    await addAuthenticator(page);
    const recorded = await openOverview(page);
    const passkeys = section(page, 'group:passkey');
    await tabTo(page, passkeys.getByRole('button', { name: 'Add a passkey' }));
    await page.keyboard.press('Enter');
    await expect(passkeys.getByRole('status')).toHaveText('The credential is added.');
    await expect(passkeys.getByText('New passkey, added on 14 Dec 2026')).toBeVisible();
    await expect(passkeys.getByRole('heading', { level: 2 })).toBeFocused();
    const values = recorded.submits[0]!.values;
    expect(Object.keys(values)).toEqual(['passkey']);
    expect((values.passkey as { type: string }).type).toBe('public-key');
  });

  test('a person removes a passkey with the keyboard only', async ({ page }) => {
    const recorded = await openOverview(page);
    const passkeys = section(page, 'group:passkey');
    await tabTo(page, passkeys.getByRole('button', { name: 'Remove' }).nth(1));
    await page.keyboard.press('Enter');
    await expect(passkeys.getByRole('status')).toHaveText('The credential is removed.');
    await expect(passkeys.getByText(/Pixel 9/)).toHaveCount(0);
    await expect(passkeys.getByText(/MacBook Pro/)).toBeVisible();
    await expect(passkeys.getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.submits[0]).toEqual({ step: 'settings', values: { remove_credential: 'crd_2' } });
  });

  test('a person adds an authenticator app: the enrollment step, then the sections again', async ({ page }) => {
    const recorded = await openOverview(page);
    await tabTo(page, page.getByRole('button', { name: 'Add an authenticator app' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('img', { name: 'QR code for your authenticator app' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
    await tabTo(page, page.getByLabel('Code from the authenticator app'));
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByText('The credential is added.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByText('Authenticator app, added on 14 Dec 2026')).toBeVisible();
    expect(recorded.submits[1]).toEqual({ step: 'totp_enroll', values: { totp_code: '123456', action: 'submit' } });
  });

  test('a person revokes a consent with the keyboard only', async ({ page }) => {
    const recorded = await openOverview(page);
    const consents = section(page, 'group:consent');
    await expect(consents.getByText('Notes has access to: openid, email')).toBeVisible();
    await tabTo(page, consents.getByRole('button', { name: 'Revoke' }));
    await page.keyboard.press('Enter');
    /* The last consent is gone, thus the section is gone: the message shows below the h1, and the h1 gets the focus. */
    await expect(page.getByRole('status').filter({ hasText: 'The consent is revoked.' })).toBeVisible();
    await expect(consents).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(recorded.submits[0]).toEqual({ step: 'settings', values: { revoke_consent: 'cli_notes' } });
  });

  test('the sessions list shows the device, the methods, the times and the current session', async ({ page }) => {
    await openOverview(page);
    const items = section(page, 'sessions').getByRole('listitem');
    await expect(items).toHaveCount(3);
    await expect(items.nth(0)).toContainText('Firefox on macOS');
    await expect(items.nth(0)).toContainText('This device');
    await expect(items.nth(0)).toContainText('Signed in with: Passkey or security key and Device unlock');
    await expect(items.nth(0)).toContainText('Signed in: Dec 1, 2026');
    await expect(items.nth(0)).toContainText('192.0.2.10');
    await expect(items.nth(0).getByRole('button')).toHaveText('Sign out');
    await expect(items.nth(1)).toContainText('Chrome on Android');
    await expect(items.nth(1)).toContainText('One-time code');
    await expect(items.nth(1).getByRole('button')).toHaveText('Revoke');
    await expect(items.nth(1).getByRole('button')).toHaveAccessibleDescription('Chrome on Android');
  });

  test('a person revokes a session with the keyboard only, and the list loads again', async ({ page }) => {
    const recorded = await openOverview(page);
    const sessions = section(page, 'sessions');
    const edge = sessions.getByRole('listitem').filter({ hasText: 'Edge on Windows' });
    await tabTo(page, edge.getByRole('button', { name: 'Revoke' }));
    await page.keyboard.press('Enter');
    await expect(sessions.getByRole('status')).toHaveText('The session is ended.');
    await expect(sessions.getByRole('listitem')).toHaveCount(2);
    await expect(edge).toHaveCount(0);
    await expect(sessions.getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.revoked).toEqual([{ id: 'ses_3', csrf: 'c2Vzc2lvbi1jc3Jm' }]);
  });

  test('the current session signs out, and the page offers the sign-in', async ({ page }) => {
    const recorded = await openOverview(page);
    await tabTo(page, section(page, 'sessions').getByRole('button', { name: 'Sign out' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed out.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    const signIn = page.getByRole('link', { name: 'Sign in' });
    const href = new URL((await signIn.getAttribute('href'))!);
    expect(href.pathname).toBe('/sign-in');
    expect(href.searchParams.get('return_to')).toBe('http://localhost:4173/account?client_id=cli_sample');
    expect(recorded.signOuts).toEqual([{ csrf: 'c2Vzc2lvbi1jc3Jm' }]);
  });

  test('"Show more" loads the next page of sessions', async ({ page }) => {
    await openOverview(page, { sessions: sessionItems(3), pageSize: 2 });
    const sessions = section(page, 'sessions');
    await expect(sessions.getByRole('listitem')).toHaveCount(2);
    await tabTo(page, sessions.getByRole('button', { name: 'Show more' }));
    await page.keyboard.press('Enter');
    await expect(sessions.getByRole('listitem')).toHaveCount(3);
    await expect(sessions.getByRole('button', { name: 'Show more' })).toHaveCount(0);
    await expect(sessions.getByRole('heading', { level: 2 })).toBeFocused();
  });

  test('a person downloads the data with the keyboard only', async ({ page }) => {
    const recorded = await openOverview(page);
    await tabTo(page, page.getByRole('button', { name: 'Download your data' }));
    const download = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    expect((await download).suggestedFilename()).toBe('oathid-export.json');
    await expect(section(page, 'export').getByRole('status')).toHaveText('The download of your data starts.');
    expect(recorded.exports).toBe(1);
  });

  test('the export without a recent sign-in starts a step_up flow, then downloads the data after the return', async ({ page }) => {
    const recorded = await openOverview(page, { exportNeedsStepUp: true });
    await tabTo(page, page.getByRole('button', { name: 'Download your data' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/sign-in\?flow=flw_up/);
    expect(recorded.starts.at(-1)).toEqual({
      type: 'step_up',
      mode: 'browser',
      client_id: 'cli_sample',
      max_age: 300,
      return_to: 'http://localhost:4173/account?client_id=cli_sample&export=1',
    });
    const code = page.getByLabel('Code from the authenticator app');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, code);
    await page.keyboard.type('123456');
    const download = page.waitForEvent('download');
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/account\?/);
    expect((await download).suggestedFilename()).toBe('oathid-export.json');
    await expect(section(page, 'export').getByRole('status')).toHaveText('The download of your data starts.');
    expect(new URL(page.url()).searchParams.has('export')).toBe(false);
    expect(recorded.exports).toBe(2);
  });

  test('a person deletes the account with the keyboard only', async ({ page }) => {
    const recorded = await openOverview(page, { state: defaultState() });
    await tabTo(page, page.getByRole('button', { name: 'Delete the account' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('OathID deletes your account and all its data. You cannot undo this.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    const confirm = page.getByLabel('I want to delete my account');
    await expect(confirm).toBeFocused();
    await page.keyboard.press('Space');
    await expect(confirm).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Your account is deleted.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Account deleted' })).toBeFocused();
    await expect(page.getByRole('button')).toHaveCount(0);
    await expect(page.locator('form')).toHaveCount(0);
    expect(recorded.submits.at(-1)).toEqual({ step: 'delete_account', values: { confirm: true, action: 'delete' } });
  });

  test('the deletion without the box shows the error on the box', async ({ page }) => {
    await mockAccountApi(page, { flow: deleteAccountStep() });
    await page.goto('/account?flow=flw_set');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, page.getByRole('button', { name: 'Delete', exact: true }));
    await page.keyboard.press('Enter');
    const confirm = page.getByLabel('I want to delete my account');
    await expect(confirm).toHaveAttribute('aria-invalid', 'true');
    await expect(confirm).toBeFocused();
    await expect(confirm).toHaveAccessibleDescription('Select the box to confirm.');
  });
});
