import { expect, test, type Page } from '@playwright/test';
import { resolveRoute } from '../../apps/account/src/routes';
import { expectKeyboardFocusVisible } from './axe';
import { LOGOUT_CSRF, logout, logoutCompleted } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/*
 * The logout confirmation screen (oathid/sdk-node#35, record 0023). The end session
 * endpoint without id_token_hint starts a logout flow and sends the browser to
 * /logout?flow={id}. The screen never starts a logout flow itself.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const CALLBACK = 'http://localhost:4173/signed-out';

/* The logout screen links to the account page only if the account app has its route (/account). */
const hasAccountPage = resolveRoute('/account').kind === 'flow';

/** Find the link to the account page of the client. Without an account page in the app, the screen has no link. */
async function expectAccountLink(page: Page): Promise<void> {
  const account = page.locator('a[data-action="account"]');
  if (!hasAccountPage) {
    await expect(account).toHaveCount(0);
    return;
  }
  await expect(account).toHaveText('Go to your account');
  const href = new URL((await account.getAttribute('href')) ?? '', page.url());
  expect(href.pathname).toBe('/account');
  expect(href.searchParams.get('client_id')).toBe('cli_acme');
}

interface LogoutMocks {
  /** The flow of GET /v1/flows/{id}. */
  flow?: unknown;
  /** The response of the submit, from the request body. */
  submit?: (body: unknown) => unknown;
  /** Keeps the X-OathID-CSRF header of each submit. */
  csrf?: Array<string | undefined>;
  /** Counts each start request (POST /v1/flows). The logout screen must send none. */
  starts?: string[];
}

