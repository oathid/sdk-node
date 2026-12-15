import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import {
  defaultState,
  linkStartUrl,
  mockAccountApi,
  settingsFlow,
  type AccountMockOptions,
  type AccountState,
  type Connection,
  type Credential,
} from './account-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/*
 * The linked accounts of the account page (oathid/sdk-node#13, Preview 3 contract part B):
 * the group `connection` of the step `settings`. "Link {name}" opens the start URL of the
 * connection in the same window. The mock of the start URL sends the browser back to the
 * account page with the flow. The server does the same after the callback of the provider.
 */

/* The texts of the dates do not depend on the time zone of the test computer. */
test.use({ timezoneId: 'UTC' });

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const ACCOUNT = '/account?client_id=cli_sample';
const RETURN = '/account?flow=flw_set';

const CONNECTIONS: Connection[] = [
  { id: 'con_google', name: 'Google', provider: 'google' },
  { id: 'con_github', name: 'GitHub', provider: 'github' },
  { id: 'con_acme', name: 'Acme SSO', provider: 'oidc' },
];

const GOOGLE: Credential = { id: 'crd_google', type: 'connection', connection_id: 'con_google', name: 'Google', created_at: '2026-12-01T12:00:00Z' };

/* The person has two passkeys. With `linked`, Google is a linked account. */
function linkedState(linked = true): AccountState {
  const state = defaultState();
  return { ...state, connections: CONNECTIONS, credentials: [...state.credentials, ...(linked ? [GOOGLE] : [])] };
}

const message = (key: string, text: string, type: string) => ({ key, text, type, context: { name: 'GitHub' } });
const LINKED = message('success.connection_linked', 'GitHub is linked.', 'success');
const LINKED_OTHER = message('error.connection_linked_other', 'This GitHub account belongs to a different account.', 'error');

function section(page: Page): Locator {
  return page.locator('[data-section="group:connection"]');
}

/* The section of the linked accounts shows, and the sessions loaded. */
async function linkedReady(page: Page): Promise<void> {
  await expect(section(page)).toBeVisible();
  await expect(page.locator('[data-section="sessions"] [role="status"]')).toHaveCount(0);
}

/* The mock changes its state, thus each test makes a new mock. */
function accountScreen(name: string, options: () => AccountMockOptions, path = ACCOUNT, ready = linkedReady): GateScreen {
  return {
    name,
    path,
    mock: async (page) => {
      await mockAccountApi(page, options());
    },
    ready,
  };
}

/* The flow after the return from the provider: GitHub is linked. */
function afterLink(): unknown {
  const state = linkedState();
  state.credentials.push({ id: 'crd_github', type: 'connection', connection_id: 'con_github', name: 'GitHub', created_at: '2026-12-15T12:00:00Z' });
  return settingsFlow(state, [LINKED]);
}

const screens = {
  linked: accountScreen('account page with linked accounts', () => ({ state: linkedState() })),
  none: accountScreen('account page with no linked account', () => ({ state: linkedState(false) })),
  success: accountScreen('account page after a link', () => ({ state: linkedState(), flow: afterLink() }), RETURN, async (page) => {
    await linkedReady(page);
    await expect(section(page).locator('[role="status"]')).toBeVisible();
  }),
  linkedOther: accountScreen(
    'account page after a link of an account of a different person',
    () => ({ state: linkedState(), flow: settingsFlow(linkedState(), [LINKED_OTHER]) }),
    RETURN,
    async (page) => {
      await linkedReady(page);
      await expect(section(page).locator('[role="alert"]')).toBeVisible();
    },
  ),
  removed: accountScreen('account page after the removal of a linked account', () => ({ state: linkedState() }), ACCOUNT, async (page) => {
    await linkedReady(page);
    await section(page).locator('button[name="remove_credential"]').press('Enter');
    await expect(section(page).locator('[role="status"]')).toBeVisible();
  }),
  lastMethod: accountScreen('account page after the removal of the last sign-in method', () => ({ state: linkedState(), lastMethod: true }), ACCOUNT, async (page) => {
    await linkedReady(page);
    await section(page).locator('button[name="remove_credential"]').press('Enter');
    await expect(section(page).locator('[role="alert"]')).toBeVisible();
  }),
} satisfies Record<string, GateScreen>;

describeScreenGates('linked accounts', Object.values(screens));

test.describe('linked accounts: focus', () => {
  for (const screen of [screens.linked, screens.none, screens.success, screens.linkedOther]) {
    test(`${screen.name}: each control shows a visible focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page, 80);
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

async function openAccount(page: Page, options: AccountMockOptions) {
  const recorded = await mockAccountApi(page, options);
  await openScreen(page, { name: 'account', path: ACCOUNT, mock: async () => undefined, ready: linkedReady });
  return recorded;
}

test.describe('linked accounts', () => {
  test('the section shows each linked account with "Remove", then "Link {name}" for each other connection', async ({ page }) => {
    await openAccount(page, { state: linkedState() });
    const headings = await page.getByRole('heading', { level: 2 }).allTextContents();
    expect(headings.map((h) => h.trim())).toEqual([
      'Profile',
      'Email address',
      'Passkeys',
      'Authenticator app',
      'Recovery codes',
      'Linked accounts',
      'Apps with access',
      'Sessions',
      'Known devices',
      'Your data',
      'Delete your account',
    ]);
    const linked = section(page);
    await expect(linked).toHaveRole('region');
    await expect(linked).toHaveAccessibleName('Linked accounts');
    await expect(linked.getByText('Google, added on Dec 1, 2026', { exact: true })).toBeVisible();
    await expect(linked.getByRole('button', { name: 'Remove' })).toHaveCount(1);
    const links = linked.getByRole('link');
    await expect(links).toHaveText(['Link GitHub', 'Link Acme SSO']);
    await expect(links.first()).toHaveAttribute('href', linkStartUrl('con_github'));
    await expect(linked.getByRole('link', { name: 'Link Google' })).toHaveCount(0);
  });

  test('without a linked account, the section shows a link for each connection', async ({ page }) => {
    await openAccount(page, { state: linkedState(false) });
    await expect(section(page).getByRole('button')).toHaveCount(0);
    await expect(section(page).getByRole('link')).toHaveText(['Link Google', 'Link GitHub', 'Link Acme SSO']);
  });

  test('without connections, the page has no section of the linked accounts', async ({ page }) => {
    await mockAccountApi(page);
    await page.goto(ACCOUNT);
    await expect(page.getByRole('heading', { level: 2, name: 'Passkeys' })).toBeVisible();
    await expect(section(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'Linked accounts' })).toHaveCount(0);
  });

  test('a person links an account with the keyboard only: the provider, then the result in the section', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState() });
    await tabTo(page, section(page).getByRole('link', { name: 'Link GitHub' }));
    await page.keyboard.press('Enter');
    /* The start URL opens in the same window. The mock sends the browser back, as OathID does after the callback. */
    await page.waitForURL(`${ACCOUNT_URL}${RETURN}`);
    const linked = section(page);
    await expect(linked.getByRole('status')).toHaveText('GitHub is linked.');
    await expect(linked.getByRole('heading', { level: 2, name: 'Linked accounts' })).toBeFocused();
    await expect(linked.getByText('GitHub, added on Dec 15, 2026', { exact: true })).toBeVisible();
    await expect(linked.getByRole('button', { name: 'Remove' })).toHaveCount(2);
    await expect(linked.getByRole('link')).toHaveText(['Link Acme SSO']);
    expect(recorded.links).toEqual(['con_github']);
    expect(recorded.submits).toEqual([]);
  });

  test('a provider account of a different person gives the alert in the section, and the link stays', async ({ page }) => {
    await openAccount(page, { state: linkedState(), linkResult: 'linked_other' });
    await tabTo(page, section(page).getByRole('link', { name: 'Link GitHub' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(`${ACCOUNT_URL}${RETURN}`);
    const linked = section(page);
    await expect(linked.getByRole('alert')).toHaveText('This GitHub account belongs to a different account.');
    await expect(linked.getByRole('heading', { level: 2 })).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expect(linked.getByRole('link', { name: 'Link GitHub' })).toBeVisible();
  });

  test('a person removes a linked account with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState() });
    const linked = section(page);
    await tabTo(page, linked.getByRole('button', { name: 'Remove' }));
    await page.keyboard.press('Enter');
    await expect(linked.getByRole('status')).toHaveText('The credential is removed.');
    await expect(linked.getByRole('heading', { level: 2 })).toBeFocused();
    await expect(linked.getByText(/^Google, added on/)).toHaveCount(0);
    await expect(linked.getByRole('link')).toHaveText(['Link Google', 'Link GitHub', 'Link Acme SSO']);
    expect(recorded.submits).toEqual([{ step: 'settings', values: { remove_credential: 'crd_google' } }]);
  });

  test('the removal of the last sign-in method gives the alert error.last_method, and the account stays', async ({ page }) => {
    await openAccount(page, { state: linkedState(), lastMethod: true });
    const linked = section(page);
    await tabTo(page, linked.getByRole('button', { name: 'Remove' }));
    await page.keyboard.press('Enter');
    await expect(linked.getByRole('alert')).toHaveText('You cannot remove your last sign-in method.');
    await expect(linked.getByRole('heading', { level: 2 })).toBeFocused();
    await expect(linked.getByText('Google, added on Dec 1, 2026', { exact: true })).toBeVisible();
  });
});

/*
 * The recent sign-in rule of record 0023 (record 0032, item 30). The UI has no special case:
 * the flow shows the step `step_up`, and after the step-up it returns to the step `settings`.
 */
test.describe('linked accounts: the recent sign-in', () => {
  test('a link with an old session: the step-up, then the person selects the link again, with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState(), linkNeedsStepUp: true });
    await tabTo(page, section(page).getByRole('link', { name: 'Link GitHub' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(`${ACCOUNT_URL}${RETURN}`);
    const code = page.getByLabel('Code from the authenticator app');
    await expect(code).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(section(page)).toHaveCount(0);
    await tabTo(page, code);
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, section(page).getByRole('link', { name: 'Link GitHub' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(`${ACCOUNT_URL}${RETURN}`);
    await expect(section(page).getByRole('status')).toHaveText('GitHub is linked.');
    await expect(section(page).getByRole('heading', { level: 2 })).toBeFocused();
    expect(recorded.links).toEqual(['con_github', 'con_github']);
    expect(recorded.submits).toEqual([{ step: 'step_up', values: { totp_code: '123456', method: 'totp' } }]);
  });

  test('a removal with an old session: the step-up, then the removal, with the keyboard only', async ({ page }) => {
    const recorded = await openAccount(page, { state: linkedState(), removeNeedsStepUp: true });
    await tabTo(page, section(page).getByRole('button', { name: 'Remove' }));
    await page.keyboard.press('Enter');
    const code = page.getByLabel('Code from the authenticator app');
    await expect(code).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, code);
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The credential is removed.' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(section(page).getByText(/^Google, added on/)).toHaveCount(0);
    expect(recorded.submits).toEqual([
      { step: 'settings', values: { remove_credential: 'crd_google' } },
      { step: 'step_up', values: { totp_code: '123456', method: 'totp' } },
    ]);
  });
});

/* Each new text comes from the translation table: a theme text for each key replaces the text of the server. */
test.describe('linked accounts: the texts come from the translation table', () => {
  const KEYS = ['title.account.connection', 'button.connection_link', 'success.connection_linked', 'error.connection_linked_other'];
  const texts = Object.fromEntries(KEYS.map((key) => [key, `Theme text of ${key} {name}`]));
  const theme = { id: 'thm_texts', tokens: {}, texts };
  const shown = (key: string, name: string) => texts[key]!.replace('{name}', name);

  async function openWithTheme(page: Page, options: AccountMockOptions, path = ACCOUNT): Promise<void> {
    await mockAccountApi(page, options);
    await page.route('**/v1/theme**', (route) => route.fulfill(json(theme)));
    await page.goto(path);
    await linkedReady(page);
  }

  test('the section and the links', async ({ page }) => {
    await openWithTheme(page, { state: linkedState() });
    await expect(section(page).getByRole('heading', { level: 2, name: shown('title.account.connection', '{name}') })).toBeVisible();
    await expect(section(page).getByRole('link', { name: shown('button.connection_link', 'GitHub') })).toBeVisible();
    await expect(page.getByText('Link GitHub', { exact: true })).toHaveCount(0);
  });

  test('the success message after a link', async ({ page }) => {
    await openWithTheme(page, { state: linkedState(), flow: afterLink() }, RETURN);
    await expect(section(page).getByRole('status')).toHaveText(shown('success.connection_linked', 'GitHub'));
  });

  test('the error message after a link of an account of a different person', async ({ page }) => {
    await openWithTheme(page, { state: linkedState(), flow: settingsFlow(linkedState(), [LINKED_OTHER]) }, RETURN);
    await expect(section(page).getByRole('alert')).toHaveText(shown('error.connection_linked_other', 'GitHub'));
  });
});
