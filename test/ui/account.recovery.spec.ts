import { expect, test, type Page, type Route } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import {
  problem,
  recoveryCode,
  recoveryCodeStep,
  recoveryCompleted,
  recoveryIdentifier,
  recoveryPasskey,
  signInCode,
  signInIdentifier,
} from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { pressTab } from './browsers';
import { ACCOUNT_URL } from './servers';
import { addVirtualAuthenticator, hasWebAuthnApi } from './webauthn';

/*
 * The recovery screens (oathid/sdk-node#6): the route /recovery, the link from the sign-in
 * screen to the recovery, and a next action on each error state of the sign-in flow.
 */

const json = (body: unknown, status = 200) => ({
  status,
  contentType: status >= 400 ? 'application/problem+json' : 'application/json',
  body: JSON.stringify(body),
});

type Handler = (route: Route) => Promise<void> | void;

interface Mocks {
  get?: Handler;
  submit?: Handler;
  start?: Handler;
}

async function mockApi(page: Page, mocks: Mocks): Promise<void> {
  await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
  await page.route('**/v1/flows', mocks.start ?? ((route) => route.fulfill(json(recoveryIdentifier(), 201))));
  await page.route('**/v1/flows/*/submit', mocks.submit ?? ((route) => route.fulfill(json(recoveryIdentifier()))));
  await page.route(/\/v1\/flows\/[^/?]+$/, mocks.get ?? ((route) => route.fulfill(json(recoveryIdentifier()))));
  await page.route('**/recovered**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html lang="en"><title>App</title><h1>The app</h1></html>',
    }),
  );
}

const fixed = (flow: unknown, status = 200): Handler => (route) => route.fulfill(json(flow, status));

/* The email_code_locked problem of the server, for a submit of the code step. */
const locked = () => ({
  ...problem('email_code_locked', 429),
  title: 'Too many incorrect codes for this email address. Sign in with a passkey, or try again after some time.',
});

/* The selectors of the gates do not use texts, because the gates also run in the pseudo-locales. */
async function submitCode(page: Page): Promise<void> {
  await page.locator('input[name="code"]').fill('000000');
  await page.locator('input[name="code"]').press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
}

async function expectRecoveryLink(page: Page): Promise<void> {
  await expect(page.locator('a[data-action="recovery"]')).toBeVisible();
}

/* The recovery screens. */
const recoveryIdentifierScreen: GateScreen = {
  name: 'recovery identifier step',
  path: '/recovery?flow=flw_rec',
  mock: (page) => mockApi(page, { get: fixed(recoveryIdentifier()) }),
  ready: async (page) => {
    await expect(page.locator('input[name="identifier"]')).toBeVisible();
  },
};

const recoveryCodeScreen: GateScreen = {
  name: 'recovery code step',
  path: '/recovery?flow=flw_rec',
  mock: (page) => mockApi(page, { get: fixed(recoveryCode()) }),
  ready: async (page) => {
    await expect(page.locator('input[name="code"]')).toBeVisible();
  },
};

const recoveryCodeStepScreen: GateScreen = {
  name: 'recovery_code step',
  path: '/recovery?flow=flw_rec',
  mock: (page) => mockApi(page, { get: fixed(recoveryCodeStep()) }),
  ready: async (page) => {
    await expect(page.locator('input[name="recovery_code"]')).toBeVisible();
  },
};

const recoveryPasskeyScreen: GateScreen = {
  name: 'recovery passkey_enroll step',
  path: '/recovery?flow=flw_rec',
  mock: (page) => mockApi(page, { get: fixed(recoveryPasskey()) }),
  ready: async (page) => {
    /* A browser without the WebAuthn API shows no passkey button. The skip button stays. */
    if (await hasWebAuthnApi(page)) {
      await expect(page.locator('button[data-passkey="passkey"]')).toBeVisible();
    } else {
      await expect(page.locator('button[value="skip"]')).toBeVisible();
    }
  },
};

/* The changed screens and error states of the sign-in flow. */
const signInWithRecoveryScreen: GateScreen = {
  name: 'sign-in identifier step with the recovery link',
  path: '/sign-in?flow=flw_signin',
  mock: (page) => mockApi(page, { get: fixed(signInIdentifier()) }),
  ready: expectRecoveryLink,
};