function mockLogout(mocks: LogoutMocks = {}) {
  return async (page: Page) => {
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route('**/v1/flows', (route) => {
      mocks.starts?.push(route.request().method());
      return route.fulfill(json({ type: 'about:blank', title: 'Not permitted', status: 400, code: 'invalid_request' }, 400));
    });
    await page.route(/\/v1\/flows\/[^/?]+$/, (route) => route.fulfill(json(mocks.flow ?? logout())));
    await page.route('**/v1/flows/*/submit', (route) => {
      mocks.csrf?.push(route.request().headers()['x-oathid-csrf']);
      return route.fulfill(json(mocks.submit ? mocks.submit(route.request().postDataJSON()) : (mocks.flow ?? logout())));
    });
    await page.route(`${CALLBACK}**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>App</title><h1>App</h1></html>' }),
    );
  };
}

/* The selectors of the gates do not use texts, because the gates also run in the pseudo-locales. */
const stepReady = async (page: Page) => {
  await expect(page.locator('form[data-step="logout"] button[value="logout"]')).toBeVisible();
  await expect(page.locator('form[data-step="logout"] button[value="cancel"]')).toBeVisible();
};

const completeReady = async (page: Page) => {
  await expect(page.locator('.oathid-message-success[role="status"]')).toBeVisible();
};

const endReady = async (page: Page) => {
  await expect(page.locator('[role="alert"]')).toBeVisible();
  await expect(page.locator('.oathid-actions').locator('button, a[href]').first()).toBeVisible();
};

const stepWithClientScreen: GateScreen = {
  name: 'logout step with the client text',
  path: '/logout?flow=flw_logout',
  mock: mockLogout({ flow: logout(true) }),
  ready: stepReady,
};

const stepWithoutClientScreen: GateScreen = {
  name: 'logout step without a client',
  path: '/logout?flow=flw_logout',
  mock: mockLogout({ flow: logout(false) }),
  ready: stepReady,
};

const signedOutScreen: GateScreen = {
  name: 'signed-out end state',
  path: '/logout?flow=flw_logout',
  mock: mockLogout({ flow: logoutCompleted({ type: 'signed_out', redirect_to: null }) }),
  ready: completeReady,
};

const cancelledScreen: GateScreen = {
  name: 'cancelled sign-out',
  path: '/logout?flow=flw_logout',
  mock: mockLogout({ flow: logoutCompleted({ type: 'redirect', redirect_to: null }) }),
  ready: async (page) => {
    await completeReady(page);
    await expect(page.locator('.oathid-actions').locator('button, a[href]').first()).toBeVisible();
  },
};

const noFlowScreen: GateScreen = {
  name: 'logout screen without a flow ID',
  path: '/logout?client_id=cli_acme',
  mock: mockLogout(),
  ready: endReady,
};

describeScreenGates('logout screen', [stepWithClientScreen, stepWithoutClientScreen, signedOutScreen, cancelledScreen, noFlowScreen]);

test.describe('logout screen', () => {
  test('shows the title, the request, the client text, and Sign out as the primary button', async ({ page }) => {
    await openScreen(page, stepWithClientScreen);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign out' })).toBeFocused();
    await expect(page).toHaveTitle('Sign out');
    await expect(page.getByText('Do you want to sign out?')).toBeVisible();
    await expect(page.getByText('Acme Notes asks to sign you out.')).toBeVisible();
    const signOut = page.getByRole('button', { name: 'Sign out' });
    const cancel = page.getByRole('button', { name: 'Cancel' });
    await expect(signOut).toHaveClass(/oathid-button-primary/);
    await expect(signOut).toHaveAttribute('data-secondary', 'false');
    await expect(cancel).toHaveClass(/oathid-button-secondary/);
    await expect(cancel).toHaveAttribute('data-secondary', 'true');
    /* Sign out is the first submit button of the form, thus the default button of Enter. */
    await expect(page.locator('form button[type="submit"]').first()).toHaveAttribute('value', 'logout');
    await expectKeyboardFocusVisible(page);
  });

  test('shows no client text if the request named no client', async ({ page }) => {
    await openScreen(page, stepWithoutClientScreen);
    await expect(page.getByText('Do you want to sign out?')).toBeVisible();
    await expect(page.locator('p.oathid-text')).toHaveCount(1);
    await expectKeyboardFocusVisible(page);
  });

  test('a person confirms the sign-out with the keyboard only, and the browser goes to the post-logout redirect URI', async ({ page }) => {
    let body: unknown;
    const csrf: Array<string | undefined> = [];
    await openScreen(page, {
      ...stepWithClientScreen,
      mock: mockLogout({
        csrf,
        submit: (b) => {
          body = b;
          return logoutCompleted({ type: 'signed_out', redirect_to: `${CALLBACK}?state=s1` });
        },
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(`${CALLBACK}?state=s1`);
    expect(body).toEqual({ step: 'logout', values: { action: 'logout' } });
    /* The submit sends the CSRF token of the flow. */
    expect(csrf).toEqual([LOGOUT_CSRF]);
  });

  test('a person confirms the sign-out with the keyboard only, and the screen shows "You are signed out." without a redirect URI', async ({ page }) => {
    await openScreen(page, {
      ...stepWithoutClientScreen,
      mock: mockLogout({ flow: logout(false), submit: () => logoutCompleted({ type: 'signed_out', redirect_to: null }, false) }),
    });
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed out.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Sign out' })).toBeFocused();
    await expect(page).toHaveURL(/\/logout\?flow=flw_logout/);
  });

  test('a person cancels the sign-out with the keyboard only, and stays signed in with a next action', async ({ page }) => {
    let body: unknown;
    const csrf: Array<string | undefined> = [];
    await openScreen(page, {
      ...stepWithClientScreen,
      mock: mockLogout({
        csrf,
        submit: (b) => {
          body = b;
          return logoutCompleted({ type: 'redirect', redirect_to: null });
        },
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are still signed in.' })).toBeVisible();
    /* Cancel is a secondary action: it sends only its value. */
    expect(body).toEqual({ step: 'logout', values: { action: 'cancel' } });
    expect(csrf).toEqual([LOGOUT_CSRF]);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign out' })).toBeFocused();
    await expect(page).toHaveURL(/\/logout\?flow=flw_logout/);
    /* The next actions: "Back" to the app (in a tab with history), and the account page of the client. */
    await expect(page.locator('button[data-action="back"]')).toBeVisible();
    await expectAccountLink(page);
    await page.keyboard.press('Tab');
    await expect(page.locator('.oathid-actions').locator('button, a[href]').first()).toBeFocused();
    await expectKeyboardFocusVisible(page);
  });

  test('without a flow ID, the screen starts no flow and gives a next action', async ({ page }) => {
    const starts: string[] = [];
    await openScreen(page, { ...noFlowScreen, mock: mockLogout({ starts }) });
    await expect(page.getByRole('heading', { level: 1, name: 'Sign out' })).toBeFocused();
    await expect(page).toHaveTitle('Sign out');
    await expect(page.getByRole('alert')).toHaveText('The link is not complete. Go back to the app and try again.');
    await expect(page.locator('[data-action="start_again"]')).toHaveCount(0);
    await expectAccountLink(page);
    await page.keyboard.press('Tab');
    await expect(page.locator('.oathid-actions').locator('button, a[href]').first()).toBeFocused();
    await expectKeyboardFocusVisible(page);
    expect(starts).toEqual([]);
  });

  test('without a flow ID and without a client, the screen starts no flow and also gives a next action', async ({ page }) => {
    const starts: string[] = [];
    await openScreen(page, { ...noFlowScreen, path: '/logout', mock: mockLogout({ starts }) });
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.locator('a[data-action="account"]')).toHaveCount(0);
    await expect(page.locator('.oathid-actions').locator('button[data-action="back"], button[data-action="try_again"]').first()).toBeVisible();
    expect(starts).toEqual([]);
  });
});
