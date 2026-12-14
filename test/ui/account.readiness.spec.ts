import { expect, test, type Page, type Route } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { emulateForcedColors, pressTab } from './browsers';
import { completed, passkeyEnroll, problem, registration, signInCode, signInIdentifier, verification } from './flow-fixtures';
import { expectAllTextTransformed, expectNoHorizontalOverflow } from './i18n';
import { ACCOUNT_URL } from './servers';
import { hasWebAuthnApi } from './webauthn';

/* The gates of record 0020 for the account app: pseudo-locales, forced colors, keyboard-only flows. */

const json = (body: unknown, status = 200, contentType = 'application/json') => ({
  status,
  contentType,
  body: JSON.stringify(body),
});

type Handler = (route: Route) => Promise<void> | void;

async function mockFlow(page: Page, flow: unknown, submit?: Handler, start?: Handler) {
  await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
  await page.route('**/v1/flows', start ?? ((route) => route.fulfill(json(signInIdentifier(), 201))));
  await page.route('**/v1/flows/*/submit', submit ?? ((route) => route.fulfill(json(flow))));
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(flow)));
}

const SCREENS: Array<{ name: string; path: string; flow?: unknown; get?: Handler }> = [
  { name: 'sign-in identifier step', path: '/sign-in?flow=flw_signin', flow: signInIdentifier() },
  { name: 'sign-in code step with an error', path: '/sign-in?flow=flw_signin', flow: signInCode(true) },
  { name: 'passkey enrollment step', path: '/sign-in?flow=flw_signin', flow: passkeyEnroll() },
  { name: 'registration', path: '/registration?flow=flw_reg', flow: registration() },
  { name: 'verification', path: '/verification?flow=flw_ver', flow: verification() },
  { name: 'completed flow', path: '/sign-in?flow=flw_signin', flow: completed() },
  { name: 'expired flow', path: '/sign-in?flow=flw_old&client_id=cli_sample', flow: problem('flow_expired', 410) },
  { name: 'error screen', path: '/error?code=flow_expired&trace_id=4bf92f3577b34da6a3ce929d0e0e4736' },
  { name: 'error screen of an unknown code', path: '/error?code=no_such_code' },
];

async function open(page: Page, screen: (typeof SCREENS)[number], locale?: string) {
  if (screen.flow) {
    const isProblem = (screen.flow as { status?: number }).status === 410;
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route(/\/v1\/flows\/[^/]+$/, (route) =>
      route.fulfill(isProblem ? json(screen.flow, 410, 'application/problem+json') : json(screen.flow)),
    );
  }
  const separator = screen.path.includes('?') ? '&' : '?';
  await page.goto(locale ? `${screen.path}${separator}locale=${locale}` : screen.path);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('[role="status"]:has-text("loads")')).toHaveCount(0);
  await expect(page.locator('.oathid-card').first()).toBeVisible();
}

test.describe('pseudo-locale en-XA', () => {
  for (const screen of SCREENS) {
    test(`${screen.name}: each text is transformed`, async ({ page }) => {
      await open(page, screen, 'en-XA');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
      await expectAllTextTransformed(page);
    });
  }
});

test.describe('pseudo-locale ar-XB', () => {
  for (const screen of SCREENS) {
    test(`${screen.name}: right to left, no horizontal overflow, no axe violations`, async ({ page }) => {
      await open(page, screen, 'ar-XB');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
    });
  }

  test('sign-in at 320 px: no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, SCREENS[0]!, 'ar-XB');
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('forced-colors mode', () => {
  for (const screen of SCREENS) {
    test(`${screen.name}: no axe violations`, async ({ page }) => {
      await emulateForcedColors(page);
      await open(page, screen);
      await expectNoAxeViolations(page);
    });
  }

  test('the sign-in step keeps visible focus indicators', async ({ page }) => {
    await emulateForcedColors(page);
    await open(page, SCREENS[0]!);
    await expectKeyboardFocusVisible(page);
  });
});

test.describe('reduced motion and zoom', () => {
  test('the sign-in step at 400% zoom (320 CSS px) has no horizontal overflow', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 256 });
    await open(page, SCREENS[0]!);
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
  });
});

