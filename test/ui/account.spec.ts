import { expect, test, type Page, type Route } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { completed, passkeyEnroll, problem, registration, signInCode, signInIdentifier, verification } from './flow-fixtures';
import { hasWebAuthnApi } from './webauthn';

type Handler = (route: Route) => Promise<void> | void;

const json = (body: unknown, status = 200, contentType = 'application/json') => ({
  status,
  contentType,
  body: JSON.stringify(body),
});

/* Mock the Flow API. Each test gives the handlers for the flow paths. */
async function mockApi(page: Page, handlers: { get?: Handler; submit?: Handler; start?: Handler; theme?: Handler } = {}) {
  await page.route('**/v1/theme**', handlers.theme ?? ((route) => route.fulfill(json({ tokens: {} }))));
  await page.route('**/v1/flows', handlers.start ?? ((route) => route.fulfill(json(signInIdentifier(), 201))));
  await page.route('**/v1/flows/*/submit', handlers.submit ?? ((route) => route.fulfill(json(signInCode()))));
  await page.route(/\/v1\/flows\/[^/]+$/, handlers.get ?? ((route) => route.fulfill(json(signInIdentifier()))));
}

test.describe('sign-in screen', () => {
  test('the identifier step has no axe violations and full keyboard access', async ({ page }) => {
    await mockApi(page);
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'username webauthn');
    await expect(page).toHaveTitle('Sign in');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a submit sends the step, the values and the CSRF header', async ({ page }) => {
    let body: unknown;
    let csrf: string | null = null;
    await mockApi(page, {
      submit: async (route) => {
        body = route.request().postDataJSON();
        csrf = await route.request().headerValue('x-oathid-csrf');
        await route.fulfill(json(signInCode()));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByLabel('Code')).toBeVisible();
    expect(body).toEqual({ step: 'identifier', values: { identifier: 'ada@example.com', method: 'email_code' } });
    expect(csrf).toBe('Y3NyZi1zaWduaW4');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.getByLabel('Code')).toHaveAttribute('autocomplete', 'one-time-code');
    await expect(page.getByLabel('Code')).toHaveAttribute('inputmode', 'numeric');
  });

  test('the code step with an error has no axe violations, and the field gets the focus', async ({ page }) => {
    let calls = 0;
    await mockApi(page, {
      get: (route) => route.fulfill(json(signInCode())),
      submit: (route) => {
        calls++;
        return route.fulfill(json(signInCode(true), 400));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Code').fill('000000');
    await page.getByLabel('Code').press('Enter');
    await expect(page.getByText('The code is not correct.')).toBeVisible();
    expect(calls).toBe(1);
    const code = page.getByLabel('Code');
    await expect(code).toHaveAttribute('aria-invalid', 'true');
    await expect(code).toBeFocused();
    await expect(code).toHaveAccessibleDescription('The code is not correct.');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('in the code step, Enter sends the code and the resend button sends only its action', async ({ page }) => {
    const bodies: unknown[] = [];
    await mockApi(page, {
      get: (route) => route.fulfill(json(signInCode())),
      submit: (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(json(signInCode()));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    const buttons = page.locator('form button[type="submit"]');
    await expect(buttons.first()).toHaveText('Continue');
    await expect(buttons.nth(1)).toHaveText('Send a new code');
    await page.getByLabel('Code').fill('123456');
    await page.getByLabel('Code').press('Enter');
    await expect.poll(() => bodies.length).toBe(1);
    await page.getByRole('button', { name: 'Send a new code' }).click();
    await expect.poll(() => bodies.length).toBe(2);
    await page.getByLabel('Code').fill('654321');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect.poll(() => bodies.length).toBe(3);
    expect(bodies).toEqual([
      { step: 'code', values: { code: '123456' } },
      { step: 'code', values: { action: 'resend' } },
      { step: 'code', values: { code: '654321' } },
    ]);
  });

  test('in the code step with a server submit button, Enter sends the code with that button', async ({ page }) => {
    const step = signInCode();
    step.step.nodes.splice(2, 0, {
      type: 'button',
      name: 'action',
      value: 'submit',
      label: { key: 'button.continue', text: 'Continue' },
      messages: [],
    } as never);
    const bodies: unknown[] = [];
    await mockApi(page, {
      get: (route) => route.fulfill(json(step)),
      submit: (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(json(step));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(1);
    await page.getByLabel('Code').fill('123456');
    await page.getByLabel('Code').press('Enter');
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toEqual({ step: 'code', values: { code: '123456', action: 'submit' } });
    await expectNoAxeViolations(page);
  });

  /* The problem of the server for a lock of email codes (code email_code_locked). */
  const lockedTitle =
    'Too many incorrect codes for this email address. Sign in with a passkey, or try again after some time.';
  const locked = () => ({ ...problem('email_code_locked', 429), title: lockedTitle });
  /* A browser without the WebAuthn API shows a text of the UI that does not tell the person to use a passkey. */
  const lockedNoPasskey = 'Too many incorrect codes for this email address. Try again after some time, or recover your account.';

  test('a lock of email codes in the code step offers a passkey sign-in in a new flow', async ({ page }) => {
    let starts = 0;
    await mockApi(page, {
      get: (route) => route.fulfill(json(signInCode())),
      submit: (route) =>
        route.fulfill({
          ...json(locked(), 429, 'application/problem+json'),
          headers: { 'Retry-After': '900' },
        }),
      start: (route) => {
        starts++;
        return route.fulfill(json(signInIdentifier(), 201));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Code').fill('000000');
    await page.getByLabel('Code').press('Enter');
    const webAuthn = await hasWebAuthnApi(page);
    const message = webAuthn ? lockedTitle : lockedNoPasskey;
    await expect(page.getByRole('alert')).toHaveText(message);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    const passkey = page.getByRole('button', { name: 'Sign in with a passkey' });
    if (!webAuthn) {
      /* A browser without the WebAuthn API shows no passkey button, thus no new flow starts. */
      await expect(passkey).toHaveCount(0);
      expect(starts).toBe(0);
      return;
    }
    await passkey.click();
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(starts).toBe(1);
    await expect(page.getByRole('alert')).toHaveText(message);
    await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test('a lock of email codes in the identifier step keeps the passkey sign-in of the step', async ({ page }) => {
    await mockApi(page, {
      submit: (route) => route.fulfill(json(locked(), 429, 'application/problem+json')),
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Email me a code' }).click();
    const webAuthn = await hasWebAuthnApi(page);
    /* A browser without the WebAuthn API shows no passkey button, and no text tells the person to use a passkey. */
    await expect(page.getByRole('alert')).toHaveText(webAuthn ? lockedTitle : lockedNoPasskey);
    await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toHaveCount(webAuthn ? 1 : 0);
    await expectNoAxeViolations(page);
  });

  test('a rate limit shows a message with the wait time', async ({ page }) => {
    await mockApi(page, {
      submit: (route) =>
        route.fulfill({ ...json(problem('rate_limited', 429), 429, 'application/problem+json'), headers: { 'Retry-After': '30' } }),
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByRole('alert')).toHaveText('Too many attempts. Wait 30 seconds, then try again.');
    await expectNoAxeViolations(page);
  });

  test('an expired flow shows a next action', async ({ page }) => {
    await mockApi(page, {
      get: (route) => route.fulfill(json(problem('flow_expired', 410), 410, 'application/problem+json')),
    });
    await page.goto('/sign-in?flow=flw_old&client_id=cli_sample');
    await expect(page.getByRole('alert')).toHaveText('This page expired. Start again.');
    await expect(page.getByText('4bf92f3577b34da6a3ce929d0e0e4736')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    await page.getByRole('button', { name: 'Start again' }).click();
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page).toHaveURL(/flow=flw_signin/);
  });

  test('without a flow ID, the app starts a flow and puts its ID in the URL', async ({ page }) => {
    let startBody: unknown;
    let starts = 0;
    await mockApi(page, {
      start: (route) => {
        starts++;
        startBody = route.request().postDataJSON();
        return route.fulfill(json(signInIdentifier(), 201));
      },
    });
    await page.goto('/sign-in?client_id=cli_sample');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page).toHaveURL(/flow=flw_signin/);
    expect(startBody).toEqual({ type: 'sign_in', client_id: 'cli_sample', mode: 'browser' });
    expect(starts).toBe(1);
  });

  test('without a flow ID and a client ID, the screen gives a next action and starts no flow', async ({ page }) => {
    let starts = 0;
    await mockApi(page, {
      start: (route) => {
        starts++;
        return route.fulfill(json(signInIdentifier(), 201));
      },
    });
    await page.goto('/error?code=x');
    await page.goto('/sign-in');
    await expect(page.getByRole('alert')).toHaveText('The link is not complete. Go back to the app and try again.');
    await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
    expect(starts).toBe(0);
    await expectNoAxeViolations(page);
  });

  test('a loaded flow puts its client ID in the URL', async ({ page }) => {
    await mockApi(page);
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page).toHaveURL(/client_id=cli_sample/);
  });

  test('a completed flow shows the result', async ({ page }) => {
    await mockApi(page, { get: (route) => route.fulfill(json(completed())) });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('status').filter({ hasText: 'You are signed in.' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('in the light mode, the color tokens of the built-in theme apply with no axe violations', async ({ page }) => {
    await mockApi(page, {
      theme: (route) =>
        route.fulfill(json({ id: 'default', tokens: { 'color-primary': '#0b5fff', 'color-background': '#ffffff', 'color-text': '#111827', radius: '8px' } })),
    });
    await page.goto('/sign-in?flow=flw_signin');
    await expect.poll(() => page.locator('oathid-sign-in').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-color-primary'))).toBe('#0b5fff');
    await expectNoAxeViolations(page);
  });

  test('the theme tokens become CSS custom properties', async ({ page }) => {
    await mockApi(page, {
      theme: (route) =>
        route.fulfill(
          json({ id: 'default', tokens: { 'color-primary': '#0f5132' }, texts: { en: { 'title.sign_in': 'Welcome' } } }),
        ),
    });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome' })).toBeVisible();
    const value = await page.locator('oathid-sign-in').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-color-primary'));
    expect(value).toBe('#0f5132');
    await expectNoAxeViolations(page);
  });
});

test.describe('passkey enrollment step', () => {
  test('has no axe violations, full keyboard access, and skip sends only its action', async ({ page }) => {
    let body: unknown;
    await mockApi(page, {
      get: (route) => route.fulfill(json(passkeyEnroll())),
      submit: (route) => {
        body = route.request().postDataJSON();
        return route.fulfill(json(completed()));
      },
    });
    await page.goto('/sign-in?flow=flw_signin');
    const add = page.getByRole('button', { name: 'Add a passkey' });
    const webAuthn = await hasWebAuthnApi(page);
    if (webAuthn) {
      await expect(add).toHaveClass(/oathid-button-primary/);
    } else {
      /* A browser without the WebAuthn API shows no passkey button. Skip becomes "Continue" (account.no-webauthn.spec.ts). */
      await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible();
      await expect(add).toHaveCount(0);
    }
    await expect(page.locator('form button[type="submit"]')).toHaveCount(1);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    await page.getByRole('button', { name: webAuthn ? 'Not now' : 'Continue' }).click();
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(body).toEqual({ step: 'passkey_enroll', values: { action: 'skip' } });
  });
});

test.describe('registration screen', () => {
  test('has no axe violations and full keyboard access', async ({ page }) => {
    await mockApi(page, { get: (route) => route.fulfill(json(registration())) });
    await page.goto('/registration?flow=flw_reg');
    await expect(page.getByRole('heading', { level: 1, name: 'Register' })).toBeVisible();
    await expect(page.getByLabel('I accept the terms of use.')).toBeVisible();
    const add = page.getByRole('button', { name: 'Add a passkey' });
    /* A browser without the WebAuthn API shows no passkey button. */
    await ((await hasWebAuthnApi(page)) ? expect(add).toBeVisible() : expect(add).toHaveCount(0));
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a submit sends the checkbox as a boolean and the hidden value', async ({ page }) => {
    let body: { values?: Record<string, unknown> } = {};
    await mockApi(page, {
      get: (route) => route.fulfill(json(registration())),
      submit: (route) => {
        body = route.request().postDataJSON();
        return route.fulfill(json(verification()));
      },
    });
    await page.goto('/registration?flow=flw_reg');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('I accept the terms of use.').check();
    await page.getByRole('button', { name: 'Email me a code' }).click();
    await expect(page.getByLabel('Code')).toBeVisible();
    expect(body.values).toEqual({
      'traits.email': 'ada@example.com',
      'traits.name': '',
      consent: true,
      csrf_hint: 'x1',
      method: 'email_code',
    });
  });
});

test.describe('verification screen', () => {
  test('has no axe violations and full keyboard access', async ({ page }) => {
    await mockApi(page, { get: (route) => route.fulfill(json(verification())) });
    await page.goto('/verification?flow=flw_ver');
    await expect(page.getByRole('heading', { level: 1, name: 'Verification' })).toBeVisible();
    await expect(page.getByText('Type the code from the email.')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });
});

test.describe('error screen', () => {
  test('a known code has no axe violations and full keyboard access', async ({ page }) => {
    await page.goto('/error?code=flow_expired&trace_id=4bf92f3577b34da6a3ce929d0e0e4736');
    await expect(page.getByRole('heading', { level: 1, name: 'An error occurred' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText('This page expired. Start again.');
    await expect(page.getByRole('link', { name: 'Start again' })).toHaveAttribute('href', /\/sign-in$/);
    await expect(page).toHaveTitle('An error occurred');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('an unknown code shows the description of the server', async ({ page }) => {
    await page.goto('/error?error=invalid_request&error_description=The%20request%20is%20not%20correct.');
    await expect(page.getByRole('alert')).toHaveText('The request is not correct.');
    await expectNoAxeViolations(page);
  });

  test('an unknown path shows the error screen', async ({ page }) => {
    await page.goto('/no-such-page');
    await expect(page.getByRole('heading', { level: 1, name: 'An error occurred' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('the root path goes to the sign-in screen', async ({ page }) => {
    await mockApi(page);
    await page.goto('/?flow=flw_signin');
    await expect(page).toHaveURL(/\/sign-in\?flow=flw_signin(&|$)/);
    await expect(page.getByLabel('Email address')).toBeVisible();
  });
});

test.describe('small screens', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  for (const [path, fixture] of [
    ['/sign-in?flow=flw_signin', signInIdentifier()],
    ['/registration?flow=flw_reg', registration()],
    ['/verification?flow=flw_ver', verification()],
  ] as const) {
    test(`${path.split('?')[0]} has no horizontal scroll at 320 px and no axe violations`, async ({ page }) => {
      await mockApi(page, { get: (route) => route.fulfill(json(fixture)) });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('form')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await expectNoAxeViolations(page);
    });
  }
});

test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' });

  for (const [path, fixture] of [
    ['/sign-in?flow=flw_signin', signInIdentifier()],
    ['/sign-in?flow=flw_signin', signInCode(true)],
    ['/sign-in?flow=flw_signin', passkeyEnroll()],
    ['/registration?flow=flw_reg', registration()],
    ['/verification?flow=flw_ver', verification()],
    ['/sign-in?flow=flw_signin', completed()],
  ] as const) {
    test(`${path.split('?')[0]} step ${(fixture.step as { name?: string } | null)?.name ?? fixture.state} has no axe violations`, async ({ page }) => {
      await mockApi(page, { get: (route) => route.fulfill(json(fixture)) });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('.oathid-card')).toBeVisible();
      const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(background).toBe('rgb(17, 24, 39)');
      await expectNoAxeViolations(page);
    });
  }

  test('the light color tokens of the built-in theme of the server do not apply in the dark mode', async ({ page }) => {
    /* The built-in theme of the server (release 0.1) has light colors only. */
    const builtin = {
      id: 'default',
      name: 'Default',
      tokens: { 'color-primary': '#0b5fff', 'color-background': '#ffffff', 'color-text': '#111827', 'font-family': 'system-ui, sans-serif', radius: '8px' },
      legal_links: [],
      languages: ['en'],
      texts: {},
    };
    for (const fixture of [signInIdentifier(), signInCode(true), registration(), verification()]) {
      await page.unrouteAll();
      await mockApi(page, { get: (route) => route.fulfill(json(fixture)), theme: (route) => route.fulfill(json(builtin)) });
      await page.goto('/sign-in?flow=flw_signin');
      await expect(page.locator('form')).toBeVisible();
      await expect.poll(() => page.locator('oathid-sign-in').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-radius'))).toBe('8px');
      expect(await page.locator('oathid-sign-in').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-color-text'))).toBe('');
      await expectNoAxeViolations(page);
    }
  });

  test('the error screen has no axe violations and full keyboard access', async ({ page }) => {
    await page.goto('/error?code=flow_expired&trace_id=4bf92f3577b34da6a3ce929d0e0e4736');
    await expect(page.getByRole('alert')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });
});

test('the account app gives its version in the html element', async ({ page }) => {
  await page.goto('/error?code=x');
  await expect(page.locator('html')).toHaveAttribute('data-oathid-version', /^\d+\.\d+\.\d+/);
});