const failedScreen: GateScreen = {
  name: 'failed sign-in flow',
  path: '/sign-in?flow=flw_signin',
  mock: (page) => mockApi(page, { get: fixed({ ...signInIdentifier(), state: 'failed', step: null }) }),
  ready: expectRecoveryLink,
};

const lockedScreen: GateScreen = {
  name: 'email code lock in the code step',
  path: '/sign-in?flow=flw_signin',
  mock: (page) => mockApi(page, { get: fixed(signInCode()), submit: fixed(locked(), 429) }),
  ready: async (page) => {
    await submitCode(page);
    await expectRecoveryLink(page);
  },
};

const notFoundScreen: GateScreen = {
  name: 'flow not found without a client',
  path: '/sign-in?flow=flw_nope',
  mock: (page) => mockApi(page, { get: fixed(problem('flow_not_found', 404), 404) }),
  /* A tab with history shows "Back". The unit tests cover "Try again" in a tab without history. */
  ready: async (page) => {
    await expect(page.locator('button[data-action="back"], button[data-action="try_again"]').first()).toBeVisible();
  },
};

const networkScreen: GateScreen = {
  name: 'network error during the load',
  path: '/sign-in?flow=flw_signin&client_id=cli_sample',
  mock: (page) => mockApi(page, { get: (route) => route.abort('failed') }),
  ready: async (page) => {
    await expect(page.locator('button[data-action="try_again"]')).toBeVisible();
  },
};

const accessDeniedScreen: GateScreen = {
  name: 'error screen of access_denied',
  path: '/error?code=access_denied&client_id=cli_sample',
  mock: async () => {},
  ready: expectRecoveryLink,
};

const unknownCodeScreen: GateScreen = {
  name: 'error screen of an unknown code',
  path: '/error?code=no_such_code&trace_id=4bf92f3577b34da6a3ce929d0e0e4736&client_id=cli_sample',
  mock: async () => {},
  ready: expectRecoveryLink,
};

const RECOVERY_SCREENS = [recoveryIdentifierScreen, recoveryCodeScreen, recoveryCodeStepScreen, recoveryPasskeyScreen];
const CHANGED_SCREENS = [
  signInWithRecoveryScreen,
  failedScreen,
  lockedScreen,
  notFoundScreen,
  networkScreen,
  accessDeniedScreen,
  unknownCodeScreen,
];

describeScreenGates('recovery screens', RECOVERY_SCREENS);
describeScreenGates('sign-in next actions', CHANGED_SCREENS);