test.describe('the error screen gives a reference for support', () => {
  test('it shows "Reference: <trace ID>"', async ({ page }) => {
    await page.goto('/error?code=flow_expired&trace_id=4bf92f3577b34da6a3ce929d0e0e4736');
    await expect(page.getByText('Reference: 4bf92f3577b34da6a3ce929d0e0e4736')).toBeVisible();
  });

  test('a failed submit shows the reference of the problem', async ({ page }) => {
    await mockFlow(page, signInIdentifier(), (route) =>
      route.fulfill(json({ ...problem('internal', 500), trace_id: 'abc123' }, 500, 'application/problem+json')),
    );
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('Email address').press('Enter');
    await expect(page.getByText('Reference: abc123')).toBeVisible();
  });
});

test.describe('the logo', () => {
  test('the screens show the OathID lockup, and the dark mode uses the reverse lockup', async ({ page }) => {
    await mockFlow(page, signInIdentifier());
    await page.goto('/sign-in?flow=flw_signin');
    const logo = page.getByRole('img', { name: 'OathID' });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute('src', /\/oathid-lockup\.svg$/);
    await expect(page.locator('picture source')).toHaveAttribute('srcset', /\/oathid-lockup-reverse\.svg$/);
    expect(await logo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(() => logo.evaluate((img) => (img as HTMLImageElement).currentSrc)).toContain('/oathid-lockup-reverse.svg');
  });

  test('the logo of the theme of the tenant replaces the lockup', async ({ page }) => {
    await mockFlow(page, signInIdentifier());
    await page.unroute('**/v1/theme**');
    await page.route('**/v1/theme**', (route) =>
      route.fulfill(json({ id: 't1', name: 'Acme', tokens: {}, logo_url: `${ACCOUNT_URL}/favicon-32.png` })),
    );
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('img', { name: 'Acme' })).toHaveAttribute('src', `${ACCOUNT_URL}/favicon-32.png`);
    await expect(page.getByRole('img', { name: 'OathID' })).toHaveCount(0);
  });

  test('the page has the favicons', async ({ page }) => {
    await page.goto('/error?code=x');
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
    expect((await page.request.get('/apple-touch-icon.png')).status()).toBe(200);
    await expect(page.getByRole('img', { name: 'OathID' })).toBeVisible();
  });
});

test.describe('the locale of the flow', () => {
  test('sets lang and dir of the page and of the screen', async ({ page }) => {
    await mockFlow(page, { ...signInIdentifier(), locale: 'de' });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('oathid-sign-in')).toHaveAttribute('lang', 'de');
    await expect(page.locator('oathid-sign-in')).toHaveAttribute('dir', 'ltr');
  });

  test('a new flow sends ?locale= in the start request, and the page uses the locale of the server', async ({ page }) => {
    let startBody: Record<string, unknown> = {};
    await mockFlow(page, { ...signInIdentifier(), locale: 'de' }, undefined, (route) => {
      startBody = route.request().postDataJSON();
      return route.fulfill(json({ ...signInIdentifier(), locale: 'de' }, 201));
    });
    await page.goto('/sign-in?client_id=cli_sample&locale=fr');
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(startBody.locale).toBe('fr');
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(page.locator('oathid-sign-in')).toHaveAttribute('lang', 'de');
  });

  test('for an existing flow, the page ignores ?locale= and uses the locale of the flow', async ({ page }) => {
    await mockFlow(page, { ...signInIdentifier(), locale: 'de' });
    await page.goto('/sign-in?flow=flw_signin&locale=fr');
    await expect(page.getByLabel('Email address')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  });

  test('a test-only pseudo-locale stays, also when the server gives a different locale', async ({ page }) => {
    let startBody: Record<string, unknown> = {};
    await mockFlow(page, { ...signInIdentifier(), locale: 'en' }, undefined, (route) => {
      startBody = route.request().postDataJSON();
      return route.fulfill(json({ ...signInIdentifier(), locale: 'en' }, 201));
    });
    await page.goto('/sign-in?client_id=cli_sample&locale=en-XA');
    await expect(page.locator('h1')).toBeVisible();
    expect(startBody.locale).toBe('en-XA');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
    await expectAllTextTransformed(page);
  });
});

