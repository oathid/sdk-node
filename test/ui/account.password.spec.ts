import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import { ACCOUNT_PASSWORD, defaultState, mockAccountApi, type AccountState } from './account-fixtures';
import {
  PASSWORD_ERRORS,
  completedFlow,
  identifierWithMethods,
  passwordCreate,
  passwordStep,
  recoveryIdentifier,
  smsCode,
  stepUpWithPassword,
} from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/* The screens of the passwords (oathid/sdk-node#11, part 1, Preview 3 contract part A). */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const PASSWORD = 'correct-horse-battery-staple';
const SHORT = 'too-short';

type Body = { step?: string; values?: Record<string, unknown> };

/** A response of a submit: the next flow, with the status 400 for a flow with errors. */
interface Reply {
  flow: unknown;
  status?: number;
}

interface MockOptions {
  bodies?: Body[];
  /** The body of POST /v1/flows. The default is the first flow. */
  start?: unknown;
  starts?: unknown[];
  /** The theme document of GET /v1/theme. */
  theme?: unknown;
}

/** Mock the Flow API. GET returns the first flow. Each submit records its body and returns the next reply. */
function mockFlows(first: unknown, next: Reply[] = [], options: MockOptions = {}) {
  return async (page: Page) => {
    const queue = [...next];
    let current = first;
    await page.route('**/v1/theme**', (route) => route.fulfill(json(options.theme ?? { id: 'default', tokens: {} })));
    await page.route('**/v1/flows', (route) => {
      options.starts?.push(route.request().postDataJSON());
      return route.fulfill(json(options.start ?? first, 201));
    });
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(current)));
    await page.route('**/v1/flows/*/submit', (route) => {
      options.bodies?.push(route.request().postDataJSON());
      const reply = queue.shift() ?? { flow: current };
      current = reply.flow;
      return route.fulfill(json(reply.flow, reply.status ?? 200));
    });
  };
}

/** Move the focus with the Tab key until the locator has the focus. The test stops if the locator does not get it. */
async function tabTo(page: Page, target: Locator, maxTabs = 20): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

const passwordField = (page: Page) => page.locator('input[name="password"]');

/** Collect the console messages of the page. No message must contain a password. */
function consoleTexts(page: Page): string[] {
  const texts: string[] = [];
  page.on('console', (message) => texts.push(message.text()));
  return texts;
}

/** Expect that the password is in no URL, no storage and no console message of the page. */
async function expectPasswordNotKept(page: Page, console: string[], password = PASSWORD): Promise<void> {
  expect(page.url()).not.toContain(encodeURIComponent(password));
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie]));
  expect(stored).not.toContain(password);
  expect(console.filter((text) => text.includes(password))).toEqual([]);
}

const ACCOUNT = '/account?client_id=cli_sample';

function accountScreen(state: Partial<AccountState>, flow?: unknown): GateScreen['mock'] {
  return async (page) => {
    await mockAccountApi(page, { state: { ...defaultState(), passwords: true, ...state }, ...(flow ? { flow } : {}) });
  };
}

const withPassword = { credentials: [...defaultState().credentials, { id: 'crd_pw', type: 'password' as const, name: 'Password', created_at: '1 Dec 2026' }] };

const screens = {
  identifier: {
    name: 'identifier step with the password method',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(identifierWithMethods(['email_code', 'password'])),
    ready: async (page) => {
      await expect(page.locator('button[value="password"]')).toBeVisible();
    },
  },
  password: {
    name: 'password step with an incorrect password',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(passwordStep({ messages: [{ key: 'error.password_invalid', text: 'The identifier or the password is not correct.', type: 'error' }] })),
    ready: async (page) => {
      await expect(passwordField(page)).toBeVisible();
      await expect(page.locator('a[data-action="forgot_password"]')).toBeVisible();
    },
  },
  passwordCreate: {
    name: 'password_create step with the errors of a new password',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(passwordCreate({ errors: Object.values(PASSWORD_ERRORS) })),
    ready: async (page) => {
      await expect(passwordField(page)).toHaveAttribute('aria-invalid', 'true');
    },
  },
  stepUp: {
    name: 'step_up step with the password',
    path: '/step-up?flow=flw_stepup',
    mock: mockFlows(stepUpWithPassword()),
    ready: async (page) => {
      await expect(page.locator('button[value="password"]')).toBeVisible();
    },
  },
  account: {
    name: 'account page with the group password',
    path: ACCOUNT,
    mock: accountScreen(withPassword),
    ready: async (page) => {
      await expect(page.locator('[data-section="group:password"]')).toBeVisible();
      await expect(page.locator('[data-section="sessions"] [role="status"]')).toHaveCount(0);
    },
  },
} satisfies Record<string, GateScreen>;

