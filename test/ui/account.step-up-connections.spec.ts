import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import {
  connectionFailed,
  connectionStartUrl,
  defaultState,
  mockAccountApi,
  settingsStepUp,
  stepUpFlow,
  type AccountMockOptions,
  type AccountState,
  type Connection,
} from './account-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/*
 * The connections in the step `step_up` (oathid/sdk-node#108, server release 0.29.0). The
 * step has one redirect node `connection` in the group `connection` for each OIDC connection
 * of the identity. The account page has the step in the `settings` flow, and the step-up
 * screen has it in the `step_up` flow. The screens show these nodes as provider links, as
 * the sign-in screen does. The mocks give the start URL, the provider and the callback. The callback sends the
 * browser back to the UI path of the flow, as OathID does.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const ACME: Connection = { id: 'con_acme', name: 'Acme SSO', provider: 'oidc' };
const CORP: Connection = { id: 'con_corp', name: 'Corp IdP', provider: 'oidc' };
const GITHUB: Connection = { id: 'con_github', name: 'GitHub', provider: 'github' };
const FAILED_TEXT = 'The sign-in with Acme SSO did not complete. Try again or use a different method.';

const ACCOUNT = '/account?client_id=cli_sample';
const ACCOUNT_RETURN = '/account?flow=flw_set';
const STEP_UP = '/step-up?flow=flw_up';
/* The UI paths after the callback. The account app can add the client to the query, thus the patterns accept more parameters. */
const RETURNED_TO_ACCOUNT = new RegExp(`^${ACCOUNT_URL}/account\\?flow=flw_set(&|$)`);
const RETURNED_TO_STEP_UP = new RegExp(`^${ACCOUNT_URL}/step-up\\?flow=flw_up(&|$)`);

/* The person has two passkeys and the linked account Acme SSO. GitHub is a connection that the person can link. */
function linkedState(): AccountState {
  const state = defaultState();
  return {
    ...state,
    connections: [ACME, GITHUB],
    credentials: [...state.credentials, { id: 'crd_acme', type: 'connection', connection_id: ACME.id, name: ACME.name, created_at: '2026-12-01T12:00:00Z' }],
  };
}

const group = (page: Page) => page.locator('[data-section="group:connection"]');
const providerLink = (page: Page, name = ACME.name) => group(page).getByRole('group').getByRole('link', { name: `Continue with ${name}` });

/* The group of the provider links. With data-primary="true", the links have the style of a primary action. */
const providers = (page: Page) => group(page).locator('.oathid-providers');

/* The step `step_up` shows its links. A pseudo-locale changes the texts, thus the check does not use the name of a link. */
async function linksReady(page: Page): Promise<void> {
  await expect(providers(page).locator(`a[data-connection="${ACME.id}"]`)).toBeVisible();
}

/* The step-up screen with step messages in the flow, for example after a return with an error. */
async function stepUpWithMessages(page: Page, messages: unknown[], options: AccountMockOptions = {}): Promise<void> {
  await mockAccountApi(page, { stepUpConnections: [ACME], ...options });
  await page.route(/\/v1\/flows\/flw_up$/, (route) => route.fulfill(json(stepUpFlow({ connections: [ACME], messages }))));
}

const screens = {
  accountStepUp: {
    name: 'account page: step step_up with the connections',
    path: ACCOUNT_RETURN,
    mock: async (page) => {
      await mockAccountApi(page, { flow: settingsStepUp({ connections: [ACME, CORP] }), stepUpConnections: [ACME, CORP] });
    },
    ready: linksReady,
  },
  accountFailed: {
    name: 'account page: step step_up after a return with error.connection_failed',
    path: ACCOUNT_RETURN,
    mock: async (page) => {
      await mockAccountApi(page, { flow: settingsStepUp({ connections: [ACME], messages: [connectionFailed(ACME.name)] }), stepUpConnections: [ACME] });
    },
    ready: async (page) => {
      await linksReady(page);
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  stepUp: {
    name: 'step-up screen with the connections',
    path: STEP_UP,
    mock: async (page) => {
      await mockAccountApi(page, { stepUpConnections: [ACME, CORP] });
    },
    ready: linksReady,
  },
  stepUpOnly: {
    name: 'step-up screen with the connections as the only method',
    path: STEP_UP,
    mock: async (page) => {
      await mockAccountApi(page, { stepUpConnections: [ACME] });
      await page.route(/\/v1\/flows\/flw_up$/, (route) => route.fulfill(json(stepUpFlow({ connections: [ACME], totp: false }))));
    },
    ready: linksReady,
  },
  stepUpFailed: {
    name: 'step-up screen after a return with error.connection_failed',
    path: STEP_UP,
    mock: (page) => stepUpWithMessages(page, [connectionFailed(ACME.name)]),
    ready: async (page) => {
      await linksReady(page);
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
} satisfies Record<string, GateScreen>;

describeScreenGates('step-up through a connection', Object.values(screens));

test.describe('step-up through a connection: keyboard focus', () => {
  for (const screen of Object.values(screens)) {
    test(`${screen.name}: each control shows the keyboard focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

/* Move the focus with the Tab key until the element has it. The test stops if the element does not get it. */
async function tabTo(page: Page, target: Locator, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/* At the provider of the mock: the person approves with the keyboard. */
async function approveAtProvider(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: 'Provider' })).toBeVisible();
  await tabTo(page, page.getByRole('link', { name: 'Approve' }), 10);
  await page.keyboard.press('Enter');
}

/* Select the provider link with the keyboard, then approve at the provider. */
async function stepUpAtProvider(page: Page, name = ACME.name): Promise<void> {
  await tabTo(page, providerLink(page, name));
  await page.keyboard.press('Enter');
  await approveAtProvider(page);
}

const h1 = (page: Page) => page.getByRole('heading', { level: 1 });

async function openAccount(page: Page, options: AccountMockOptions) {
  const recorded = await mockAccountApi(page, options);
  await page.goto(ACCOUNT);
  await expect(page.locator('[data-section="sessions"]')).toBeVisible();
  await expect(page.locator('[data-section="sessions"]').getByText('The sessions load.')).toHaveCount(0);
  return recorded;
}

test.describe('the step step_up of the account page', () => {
  test('shows the connections as one group of provider links, after the methods of the step', async ({ page }) => {
    await openScreen(page, screens.accountStepUp);
    const links = group(page).getByRole('group').getByRole('link');
    await expect(links).toHaveText(['Continue with Acme SSO', 'Continue with Corp IdP']);
    await expect(links.first()).toHaveAttribute('href', connectionStartUrl('flw_set', ACME.id));
    await expect(links.nth(1)).toHaveAttribute('href', connectionStartUrl('flw_set', CORP.id));
    /* The code of the authenticator app stays the primary action. The links are secondary. */
    await expect(page.locator('button[value="totp"]')).toHaveClass(/oathid-button-primary/);
    await expect(providers(page)).toHaveAttribute('data-primary', 'false');
    /* The step `step_up` is not the step `settings`: no section of the linked accounts. */
    await expect(page.getByRole('heading', { level: 2, name: 'Linked accounts' })).toHaveCount(0);
  });

  test('a removal without a recent sign-in: the step-up through the provider, then the removal, with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState(), removeNeedsStepUp: true, stepUpConnections: [ACME] });
    const passkeys = page.locator('[data-section="group:passkey"]');
    await tabTo(page, passkeys.getByRole('button', { name: 'Remove' }).nth(1));
    await page.keyboard.press('Enter');

    /* The step step_up: the focus is on the heading, and the screen does not open the provider. */
    await expect(providerLink(page)).toBeVisible();
    await expect(h1(page)).toBeFocused();
    expect(recorded.stepUpStarts).toEqual([]);

    await stepUpAtProvider(page);
    await page.waitForURL(RETURNED_TO_ACCOUNT);
    await expect(page.getByRole('status').filter({ hasText: 'The credential is removed.' })).toBeVisible();
    await expect(h1(page)).toBeFocused();
    await expect(passkeys.getByText(/^Pixel 9, added on/)).toHaveCount(0);
    await expect(passkeys.getByText(/^MacBook Pro, added on/)).toBeVisible();
    expect(recorded.stepUpStarts).toEqual([{ flow: 'flw_set', connection: ACME.id }]);
    expect(recorded.submits).toEqual([{ step: 'settings', values: { remove_credential: 'crd_2' } }]);
  });

  test('"Link {name}" without a recent sign-in: the step-up through the provider, then the link, with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState(), linkNeedsStepUp: true, stepUpConnections: [ACME] });
    await tabTo(page, group(page).getByRole('link', { name: 'Link GitHub' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(RETURNED_TO_ACCOUNT);
    await expect(providerLink(page)).toBeVisible();
    await expect(h1(page)).toBeFocused();

    await stepUpAtProvider(page);
    await page.waitForURL(RETURNED_TO_ACCOUNT);
    /* After the step-up, the flow is at the step `settings` again, and the person selects the link again. */
    const link = group(page).getByRole('link', { name: 'Link GitHub' });
    await expect(link).toBeVisible();
    await expect(h1(page)).toBeFocused();
    await tabTo(page, link);
    await page.keyboard.press('Enter');
    await page.waitForURL(RETURNED_TO_ACCOUNT);
    await expect(group(page).getByRole('status')).toHaveText('GitHub is linked.');
    await expect(group(page).getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.links).toEqual([GITHUB.id, GITHUB.id]);
    expect(recorded.stepUpStarts).toEqual([{ flow: 'flw_set', connection: ACME.id }]);
    expect(recorded.submits).toEqual([]);
  });

  test('a return with an error shows the alert with the focus on the heading, and the person tries again with the keyboard only', async ({ page }) => {
    const options: AccountMockOptions = { state: linkedState(), removeNeedsStepUp: true, stepUpConnections: [ACME], stepUpConnectionResult: 'failed' };
    const recorded = await openAccount(page, options);
    await tabTo(page, page.locator('[data-section="group:passkey"]').getByRole('button', { name: 'Remove' }).first());
    await page.keyboard.press('Enter');
    await stepUpAtProvider(page);
    await page.waitForURL(RETURNED_TO_ACCOUNT);

    await expect(page.getByRole('alert')).toHaveText(FAILED_TEXT);
    await expect(h1(page)).toBeFocused();
    await expect(providerLink(page)).toBeVisible();
    /* The change waits for the step-up: the passkey stays. */
    expect(recorded.stepUpStarts).toHaveLength(1);

    /* The person tries again. This time the provider confirms the person. */
    options.stepUpConnectionResult = 'ok';
    await stepUpAtProvider(page);
    await page.waitForURL(RETURNED_TO_ACCOUNT);
    await expect(page.getByRole('status').filter({ hasText: 'The credential is removed.' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(recorded.stepUpStarts).toHaveLength(2);
  });

  test('a read of the flow at the step step_up does not open the provider', async ({ page }) => {
    const recorded = await mockAccountApi(page, { flow: settingsStepUp({ connections: [ACME], totp: false }), stepUpConnections: [ACME] });
    await page.goto(ACCOUNT_RETURN);
    await expect(providerLink(page)).toBeVisible();
    await expect(h1(page)).toBeFocused();
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe('/account');
    expect(recorded.stepUpStarts).toEqual([]);
  });
});

test.describe('the step step_up of the step-up screen', () => {
  test('shows the connections as provider links: secondary next to a code, primary as the only method', async ({ page }) => {
    await openScreen(page, screens.stepUp);
    const links = group(page).getByRole('group').getByRole('link');
    await expect(links).toHaveText(['Continue with Acme SSO', 'Continue with Corp IdP']);
    await expect(links.first()).toHaveAttribute('href', connectionStartUrl('flw_up', ACME.id));
    await expect(providers(page)).toHaveAttribute('data-primary', 'false');
    await expect(h1(page)).toHaveText('Confirm that it is you');

    await openScreen(page, screens.stepUpOnly);
    await expect(providers(page)).toHaveAttribute('data-primary', 'true');
    await expect(page.getByRole('button', { name: 'Back to the app' })).toHaveClass(/oathid-button-secondary/);
  });

  test('the export without a recent sign-in: the step-up through the provider, then the download, with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { exportNeedsStepUp: true, stepUpConnections: [ACME] });
    await tabTo(page, page.getByRole('button', { name: 'Download your data' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/step-up\?flow=flw_up/);
    await expect(providerLink(page)).toBeVisible();
    await expect(h1(page)).toBeFocused();
    expect(recorded.stepUpStarts).toEqual([]);

    await tabTo(page, providerLink(page));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Provider' })).toBeVisible();
    expect(recorded.stepUpStarts).toEqual([{ flow: 'flw_up', connection: ACME.id }]);
    /* After the provider, OathID sends the browser to /step-up?flow=. The flow is completed, and its result opens the account page. */
    const download = page.waitForEvent('download');
    await approveAtProvider(page);
    await page.waitForURL(/\/account\?/);
    expect((await download).suggestedFilename()).toBe('oathid-export.json');
    await expect(page.locator('[data-section="export"]').getByRole('status')).toHaveText('The download of your data starts.');
    expect(recorded.exports).toBe(2);
    expect(recorded.submits).toEqual([]);
  });

  test('a return with an error shows the alert with the focus on the heading, and the person tries again with the keyboard only', async ({ page }) => {
    const options: AccountMockOptions = { exportNeedsStepUp: true, stepUpConnections: [ACME], stepUpConnectionResult: 'failed' };
    const recorded = await openAccount(page, options);
    await tabTo(page, page.getByRole('button', { name: 'Download your data' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/step-up\?flow=flw_up/);
    await stepUpAtProvider(page);
    await page.waitForURL(RETURNED_TO_STEP_UP);

    await expect(page.getByRole('alert')).toHaveText(FAILED_TEXT);
    await expect(h1(page)).toBeFocused();
    await expect(providerLink(page)).toBeVisible();
    await page.waitForTimeout(300);
    expect(new URL(page.url()).pathname).toBe('/step-up');

    options.stepUpConnectionResult = 'ok';
    const download = page.waitForEvent('download');
    await stepUpAtProvider(page);
    await page.waitForURL(/\/account\?/);
    expect((await download).suggestedFilename()).toBe('oathid-export.json');
    expect(recorded.stepUpStarts).toHaveLength(2);
  });

  test('a read of the flow at the step step_up does not open the provider, also with one connection only', async ({ page }) => {
    const recorded = await mockAccountApi(page, { stepUpConnections: [ACME] });
    await page.route(/\/v1\/flows\/flw_up$/, (route) => route.fulfill(json(stepUpFlow({ connections: [ACME], totp: false }))));
    await page.goto(STEP_UP);
    await expect(providerLink(page)).toBeVisible();
    await expect(h1(page)).toBeFocused();
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe('/step-up');
    expect(recorded.stepUpStarts).toEqual([]);
  });
});

/* Each text comes from the translation table: a theme text for each key replaces the text of the server. */
test.describe('step-up through a connection: the texts come from the translation table', () => {
  test('the link and the message after a return with an error', async ({ page }) => {
    const texts = { 'button.connection': 'Theme link {name}', 'error.connection_failed': 'Theme error {name}' };
    await stepUpWithMessages(page, [connectionFailed(ACME.name)]);
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'thm_texts', tokens: {}, texts })));
    await page.goto(STEP_UP);
    await expect(group(page).getByRole('link', { name: 'Theme link Acme SSO' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('Theme error Acme SSO');
  });
});
