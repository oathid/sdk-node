import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import {
  FLOW_ID,
  REGISTRATION_ID,
  accountExists,
  completed,
  connectionFailed,
  connectionStep,
  connectionUnavailable,
  identifierWithProviders,
  identifierWithoutProviders,
  linkConnectionStep,
  linkHint,
  linkedNextStep,
  profileStep,
  registrationWithProviders,
  signInCode,
  startUrl,
} from './connection-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/*
 * The upstream providers on the sign-in screen (oathid/sdk-node#12). The tests mock the
 * Flow API, the start URL of a connection, the provider and the callback. The start URL
 * sends the browser to the provider. The provider page has a link to the callback, and
 * the callback sends the browser back to the UI path of the flow, as OathID does.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

/*
 * The server sends a 303. WebKit cannot fulfill a route with a redirect status. Thus the
 * mock gives a page that replaces itself with the target. As with a 303, the history
 * of the tab gets no entry for the start URL or the callback.
 */
const redirectTo = (location: string) => ({
  status: 200,
  contentType: 'text/html',
  body: `<!doctype html><html lang="en"><title>Redirect</title><script>location.replace(${JSON.stringify(location)});</script></html>`,
});

/* The provider is not real: its host is in the reserved domain "example" (RFC 2606). */
const PROVIDER = 'https://idp.example';

/** The state of the mocked server: the flow that a read gives, and the requests that it got. */
interface MockServer {
  /** The flow of the next read of the flow. */
  flow: unknown;
  /** The flow after the callback of the provider. */
  afterCallback: unknown;
  /** The responses of the submits, one for each submit. The last stays. */
  submits: unknown[];
  /** The bodies of the submits. */
  bodies: unknown[];
  /** The start URLs that the browser opened. */
  starts: string[];
  /** The UI path of the flow after the callback. */
  returnPath: string;
}

/** Mock the Flow API, the start URL, the provider and the callback. */
async function mockServer(page: Page, init: Partial<MockServer> & { flow: unknown }): Promise<MockServer> {
  const server: MockServer = { afterCallback: completed(), submits: [], bodies: [], starts: [], returnPath: `/sign-in?flow=${FLOW_ID}`, ...init };
  await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(server.flow)));
  await page.route('**/v1/flows/*/submit', (route) => {
    server.bodies.push(route.request().postDataJSON());
    const next = server.submits.length > 1 ? server.submits.shift() : server.submits[0];
    server.flow = next ?? server.flow;
    return route.fulfill(json(server.flow));
  });
  await page.route(/\/v1\/flows\/[^/]+\/connections\/[^/?]+$/, (route) => {
    const url = route.request().url();
    server.starts.push(url);
    const connection = url.split('/').pop()!;
    return route.fulfill(redirectTo(`${PROVIDER}/authorize?connection=${connection}&state=st1`));
  });
  await page.route(`${PROVIDER}/**`, (route) => {
    const connection = new URL(route.request().url()).searchParams.get('connection') ?? 'con_google';
    const callback = `${ACCOUNT_URL}/v1/connections/${connection}/callback?code=abc&amp;state=st1`;
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><title>Provider</title><main><h1>Provider</h1><a href="${callback}">Approve</a></main></html>`,
    });
  });
  await page.route('**/v1/connections/*/callback**', (route) => {
    server.flow = server.afterCallback;
    return route.fulfill(redirectTo(`${ACCOUNT_URL}${server.returnPath}`));
  });
  return server;
}

/**
 * The UI path of a flow. The account app can add the client to the query (`client_id`),
 * thus the pattern accepts more parameters after the flow ID.
 */
function uiPath(route: string, flowId: string): RegExp {
  return new RegExp(`/${route}\\?flow=${flowId}(&|$)`);
}

/** Press Tab until the target has the focus. */
async function tabTo(page: Page, target: Locator, max = 20): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/** Wait until the page has the step heading, and expect that the heading has the focus. */
async function expectStepFocus(page: Page, name = 'Sign in'): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
}

const mockFlow = (flow: unknown) => async (page: Page) => {
  await mockServer(page, { flow });
};

const screens: GateScreen[] = [
  {
    name: 'identifier step with the group of providers',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(identifierWithProviders()),
    ready: async (page) => {
      await expect(page.locator('.oathid-providers a').first()).toBeVisible();
    },
  },
  {
    name: 'registration identifier step with a provider',
    path: `/registration?flow=${REGISTRATION_ID}`,
    mock: mockFlow(registrationWithProviders()),
    ready: async (page) => {
      await expect(page.locator('.oathid-providers a')).toBeVisible();
    },
  },
  {
    name: 'identifier step after the return with error.connection_failed',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(identifierWithProviders({ messages: [connectionFailed()] })),
    ready: async (page) => {
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'identifier step after the return with error.connection_account_exists',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(identifierWithProviders({ messages: [accountExists()], texts: [linkHint()] })),
    ready: async (page) => {
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'identifier step with error.connection_unavailable',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(identifierWithProviders({ fieldMessages: [connectionUnavailable()] })),
    ready: async (page) => {
      await expect(page.locator('input[aria-invalid="true"]')).toBeVisible();
    },
  },
  {
    name: 'connection step of the domain routing',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(connectionStep()),
    ready: async (page) => {
      await expect(page.locator('.oathid-providers a')).toBeVisible();
    },
  },
  {
    name: 'profile step with an error',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(profileStep(true)),
    ready: async (page) => {
      await expect(page.locator('input[aria-invalid="true"]')).toBeVisible();
    },
  },
  {
    name: 'link_connection step',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(linkConnectionStep()),
    ready: async (page) => {
      await expect(page.locator('button[value="link"]')).toBeVisible();
    },
  },
  {
    name: 'next step with success.connection_linked',
    path: `/sign-in?flow=${FLOW_ID}`,
    mock: mockFlow(linkedNextStep()),
    ready: async (page) => {
      await expect(page.locator('.oathid-message-success')).toBeVisible();
    },
  },
];

describeScreenGates('upstream providers', screens);

test.describe('upstream providers: keyboard focus', () => {
  for (const screen of screens) {
    test(`${screen.name}: each control shows the keyboard focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('the providers of the step identifier', () => {
  test('the redirect nodes are one group, and each link has the name of its provider', async ({ page }) => {
    await openScreen(page, screens[0]!);
    const group = page.getByRole('group');
    await expect(group).toHaveCount(1);
    await expect(group.getByRole('link')).toHaveCount(2);
    await expect(group.getByRole('link', { name: 'Continue with Google' })).toHaveAttribute('href', startUrl('con_google'));
    await expect(group.getByRole('link', { name: 'Continue with Acme Corp' })).toHaveAttribute('href', startUrl('con_acme'));
    /* The submit of the email address stays the primary action. */
    await expect(page.getByRole('button', { name: 'Email me a code' })).toHaveClass(/oathid-button-primary/);
  });

  test('a person signs in through a provider with the keyboard only', async ({ page }) => {
    const server = await mockServer(page, { flow: identifierWithProviders() });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await expectStepFocus(page);
    await tabTo(page, page.getByRole('link', { name: 'Continue with Google' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();
    expect(server.starts).toEqual([startUrl('con_google')]);
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(uiPath('sign-in', FLOW_ID));
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    await expectStepFocus(page);
    expect(server.bodies).toEqual([]);
  });

  test('a person registers through a provider with the keyboard only', async ({ page }) => {
    const server = await mockServer(page, {
      flow: registrationWithProviders(),
      afterCallback: { ...completed(), id: REGISTRATION_ID, type: 'registration' },
      returnPath: `/registration?flow=${REGISTRATION_ID}`,
    });
    await page.goto(`/registration?flow=${REGISTRATION_ID}`);
    await expectStepFocus(page, 'Register');
    await tabTo(page, page.getByRole('link', { name: 'Continue with GitHub' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(uiPath('registration', REGISTRATION_ID));
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    expect(server.starts).toEqual([startUrl('con_github', REGISTRATION_ID)]);
  });

  test('after a failure at the provider, the screen shows the message and the person tries again', async ({ page }) => {
    const server = await mockServer(page, {
      flow: identifierWithProviders(),
      afterCallback: identifierWithProviders({ messages: [connectionFailed()] }),
    });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await tabTo(page, page.getByRole('link', { name: 'Continue with Google' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(uiPath('sign-in', FLOW_ID));
    await expect(page.getByRole('alert')).toHaveText('The sign-in with Google did not complete. Try again or use a different method.');
    await expectStepFocus(page);
    /* The person tries again. This time the provider completes the sign-in. */
    server.afterCallback = completed();
    await tabTo(page, page.getByRole('link', { name: 'Continue with Google' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    expect(server.starts).toHaveLength(2);
  });

  test('error.connection_unavailable is a message of the identifier field', async ({ page }) => {
    await openScreen(page, screens[4]!);
    const field = page.getByLabel('Email address');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription('This app cannot open the sign-in of your organization.');
  });
});

test.describe('the step connection of the domain routing', () => {
  test('the submit of the email address opens the provider without a click (keyboard only)', async ({ page }) => {
    const server = await mockServer(page, { flow: identifierWithoutProviders(), submits: [connectionStep()] });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await expectStepFocus(page);
    await tabTo(page, page.getByLabel('Email address'));
    await page.keyboard.type('ada@acme.example');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();
    expect(server.bodies).toEqual([{ step: 'identifier', values: { identifier: 'ada@acme.example', method: 'email_code' } }]);
    expect(server.starts).toEqual([startUrl('con_acme')]);
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
  });

  test('after "Back" from the provider, the screen shows the step and waits for a click', async ({ page }) => {
    const server = await mockServer(page, { flow: identifierWithoutProviders(), submits: [connectionStep()] });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await tabTo(page, page.getByLabel('Email address'));
    await page.keyboard.type('ada@acme.example');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();
    expect(server.starts).toHaveLength(1);

    /* The browser button "Back". The flow is at the step connection. */
    await page.goBack();
    await page.waitForURL(uiPath('sign-in', FLOW_ID));
    await expect(page.getByText('Your organization uses Acme Corp for the sign-in.')).toBeVisible();
    const link = page.getByRole('group').getByRole('link', { name: 'Continue with Acme Corp' });
    await expect(link).toBeVisible();
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe('/sign-in');
    expect(server.starts).toHaveLength(1);

    /* The person selects the link with the keyboard. */
    await tabTo(page, link);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Provider' })).toBeVisible();
    expect(server.starts).toEqual([startUrl('con_acme'), startUrl('con_acme')]);
  });

  test('a read of the flow at the step connection does not open the provider', async ({ page }) => {
    const server = await mockServer(page, { flow: connectionStep() });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await expectStepFocus(page);
    await expect(page.getByRole('group').getByRole('link', { name: 'Continue with Acme Corp' })).toHaveClass(/oathid-redirect/);
    await page.waitForTimeout(500);
    expect(new URL(page.url()).pathname).toBe('/sign-in');
    expect(server.starts).toEqual([]);
  });

  test('a person uses a different email address with the keyboard only', async ({ page }) => {
    const server = await mockServer(page, { flow: connectionStep(), submits: [identifierWithoutProviders()] });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await expectStepFocus(page);
    await tabTo(page, page.getByRole('button', { name: 'Use a different email address' }));
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(server.bodies).toEqual([{ step: 'connection', values: { action: 'back' } }]);
    expect(server.starts).toEqual([]);
  });
});

test.describe('the step profile', () => {
  test('the inputs have the types and the labels of the server', async ({ page }) => {
    await openScreen(page, { name: 'profile', path: `/sign-in?flow=${FLOW_ID}`, mock: mockFlow(profileStep()) });
    await expect(page.getByText('Complete your profile to continue.')).toBeVisible();
    await expect(page.getByLabel('Full name')).toHaveAttribute('type', 'text');
    await expect(page.getByLabel('Work email')).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('Phone number')).toHaveAttribute('type', 'tel');
    await expect(page.getByLabel('I accept the terms of use')).toHaveAttribute('type', 'checkbox');
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveClass(/oathid-button-primary/);
  });

  test('after the return, a person completes the profile with the keyboard only', async ({ page }) => {
    const server = await mockServer(page, {
      flow: identifierWithProviders(),
      afterCallback: profileStep(),
      submits: [profileStep(true), completed()],
    });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await tabTo(page, page.getByRole('link', { name: 'Continue with Google' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(uiPath('sign-in', FLOW_ID));
    await expect(page.getByText('Complete your profile to continue.')).toBeVisible();
    await expectStepFocus(page);

    await pressTab(page);
    await expect(page.getByLabel('Full name')).toBeFocused();
    await page.keyboard.type('Ada Lovelace');
    await pressTab(page);
    await page.keyboard.type('ada');
    await pressTab(page);
    await page.keyboard.type('+442079460000');
    await pressTab(page);
    await expect(page.getByLabel('I accept the terms of use')).toBeFocused();
    await page.keyboard.press('Space');
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Continue' })).toBeFocused();
    await page.keyboard.press('Enter');

    /* The server refuses the work email: the field gets the focus and the message. */
    const email = page.getByLabel('Work email');
    await expect(email).toBeFocused();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveAccessibleDescription('The value is not correct.');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('ada@example.com');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    expect(server.bodies).toEqual([
      {
        step: 'profile',
        values: { 'traits.name': 'Ada Lovelace', 'traits.work_email': 'ada', 'traits.phone': '+442079460000', 'traits.terms': true, action: 'submit' },
      },
      {
        step: 'profile',
        values: { 'traits.name': 'Ada Lovelace', 'traits.work_email': 'ada@example.com', 'traits.phone': '+442079460000', 'traits.terms': true, action: 'submit' },
      },
    ]);
  });
});

test.describe('the step link_connection', () => {
  test('after error.connection_account_exists, a person signs in with a code and links the provider (keyboard only)', async ({ page }) => {
    const server = await mockServer(page, {
      flow: identifierWithProviders(),
      afterCallback: identifierWithProviders({ messages: [accountExists()], texts: [linkHint()] }),
      submits: [signInCode(), linkConnectionStep(), linkedNextStep(), completed()],
    });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await tabTo(page, page.getByRole('link', { name: 'Continue with Google' }));
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('link', { name: 'Approve' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(uiPath('sign-in', FLOW_ID));

    await expect(page.getByRole('alert')).toHaveText('An account with this email address exists. Sign in with a different method.');
    await expect(page.getByText('Sign in with your other method. Then you can link Google.')).toBeVisible();
    await expectStepFocus(page);

    /* The person signs in with the other method: an email code. */
    await tabTo(page, page.getByLabel('Email address'));
    await page.keyboard.type('ada@example.com');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Code')).toBeVisible();
    await tabTo(page, page.getByLabel('Code'));
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');

    /* The step link_connection. */
    await expect(page.getByText('Link the Google account ada@example.com to your account? Then you can sign in with Google.')).toBeVisible();
    await expectStepFocus(page);
    await tabTo(page, page.getByRole('button', { name: 'Link Google' }));
    await page.keyboard.press('Enter');

    /* The next step has the success message. */
    await expect(page.getByRole('status').filter({ hasText: 'Google is linked.' })).toBeVisible();
    await expectStepFocus(page);
    await tabTo(page, page.locator('button[value="skip"]'));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    expect(server.bodies).toEqual([
      { step: 'identifier', values: { identifier: 'ada@example.com', method: 'email_code' } },
      { step: 'code', values: { code: '123456' } },
      { step: 'link_connection', values: { action: 'link' } },
      { step: 'passkey_enroll', values: { action: 'skip' } },
    ]);
  });

  test('"Not now" sends only the action skip (keyboard only)', async ({ page }) => {
    const server = await mockServer(page, { flow: linkConnectionStep(), submits: [completed()] });
    await page.goto(`/sign-in?flow=${FLOW_ID}`);
    await expectStepFocus(page);
    await tabTo(page, page.getByRole('button', { name: 'Not now' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    expect(server.bodies).toEqual([{ step: 'link_connection', values: { action: 'skip' } }]);
  });
});