test.describe('focus indicators', () => {
  for (const screen of [...RECOVERY_SCREENS, ...CHANGED_SCREENS]) {
    test(`${screen.name}: each control has a visible focus indicator`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('the recovery route', () => {
  test('without a flow ID, the screen starts a recovery flow with the client and the return URL', async ({ page }) => {
    let startBody: unknown;
    await mockApi(page, {
      start: (route) => {
        startBody = route.request().postDataJSON();
        return route.fulfill(json(recoveryIdentifier(), 201));
      },
    });
    await page.goto(`/recovery?client_id=cli_sample&return_to=${encodeURIComponent(`${ACCOUNT_URL}/recovered`)}`);
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(startBody).toEqual({
      type: 'recovery',
      mode: 'browser',
      client_id: 'cli_sample',
      return_to: `${ACCOUNT_URL}/recovered`,
    });
    await expect(page).toHaveURL(/flow=flw_rec/);
    await expect(page).toHaveTitle('Account recovery');
    await expect(page.getByRole('heading', { level: 1, name: 'Account recovery' })).toBeFocused();
    await expect(page.locator('oathid-recovery')).toHaveCount(1);
  });

  test('with a flow ID, the screen reads the flow and shows its step', async ({ page }) => {
    await mockApi(page, { get: fixed(recoveryCode()) });
    await page.goto('/recovery?flow=flw_rec');
    await expect(page.getByLabel('Code')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Account recovery' })).toBeVisible();
    await expect(page.locator('a[data-action="recovery"]')).toHaveCount(0);
  });

  test('a recovery code is a different method in the identifier step', async ({ page }) => {
    const bodies: unknown[] = [];
    await mockApi(page, {
      get: fixed(recoveryIdentifier()),
      submit: (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(json(recoveryCode()));
      },
    });
    await page.goto('/recovery?flow=flw_rec');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Use a recovery code' }).click();
    await expect(page.getByLabel('Code')).toBeVisible();
    expect(bodies).toEqual([{ step: 'identifier', values: { identifier: 'ada@example.com', method: 'recovery_code' } }]);
  });

  test('the recovery_code step sends the code with Enter, and its back button sends only the action', async ({ page }) => {
    const bodies: unknown[] = [];
    await mockApi(page, {
      get: fixed(recoveryCodeStep()),
      submit: (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(json(bodies.length === 1 ? recoveryCodeStep() : recoveryIdentifier()));
      },
    });
    await page.goto('/recovery?flow=flw_rec');
    await page.getByLabel('Recovery code').fill('abcd-efgh-ijkl');
    await page.getByLabel('Recovery code').press('Enter');
    await expect.poll(() => bodies.length).toBe(1);
    await page.getByRole('button', { name: 'Use a different method' }).click();
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'recovery_code', values: { recovery_code: 'abcd-efgh-ijkl', action: 'submit' } },
      { step: 'recovery_code', values: { action: 'back' } },
    ]);
  });

  test('the skip button of the passkey step completes the recovery, and the page goes to redirect_to', async ({ page }) => {
    const bodies: unknown[] = [];
    await mockApi(page, {
      get: fixed(recoveryPasskey()),
      submit: (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(json(recoveryCompleted()));
      },
    });
    await page.goto('/recovery?flow=flw_rec');
    /* A browser without the WebAuthn API shows "Continue" in place of "Not now" (account.no-webauthn.spec.ts). */
    await page.locator('button[value="skip"]').click();
    await page.waitForURL(`${ACCOUNT_URL}/recovered`);
    await expect(page.getByRole('heading', { name: 'The app' })).toBeVisible();
    expect(bodies).toEqual([{ step: 'passkey_enroll', values: { action: 'skip' } }]);
  });
});

test.describe('the sign-in screen offers the recovery', () => {
  test('the link goes to /recovery with the client and the return URL of the flow', async ({ page }) => {
    await mockApi(page, { get: fixed({ ...signInIdentifier(), return_to: 'https://app.example.com/after' }) });
    await page.goto('/sign-in?flow=flw_signin');
    const link = page.getByRole('link', { name: 'Cannot sign in? Recover your account' });
    await expect(link).toBeVisible();
    const href = new URL((await link.getAttribute('href'))!);
    expect(href.pathname).toBe('/recovery');
    expect(href.searchParams.get('client_id')).toBe('cli_sample');
    expect(href.searchParams.get('return_to')).toBe('https://app.example.com/after');
  });

  test('the registration screen shows no link to the recovery', async ({ page }) => {
    await mockApi(page, { get: fixed({ ...signInIdentifier(), id: 'flw_reg', type: 'registration' }) });
    await page.goto('/registration?flow=flw_reg');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.locator('a[data-action="recovery"]')).toHaveCount(0);
  });

  test('a person opens the recovery from the sign-in screen with the keyboard only', async ({ page }) => {
    let startBody: unknown;
    await mockApi(page, {
      get: fixed(signInIdentifier()),
      start: (route) => {
        startBody = route.request().postDataJSON();
        return route.fulfill(json(recoveryIdentifier(), 201));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    const link = page.getByRole('link', { name: 'Cannot sign in? Recover your account' });
    await tabUntilFocused(page, link);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Account recovery' })).toBeFocused();
    /* The link carries the locale of the sign-in flow, thus the recovery flow gets the same locale. */
    expect(startBody).toEqual({ type: 'recovery', mode: 'browser', client_id: 'cli_sample', locale: 'en' });
  });
});

/*
 * "No dead ends" (product qualities, section 2): each error state of the sign-in flow
 * shows at least one action control.
 */
interface ErrorState {
  name: string;
  path: string;
  mocks?: Mocks;
  /** Do the steps that cause the error, after the page loads. */
  act?: (page: Page) => Promise<void>;
  /** The accessible names of the actions that the state must show. A passkey action needs the WebAuthn API. */
  actions: Array<{ role: 'button' | 'link'; name: string | RegExp; passkey?: true }>;
}

const ERROR_STATES: ErrorState[] = [
  {
    name: 'expired flow',
    path: '/sign-in?flow=flw_old&client_id=cli_sample',
    mocks: { get: fixed(problem('flow_expired', 410), 410) },
    actions: [{ role: 'button', name: 'Start again' }],
  },
  {
    name: 'expired flow without a client',
    path: '/sign-in?flow=flw_old',
    mocks: { get: fixed(problem('flow_expired', 410), 410) },
    actions: [{ role: 'button', name: /^(Back|Try again)$/ }],
  },
  {
    name: 'failed flow',
    path: '/sign-in?flow=flw_signin',
    mocks: { get: fixed({ ...signInIdentifier(), state: 'failed', step: null }) },
    actions: [
      { role: 'button', name: 'Start again' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'flow not found',
    path: '/sign-in?flow=flw_nope&client_id=cli_sample',
    mocks: { get: fixed(problem('flow_not_found', 404), 404) },
    actions: [{ role: 'button', name: 'Start again' }],
  },
  {
    name: 'missing link',
    path: '/sign-in',
    actions: [{ role: 'button', name: /^(Back|Try again)$/ }],
  },
  {
    name: 'network error during the load',
    path: '/sign-in?flow=flw_signin&client_id=cli_sample',
    mocks: { get: (route) => route.abort('failed') },
    actions: [
      { role: 'button', name: 'Try again' },
      { role: 'button', name: 'Start again' },
    ],
  },
  {
    name: 'rate limit during the load',
    path: '/sign-in?flow=flw_signin&client_id=cli_sample',
    mocks: { get: fixed(problem('rate_limited', 429), 429) },
    actions: [
      { role: 'button', name: 'Try again' },
      { role: 'button', name: 'Start again' },
    ],
  },
  {
    name: 'unknown problem during the load',
    path: '/sign-in?flow=flw_signin&client_id=cli_sample',
    mocks: { get: fixed(problem('internal', 500), 500) },
    actions: [
      { role: 'button', name: 'Try again' },
      { role: 'button', name: 'Start again' },
    ],
  },
  {
    name: 'email_code_locked in the code step',
    path: '/sign-in?flow=flw_signin',
    mocks: { get: fixed(signInCode()), submit: fixed(locked(), 429) },
    act: submitCode,
    actions: [
      { role: 'button', name: 'Sign in with a passkey', passkey: true },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'network error during a submit',
    path: '/sign-in?flow=flw_signin',
    mocks: { get: fixed(signInCode()), submit: (route) => route.abort('failed') },
    act: submitCode,
    actions: [
      { role: 'button', name: 'Continue' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'rate limit during a submit',
    path: '/sign-in?flow=flw_signin',
    mocks: { get: fixed(signInCode()), submit: fixed(problem('rate_limited', 429), 429) },
    act: submitCode,
    actions: [
      { role: 'button', name: 'Continue' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'unknown problem during a submit',
    path: '/sign-in?flow=flw_signin',
    mocks: { get: fixed(signInCode()), submit: fixed(problem('internal', 500), 500) },
    act: submitCode,
    actions: [
      { role: 'button', name: 'Continue' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'error screen of flow_expired',
    path: '/error?code=flow_expired',
    actions: [{ role: 'link', name: 'Start again' }],
  },
  {
    name: 'error screen of access_denied',
    path: '/error?code=access_denied&client_id=cli_sample',
    actions: [
      { role: 'link', name: 'Start again' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'error screen of an unknown code',
    path: '/error?code=no_such_code&client_id=cli_sample',
    actions: [
      { role: 'link', name: 'Start again' },
      { role: 'link', name: 'Cannot sign in? Recover your account' },
    ],
  },
  {
    name: 'error screen without a code',
    path: '/error',
    actions: [{ role: 'link', name: 'Start again' }],
  },
  {
    name: 'error screen of an unknown path',
    path: '/no-such-page',
    actions: [{ role: 'link', name: 'Start again' }],
  },
];

test.describe('each error state of the sign-in flow gives a next action', () => {
  for (const state of ERROR_STATES) {
    test(state.name, async ({ page }) => {
      await mockApi(page, state.mocks ?? {});
      await page.goto(state.path);
      await expect(page.locator('[role="status"]:has-text("loads")')).toHaveCount(0);
      if (state.act) {
        await state.act(page);
      }
      await expect(page.getByRole('alert').first()).toBeVisible();
      const card = page.locator('.oathid-card');
      const controls = card.locator('button:visible, a[href]:visible');
      expect(await controls.count(), 'the state shows at least one action control').toBeGreaterThan(0);
      const webAuthn = await hasWebAuthnApi(page);
      for (const action of state.actions) {
        const control = card.getByRole(action.role, { name: action.name });
        /* A browser without the WebAuthn API shows no passkey button. */
        await (action.passkey && !webAuthn ? expect(control).toHaveCount(0) : expect(control).toBeVisible());
      }
    });
  }

  test('the recovery link of the error screen keeps the client and the return URL', async ({ page }) => {
    await page.goto('/error?code=access_denied&client_id=cli_sample&return_to=https%3A%2F%2Fapp.example.com%2F');
    const href = new URL((await page.locator('a[data-action="recovery"]').getAttribute('href'))!);
    expect(href.pathname).toBe('/recovery');
    expect(href.searchParams.get('client_id')).toBe('cli_sample');
    expect(href.searchParams.get('return_to')).toBe('https://app.example.com/');
  });

  test('the error screen shows no recovery link without a client, or for a code that is not about the account', async ({ page }) => {
    await page.goto('/error?code=no_such_code&trace_id=abc');
    await expect(page.getByRole('link', { name: 'Start again' })).toBeVisible();
    await expect(page.locator('a[data-action="recovery"]')).toHaveCount(0);
    await page.goto('/no-such-page?client_id=cli_sample');
    await expect(page.getByRole('link', { name: 'Start again' })).toBeVisible();
    await expect(page.locator('a[data-action="recovery"]')).toHaveCount(0);
  });

  test('"Try again" after a network error reads the same flow again', async ({ page }) => {
    let gets = 0;
    await mockApi(page, {
      get: (route) => (++gets === 1 ? route.abort('failed') : route.fulfill(json(signInIdentifier()))),
    });
    await page.goto('/sign-in?flow=flw_signin&client_id=cli_sample');
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(gets).toBe(2);
    await expectNoAxeViolations(page);
  });
});

async function tabUntilFocused(page: Page, target: ReturnType<Page['locator']>, max = 20): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/* The whole recovery flow with the keyboard only: Tab, typing and Enter. No click(). */
test('keyboard only: a person recovers the account with an email code and adds a passkey', async ({ page }) => {
  const authenticator = await addVirtualAuthenticator(page);

  const bodies: Array<{ step: string; values: Record<string, any> }> = [];
  const responses = [recoveryCode(), recoveryPasskey(), recoveryCompleted()];
  let startBody: unknown;
  await mockApi(page, {
    start: (route) => {
      startBody = route.request().postDataJSON();
      return route.fulfill(json(recoveryIdentifier(), 201));
    },
    submit: (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill(json(responses.shift()));
    },
  });

  await page.goto(`/recovery?client_id=cli_sample&return_to=${encodeURIComponent(`${ACCOUNT_URL}/recovered`)}`);
  const heading = page.getByRole('heading', { level: 1, name: 'Account recovery' });
  await expect(heading).toBeFocused();

  await tabUntilFocused(page, page.getByLabel('Email address'));
  await page.keyboard.type('ada@example.com');
  await page.keyboard.press('Enter');

  await expect(page.getByLabel('Code')).toBeVisible();
  await expect(heading).toBeFocused();
  await tabUntilFocused(page, page.getByLabel('Code'));
  await page.keyboard.type('123456');
  await page.keyboard.press('Enter');

  const addPasskey = page.getByRole('button', { name: 'Add a passkey' });
  await expect(addPasskey).toBeVisible();
  await expect(heading).toBeFocused();
  await tabUntilFocused(page, addPasskey);
  await page.keyboard.press('Enter');

  await page.waitForURL(`${ACCOUNT_URL}/recovered`);
  await expect(page.getByRole('heading', { name: 'The app' })).toBeVisible();

  expect(startBody).toEqual({ type: 'recovery', mode: 'browser', client_id: 'cli_sample', return_to: `${ACCOUNT_URL}/recovered` });
  expect(bodies.map((b) => b.step)).toEqual(['identifier', 'code', 'passkey_enroll']);
  expect(bodies[0]!.values).toEqual({ identifier: 'ada@example.com', method: 'email_code' });
  expect(bodies[1]!.values).toEqual({ code: '123456' });
  const credential = bodies[2]!.values.passkey;
  expect(credential.type).toBe('public-key');
  expect(credential.response.attestationObject).toMatch(/^[A-Za-z0-9_-]+$/);
  expect(await authenticator.credentialCount()).toBe(1);
});