describeScreenGates('passwords', Object.values(screens));

test.describe('passwords: focus', () => {
  for (const screen of Object.values(screens)) {
    test(`${screen.name}: each control shows a visible focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('identifier step', () => {
  test('the registration shows "Register with a password", and the field keeps the autocomplete value of the server', async ({ page }) => {
    await openScreen(page, {
      name: 'registration',
      path: '/registration?flow=flw_reg',
      mock: mockFlows(identifierWithMethods(['email_code', 'password'], { type: 'registration' })),
    });
    await expect(page.getByRole('button', { name: 'Register with a password' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'email');
  });
});

test.describe('password step', () => {
  test('a person signs in with a password with the keyboard only, and the control shows the password', async ({ page }) => {
    const console = consoleTexts(page);
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.identifier,
      mock: mockFlows(identifierWithMethods(['email_code', 'password']), [{ flow: passwordStep() }, { flow: completedFlow('flw_signin', 'sign_in') }], { bodies }),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByLabel('Email address')).toBeFocused();
    await page.keyboard.type('ada@example.com');
    await tabTo(page, page.getByRole('button', { name: 'Sign in with a password' }));
    await page.keyboard.press('Enter');

    /* The step password: the focus is on the heading, then the username field, then the password. */
    await expect(passwordField(page)).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    const username = page.getByRole('textbox', { name: 'Email address' });
    await expect(username).toBeFocused();
    await expect(username).toHaveValue('ada@example.com');
    await expect(username).toHaveAttribute('readonly', '');
    await expect(username).toHaveAttribute('autocomplete', 'username');
    await pressTab(page);
    await expect(passwordField(page)).toBeFocused();
    await expect(passwordField(page)).toHaveAttribute('type', 'password');
    await expect(passwordField(page)).toHaveAttribute('autocomplete', 'current-password');
    await page.keyboard.type(PASSWORD);

    await pressTab(page);
    const show = page.getByRole('button', { name: 'Show the password' });
    await expect(show).toBeFocused();
    await expect(show).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Space');
    await expect(show).toHaveAttribute('aria-pressed', 'true');
    await expect(show).toBeFocused();
    await expect(passwordField(page)).toHaveAttribute('type', 'text');
    await expect(passwordField(page)).toHaveValue(PASSWORD);
    /* The label does not change. */
    await expect(show).toHaveText('Show the password');
    await page.keyboard.press('Space');
    await expect(show).toHaveAttribute('aria-pressed', 'false');
    await expect(passwordField(page)).toHaveAttribute('type', 'password');

    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'identifier', values: { identifier: 'ada@example.com', method: 'password' } },
      { step: 'password', values: { identifier: 'ada@example.com', password: PASSWORD, action: 'submit' } },
    ]);
    await expectPasswordNotKept(page, console);
  });

  test('Enter in the password field sends the password', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.password, mock: mockFlows(passwordStep(), [{ flow: completedFlow('flw_signin', 'sign_in') }], { bodies }) });
    await tabTo(page, passwordField(page));
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([{ step: 'password', values: { identifier: 'ada@example.com', password: PASSWORD, action: 'submit' } }]);
  });

  test('an incorrect password shows the alert, and the next attempt can send a new password', async ({ page }) => {
    const console = consoleTexts(page);
    const bodies: Body[] = [];
    const invalid = passwordStep({ messages: [{ key: 'error.password_invalid', text: 'The identifier or the password is not correct.', type: 'error' }] });
    await openScreen(page, {
      ...screens.password,
      mock: mockFlows(passwordStep(), [{ flow: invalid, status: 400 }, { flow: completedFlow('flw_signin', 'sign_in') }], { bodies }),
    });
    await tabTo(page, passwordField(page));
    await page.keyboard.type('incorrect-password-1');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveText('The identifier or the password is not correct.');
    await tabTo(page, passwordField(page));
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies.map((b) => b.values?.password)).toEqual(['incorrect-password-1', PASSWORD]);
    await expectPasswordNotKept(page, console);
    await expectPasswordNotKept(page, console, 'incorrect-password-1');
  });

  test('the password field takes no value from the URL', async ({ page }) => {
    await openScreen(page, { ...screens.password, path: `/sign-in?flow=flw_signin&password=${PASSWORD}&value=${PASSWORD}` });
    await expect(passwordField(page)).toHaveValue('');
  });

  test('"Use a different method" sends only the action with the keyboard, and the identifier step shows again', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.password,
      mock: mockFlows(passwordStep(), [{ flow: identifierWithMethods(['email_code', 'password']) }], { bodies }),
    });
    await tabTo(page, passwordField(page));
    await page.keyboard.type(PASSWORD);
    await tabTo(page, page.getByRole('button', { name: 'Use a different method' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Sign in with a password' })).toBeVisible();
    expect(bodies).toEqual([{ step: 'password', values: { identifier: 'ada@example.com', action: 'back' } }]);
  });

  test('"Forgot your password?" opens the recovery with the client and the return URL of the flow', async ({ page }) => {
    const starts: unknown[] = [];
    await openScreen(page, { ...screens.password, mock: mockFlows(passwordStep(), [], { start: recoveryIdentifier(), starts }) });
    await expect(page.getByRole('link', { name: /recover your account/i })).toHaveCount(0);
    const link = page.getByRole('link', { name: 'Forgot your password?' });
    await tabTo(page, link);
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/recovery\?/);
    const url = new URL(page.url());
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe(`${ACCOUNT_URL}/signed-in`);
    await expect(page.getByRole('heading', { level: 1, name: 'Account recovery' })).toBeVisible();
    expect(starts).toEqual([expect.objectContaining({ type: 'recovery', client_id: 'cli_sample', return_to: `${ACCOUNT_URL}/signed-in` })]);
  });

  test('the step message of a failed hook shows as an alert', async ({ page }) => {
    await openScreen(page, {
      ...screens.password,
      mock: mockFlows(passwordStep({ messages: [{ key: 'error.sign_in_unavailable', text: 'You cannot sign in at this time. Try again later.', type: 'error' }] })),
    });
    await expect(page.getByRole('alert')).toHaveText('You cannot sign in at this time. Try again later.');
  });
});

test.describe('password_create step', () => {
  test('a person registers with a password with the keyboard only, and a short password shows the length error', async ({ page }) => {
    const console = consoleTexts(page);
    const bodies: Body[] = [];
    await openScreen(page, {
      name: 'password_create',
      path: '/registration?flow=flw_reg',
      mock: mockFlows(
        passwordCreate({ id: 'flw_reg', type: 'registration' }),
        [
          { flow: passwordCreate({ id: 'flw_reg', type: 'registration', errors: [PASSWORD_ERRORS.length] }), status: 400 },
          { flow: completedFlow('flw_reg', 'registration') },
        ],
        { bodies },
      ),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByRole('textbox', { name: 'Email address' })).toBeFocused();
    await pressTab(page);
    const field = page.getByLabel('New password');
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('autocomplete', 'new-password');
    await expect(field).toHaveAttribute('minlength', '15');
    await expect(field).toHaveAttribute('maxlength', '128');
    await expect(field).toHaveAccessibleDescription('Use 15 to 128 characters.');
    await page.keyboard.type(SHORT);
    await page.keyboard.press('Enter');

    /* The error: the focus moves to the field, and the field refers to the hint and to the error. */
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toBeFocused();
    await expect(field).toHaveAccessibleDescription('Use 15 to 128 characters. Use 15 to 128 characters.');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type(PASSWORD);
    await pressTab(page);
    await page.keyboard.press('Space');
    await expect(field).toHaveValue(PASSWORD);
    await expect(field).toHaveAttribute('type', 'text');
    await tabTo(page, page.getByRole('button', { name: 'Continue' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'password_create', values: { identifier: 'ada@example.com', password: SHORT, action: 'submit' } },
      { step: 'password_create', values: { identifier: 'ada@example.com', password: PASSWORD, action: 'submit' } },
    ]);
    await expectPasswordNotKept(page, console);
  });

  test('the password reset of the recovery has "Not now", which sends no password', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, {
      name: 'password reset',
      path: '/recovery?flow=flw_rec',
      mock: mockFlows(passwordCreate({ id: 'flw_rec', type: 'recovery' }), [{ flow: completedFlow('flw_rec', 'recovery') }], { bodies }),
    });
    await tabTo(page, page.getByLabel('New password'));
    await page.keyboard.type(PASSWORD);
    await tabTo(page, page.getByRole('button', { name: 'Not now' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([{ step: 'password_create', values: { identifier: 'ada@example.com', action: 'skip' } }]);
  });

  test('a new step after the code step does not keep the code in the password field', async ({ page }) => {
    await openScreen(page, {
      name: 'code, then password_create',
      path: '/sign-in?flow=flw_signin',
      mock: mockFlows(smsCode(), [{ flow: passwordCreate() }]),
    });
    await tabTo(page, page.getByLabel('Code'));
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('New password')).toBeVisible();
    await expect(page.getByLabel('New password')).toHaveValue('');
  });
});

test.describe('step_up with a password', () => {
  test('a person confirms with the password in a step_up flow with the keyboard only', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.stepUp,
      mock: mockFlows(
        stepUpWithPassword(),
        [{ flow: passwordStep({ id: 'flw_stepup', type: 'step_up', username: '' }) }, { flow: completedFlow('flw_stepup', 'step_up') }],
        { bodies },
      ),
    });
    await tabTo(page, page.getByRole('button', { name: 'Sign in with a password' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm that it is you' })).toBeFocused();
    /* The step_up flow has no identifier in the step: the hidden input stays hidden. */
    await expect(page.getByRole('textbox', { name: 'Email address' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Forgot your password?' })).toBeVisible();
    await pressTab(page);
    await expect(passwordField(page)).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'step_up', values: { method: 'password' } },
      { step: 'password', values: { identifier: '', password: PASSWORD, action: 'submit' } },
    ]);
  });
});

test.describe('account page: the group password', () => {
  test('a person sets a password with the keyboard only', async ({ page }) => {
    const recorded = await mockAccountApi(page, { state: { ...defaultState(), passwords: true } });
    await page.goto(ACCOUNT);
    const group = page.locator('[data-section="group:password"]');
    await expect(group.getByRole('heading', { level: 2, name: 'Password' })).toBeVisible();
    await tabTo(page, group.getByRole('button', { name: 'Set a password' }), 40);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await tabTo(page, page.getByLabel('New password'));
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The password is saved.' })).toBeVisible();
    await expect(group.getByText('Password, added on 15 Dec 2026')).toBeVisible();
    await expect(group.getByRole('button', { name: 'Change the password' })).toBeVisible();
    await expect(group.getByRole('button', { name: 'Remove' })).toBeVisible();
    expect(recorded.submits).toEqual([
      { step: 'settings', values: { action: 'set_password' } },
      { step: 'password_create', values: { identifier: 'ada@example.com', password: PASSWORD, action: 'submit' } },
    ]);
  });

  test('a change of the password after the maximum age confirms with the password in the step_up step', async ({ page }) => {
    const recorded = await mockAccountApi(page, { state: { ...defaultState(), passwords: true, ...withPassword }, passwordNeedsStepUp: true });
    await page.goto(ACCOUNT);
    const group = page.locator('[data-section="group:password"]');
    await tabTo(page, group.getByRole('button', { name: 'Change the password' }), 40);
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('button', { name: 'Sign in with a password' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('link', { name: 'Forgot your password?' })).toBeVisible();
    await tabTo(page, passwordField(page));
    await page.keyboard.type(ACCOUNT_PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('New password')).toBeVisible();
    await tabTo(page, page.getByLabel('New password'));
    await page.keyboard.type(`${PASSWORD}-2`);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The password is saved.' })).toBeVisible();
    expect(recorded.submits.map((s) => s.step)).toEqual(['settings', 'step_up', 'password', 'password_create']);
    expect(recorded.submits[1]).toEqual({ step: 'step_up', values: { method: 'password' } });
  });

  test('"Cancel" of the new password goes back to the account page without the password', async ({ page }) => {
    const recorded = await mockAccountApi(page, { state: { ...defaultState(), passwords: true } });
    await page.goto(ACCOUNT);
    await tabTo(page, page.getByRole('button', { name: 'Set a password' }), 40);
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByLabel('New password'));
    await page.keyboard.type(PASSWORD);
    await tabTo(page, page.getByRole('button', { name: 'Cancel' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Set a password' })).toBeVisible();
    expect(recorded.submits.at(-1)).toEqual({ step: 'password_create', values: { identifier: 'ada@example.com', action: 'cancel' } });
  });
});

/*
 * Each new message comes from the translation table (the acceptance criterion of the issue):
 * a theme text for each key replaces the text of the server on the screen.
 */
test.describe('passwords and SMS codes: the texts come from the translation table', () => {
  const KEYS = [
    'field.identifier_phone',
    'field.identifier_any',
    'hint.identifier_phone',
    'error.phone_invalid',
    'error.identifier_any_invalid',
    'error.phone_country',
    'button.password',
    'button.password_register',
    'button.sms_code',
    'field.password',
    'field.new_password',
    'hint.password_length',
    'error.password_invalid',
    'error.sign_in_unavailable',
    'error.password_length',
    'error.password_breached',
    'error.password_identifier',
    'button.password_set',
    'button.password_change',
    'success.password_saved',
    'link.forgot_password',
    'button.password_show',
    'title.account.password',
    'info.code_sent',
  ];
  const texts = Object.fromEntries(KEYS.map((key) => [key, `Theme text of ${key}`]));
  const theme = { id: 'thm_texts', tokens: {}, texts };

  const message = (key: string) => ({ key, text: 'The text of the server.', type: 'error' });
  const pages: Array<{ name: string; path: string; flow: unknown; keys: string[] }> = [
    {
      name: 'identifier with a phone number',
      path: '/sign-in?flow=flw_signin',
      flow: identifierWithMethods(['sms_code'], { messages: [message('error.phone_invalid'), message('error.phone_country')] }),
      keys: ['field.identifier_phone', 'hint.identifier_phone', 'error.phone_invalid', 'error.phone_country', 'button.sms_code'],
    },
    {
      name: 'identifier with an email address or a phone number',
      path: '/sign-in?flow=flw_signin',
      flow: identifierWithMethods(['email_code', 'password', 'sms_code'], { messages: [message('error.identifier_any_invalid')] }),
      keys: ['field.identifier_any', 'error.identifier_any_invalid', 'button.password'],
    },
    {
      name: 'identifier of the registration',
      path: '/registration?flow=flw_reg',
      flow: identifierWithMethods(['email_code', 'password'], { type: 'registration' }),
      keys: ['button.password_register'],
    },
    {
      name: 'password',
      path: '/sign-in?flow=flw_signin',
      flow: passwordStep({ messages: [message('error.password_invalid'), message('error.sign_in_unavailable')] }),
      keys: ['field.password', 'error.password_invalid', 'error.sign_in_unavailable', 'link.forgot_password', 'button.password_show'],
    },
    {
      name: 'password_create',
      path: '/sign-in?flow=flw_signin',
      flow: passwordCreate({ errors: Object.values(PASSWORD_ERRORS).map((e) => ({ ...e, text: 'The text of the server.' })) }),
      keys: ['field.new_password', 'hint.password_length', 'error.password_length', 'error.password_breached', 'error.password_identifier'],
    },
    { name: 'SMS code', path: '/sign-in?flow=flw_signin', flow: smsCode(), keys: ['info.code_sent'] },
  ];

  for (const screen of pages) {
    test(`${screen.name}: each new text is the text of the theme`, async ({ page }) => {
      await openScreen(page, { name: screen.name, path: screen.path, mock: mockFlows(screen.flow, [], { theme }) });
      for (const key of screen.keys) {
        await expect(page.getByText(texts[key]!, { exact: true }).first(), key).toBeVisible();
      }
      await expect(page.getByText('The text of the server.')).toHaveCount(0);
    });
  }

  const ACCOUNT_KEYS = ['title.account.password', 'button.password_change', 'button.password_set', 'success.password_saved'];

  test('account page with a password: each new text is the text of the theme', async ({ page }) => {
    await mockAccountApi(page, { state: { ...defaultState(), passwords: true, ...withPassword } });
    await page.route('**/v1/theme**', (route) => route.fulfill(json(theme)));
    await page.goto(ACCOUNT);
    const group = page.locator('[data-section="group:password"]');
    await expect(group.getByRole('heading', { level: 2, name: texts['title.account.password'] })).toBeVisible();
    await expect(group.getByRole('button', { name: texts['button.password_change'] })).toBeVisible();
  });

  test('account page without a password: each new text is the text of the theme', async ({ page }) => {
    await mockAccountApi(page, { state: { ...defaultState(), passwords: true } });
    await page.route('**/v1/theme**', (route) => route.fulfill(json(theme)));
    await page.goto(ACCOUNT);
    const set = page.locator('[data-section="group:password"]').getByRole('button', { name: texts['button.password_set'] });
    await expect(set).toBeVisible();
    await set.press('Enter');
    const field = page.getByLabel(texts['field.new_password']!);
    await field.fill(PASSWORD);
    await field.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: texts['success.password_saved'] })).toBeVisible();
    await expect(page.getByText('The password is saved.')).toHaveCount(0);
  });

  test('the screens above cover each new key', () => {
    const covered = new Set([...pages.flatMap((p) => p.keys), ...ACCOUNT_KEYS]);
    expect(KEYS.filter((key) => !covered.has(key))).toEqual([]);
  });
});
