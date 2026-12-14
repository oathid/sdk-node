import { expect, test, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import { consent } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/* The consent screen for third-party apps (oathid/sdk-node#9). */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const CALLBACK = `${ACCOUNT_URL}/callback`;

/* A theme with two legal links. */
const theme = {
  id: 'thm_acme',
  name: 'Acme',
  tokens: {},
  legal_links: [
    { url: 'https://acme.example.com/terms', label: { key: 'legal.terms', text: 'Terms of use' } },
    { url: 'https://acme.example.com/privacy', label: { key: 'legal.privacy', text: 'Privacy notice' } },
  ],
};

function mockConsent(flow: unknown, submit?: (body: unknown) => unknown) {
  return async (page: Page) => {
    await page.route('**/v1/theme**', (route) => route.fulfill(json(theme)));
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(flow)));
    await page.route('**/v1/flows/*/submit', (route) => route.fulfill(json(submit ? submit(route.request().postDataJSON()) : flow)));
    await page.route(`${CALLBACK}**`, (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html lang="en"><title>App</title><h1>App</h1></html>' }),
    );
  };
}

const redirectResult = (redirectTo: string) => ({
  id: 'flw_consent',
  type: 'sign_in',
  state: 'completed',
  step: null,
  result: { type: 'redirect', redirect_to: redirectTo },
});

const ready = async (page: Page) => {
  await expect(page.locator('ul.oathid-scopes')).toBeVisible();
  await expect(page.locator('.oathid-legal a')).toHaveCount(2);
};

const standardScreen: GateScreen = {
  name: 'consent step with standard scopes',
  path: '/sign-in?flow=flw_consent',
  mock: mockConsent(consent(['openid', 'profile', 'email', 'phone', 'offline_access'])),
  ready,
};

const tenantScreen: GateScreen = {
  name: 'consent step with a scope of the tenant',
  path: '/sign-in?flow=flw_consent',
  mock: mockConsent(consent(['openid', 'email', 'payments:read'])),
  ready,
};

describeScreenGates('consent screen', [standardScreen, tenantScreen]);

test.describe('consent screen', () => {
  test('shows the client name, the scopes as a list, the two buttons and the legal links', async ({ page }) => {
    await openScreen(page, tenantScreen);
    await expect(page.getByRole('heading', { level: 1, name: 'Give access to an app' })).toBeFocused();
    await expect(page).toHaveTitle('Give access to an app');
    await expect(page.getByText('Acme Notes wants access to your account.')).toBeVisible();
    await expect(page.getByRole('list').filter({ hasText: 'Your account ID' }).getByRole('listitem')).toHaveText([
      'Your account ID',
      'Your email address',
      'Access to payments:read',
    ]);
    const allow = page.getByRole('button', { name: 'Allow' });
    const deny = page.getByRole('button', { name: 'Deny' });
    await expect(allow).toHaveClass(/oathid-button-primary/);
    await expect(deny).toHaveClass(/oathid-button-secondary/);
    /* Deny is a secondary action: it sends only its value and the hidden inputs. */
    await expect(allow).toHaveAttribute('data-secondary', 'false');
    await expect(deny).toHaveAttribute('data-secondary', 'true');
    const legal = page.getByRole('navigation', { name: 'Legal information' });
    await expect(legal.getByRole('link', { name: 'Terms of use' })).toHaveAttribute('href', 'https://acme.example.com/terms');
    await expect(legal.getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', 'https://acme.example.com/privacy');
    await expectKeyboardFocusVisible(page);
  });

  test('a person accepts with the keyboard only, and the browser goes to the redirect URI', async ({ page }) => {
    let body: unknown;
    await openScreen(page, {
      ...standardScreen,
      mock: mockConsent(consent(), (b) => {
        body = b;
        return redirectResult(`${CALLBACK}?code=c0de&state=s1`);
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Allow' })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(`${CALLBACK}?code=c0de&state=s1`);
    expect(body).toEqual({ step: 'consent', values: { action: 'accept' } });
  });

  test('a person denies with the keyboard only, and the app gets access_denied', async ({ page }) => {
    let body: unknown;
    await openScreen(page, {
      ...standardScreen,
      mock: mockConsent(consent(), (b) => {
        body = b;
        return redirectResult(`${CALLBACK}?error=access_denied&state=s1`);
      }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Deny' })).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(`${CALLBACK}?error=access_denied&state=s1`);
    expect(new URL(page.url()).searchParams.get('error')).toBe('access_denied');
    expect(body).toEqual({ step: 'consent', values: { action: 'deny' } });
  });
});