test.describe('the flow requests carry a W3C traceparent', () => {
  test('all requests of one flow use one trace ID', async ({ page }) => {
    const traces: string[] = [];
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route(/\/v1\/flows\/[^/]+(\/submit)?$/, async (route) => {
      traces.push((await route.request().headerValue('traceparent')) ?? '');
      await route.fulfill(json(route.request().method() === 'POST' ? signInCode() : signInIdentifier()));
    });
    await page.goto('/sign-in?flow=flw_signin');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByLabel('Email address').press('Enter');
    await expect(page.getByLabel('Code')).toBeVisible();
    expect(traces).toHaveLength(2);
    const ids = traces.map((t) => /^00-([0-9a-f]{32})-[0-9a-f]{16}-01$/.exec(t)?.[1]);
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
  });
});

/* Keyboard-only flows: Tab, type, Space and Enter. No mouse. */
test.describe('keyboard only', () => {
  async function tabTo(page: Page, name: RegExp, max = 15) {
    for (let i = 0; i < max; i++) {
      await pressTab(page);
      const label = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return '';
        const id = el.getAttribute('id');
        const label = id ? document.querySelector(`label[for="${id}"]`)?.textContent : '';
        return `${label ?? ''} ${el.textContent ?? ''}`.trim();
      });
      if (name.test(label)) {
        return;
      }
    }
    throw new Error(`The Tab key did not reach ${name}`);
  }

  test('sign_in: email code, then a session', async ({ page }) => {
    const bodies: Array<{ step: string; values: Record<string, unknown> }> = [];
    const responses = [signInCode(), completed()];
    await mockFlow(page, signInIdentifier(), (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill(json(responses.shift()));
    });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, /Email address/);
    await page.keyboard.type('ada@example.com');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Code')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await tabTo(page, /^Code/);
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'identifier', values: { identifier: 'ada@example.com', method: 'email_code' } },
      { step: 'code', values: { code: '123456' } },
    ]);
  });

  test('registration: profile, code, then skip the passkey', async ({ page }) => {
    const bodies: Array<{ step: string; values: Record<string, unknown> }> = [];
    const responses = [signInCode(), passkeyEnroll(), completed()];
    await mockFlow(page, registration(), (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill(json(responses.shift()));
    });
    await page.goto('/registration?flow=flw_reg');
    await tabTo(page, /Email address/);
    await page.keyboard.type('ada@example.com');
    await tabTo(page, /I accept the terms/);
    await page.keyboard.press('Space');
    await tabTo(page, /Email me a code/);
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Code')).toBeVisible();
    await tabTo(page, /^Code/);
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    /* A browser without the WebAuthn API shows "Continue" in place of "Not now" (account.no-webauthn.spec.ts). */
    const skip = page.locator('button[value="skip"]');
    await expect(skip).toBeVisible();
    await tabTo(page, (await hasWebAuthnApi(page)) ? /Not now/ : /Continue/);
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies.map((b) => b.step)).toEqual(['profile', 'code', 'passkey_enroll']);
    expect(bodies[0]!.values).toMatchObject({ 'traits.email': 'ada@example.com', consent: true, method: 'email_code' });
    expect(bodies[2]!.values).toEqual({ action: 'skip' });
  });

  test('verification: the code, then the result', async ({ page }) => {
    const bodies: Array<{ step: string; values: Record<string, unknown> }> = [];
    await mockFlow(page, verification(), (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill(json({ id: 'flw_ver', type: 'verification', state: 'completed', step: null, result: { type: 'redirect', redirect_to: null } }));
    });
    await page.goto('/verification?flow=flw_ver');
    await tabTo(page, /^Code/);
    await page.keyboard.type('654321');
    await page.keyboard.press('Enter');
    await expect(page.getByText('The step is complete.')).toBeVisible();
    expect(bodies).toEqual([{ step: 'code', values: { code: '654321', action: 'submit' } }]);
  });
});
