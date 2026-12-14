import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import {
  RECOVERY_CODES,
  TOTP_SECRET,
  recoveryCodeEntry,
  recoveryCodes,
  secondFactor,
  settingsTotpEnroll,
  stepUp,
  stepUpUnavailable,
  totpEnroll,
} from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/* The screens of TOTP, the recovery codes, the second factors and step-up (oathid/sdk-node#8). */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Body = { step?: string; values?: Record<string, any> };

/**
 * Mock the Flow API. GET returns the first flow. Each submit records its body and returns
 * the next flow of `next`. A start request (POST /v1/flows) returns the first flow too.
 */
function mockFlows(first: unknown, next: unknown[] = [], bodies: Body[] = [], starts: unknown[] = []) {
  return async (page: Page) => {
    const queue = [...next];
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route('**/v1/flows', (route) => {
      starts.push(route.request().postDataJSON());
      return route.fulfill(json(first, 201));
    });
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(first)));
    await page.route('**/v1/flows/*/submit', (route) => {
      bodies.push(route.request().postDataJSON());
      return route.fulfill(json(queue.shift() ?? first));
    });
  };
}

const done = (id: string, type: string, result: Record<string, unknown> = { type: 'session', redirect_to: null }) => ({
  id,
  type,
  state: 'completed',
  step: null,
  result,
});

/** Press Tab until the locator has the focus. Fail if it does not get the focus. */
async function tabTo(page: Page, target: Locator, maxTabs = 15): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

const imageReady = async (page: Page) => {
  await expect(page.locator('.oathid-image img')).toBeVisible();
};

const screens = {
  totpSettings: {
    name: 'TOTP enrollment in a settings flow',
    path: '/sign-in?flow=flw_settings',
    mock: mockFlows(settingsTotpEnroll()),
    ready: imageReady,
  },
  totpSignIn: {
    name: 'TOTP enrollment in a sign_in flow',
    path: '/sign-in?flow=flw_totp',
    mock: mockFlows(totpEnroll()),
    ready: imageReady,
  },
  recoveryCodes: {
    name: 'recovery codes',
    path: '/sign-in?flow=flw_settings',
    mock: mockFlows(recoveryCodes()),
    ready: async (page) => {
      await expect(page.locator('ul.oathid-values li')).toHaveCount(RECOVERY_CODES.length);
    },
  },
  secondFactor: {
    name: 'second factor at sign-in',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(secondFactor()),
    ready: async (page) => {
      await expect(page.locator('input[name="totp_code"]')).toBeVisible();
    },
  },
  recoveryCodeEntry: {
    name: 'recovery code entry',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(recoveryCodeEntry()),
    ready: async (page) => {
      await expect(page.locator('input[name="recovery_code"]')).toBeVisible();
    },
  },
  stepUp: {
    name: 'step-up',
    path: '/step-up?flow=flw_stepup',
    mock: mockFlows(stepUp()),
    ready: async (page) => {
      await expect(page.locator('button[data-passkey="passkey"]')).toBeVisible();
    },
  },
  stepUpUnavailable: {
    name: 'step-up without a method for the level',
    path: '/step-up?flow=flw_stepup',
    mock: mockFlows(stepUpUnavailable()),
    ready: async (page) => {
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
} satisfies Record<string, GateScreen>;

describeScreenGates('second factors, recovery codes and step-up', Object.values(screens));

test.describe('keyboard access of each new screen', () => {
  for (const screen of Object.values(screens)) {
    test(`${screen.name}: each control gets a visible focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('TOTP enrollment and recovery codes', () => {
  test('a person enrolls TOTP in the settings flow and saves the recovery codes with the keyboard only', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.totpSettings,
      mock: mockFlows(settingsTotpEnroll(), [recoveryCodes(), done('flw_settings', 'settings', { type: 'redirect', redirect_to: null })], bodies),
    });
    await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeFocused();
    await expect(page.getByRole('img', { name: 'QR code with the key for the authenticator app' })).toBeVisible();

    /* Tab to Copy, Enter, Tab to the code, type, Enter. */
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Copy', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The text is copied.' })).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(TOTP_SECRET);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Code from the authenticator app')).toBeFocused();
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');

    /* The recovery codes: the focus goes to the heading, the codes show one time. */
    await expect(page.locator('ul.oathid-values li')).toHaveText(RECOVERY_CODES);
    await expect(page.locator('ul.oathid-values')).toHaveAttribute('translate', 'no');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Copy all' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The text is copied.' })).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(RECOVERY_CODES.join('\n'));
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'I saved the codes' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByText('The step is complete.')).toBeVisible();

    expect(bodies).toEqual([
      { step: 'totp_enroll', values: { totp_code: '123456', action: 'submit' } },
      { step: 'recovery_codes', values: { action: 'done' } },
    ]);

    /* The UI keeps the codes nowhere: not in the page, the URL, the storage or the history state. */
    const kept = await page.evaluate(() => ({
      html: document.documentElement.outerHTML,
      url: location.href,
      storage: JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
      state: JSON.stringify(history.state) ?? '',
    }));
    for (const code of RECOVERY_CODES) {
      expect(kept.html).not.toContain(code);
      expect(kept.url).not.toContain(code);
      expect(kept.storage).not.toContain(code);
      expect(kept.state).not.toContain(code);
    }
  });

  test('Cancel in the TOTP enrollment sends only the cancel action', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.totpSettings, mock: mockFlows(settingsTotpEnroll(), [done('flw_settings', 'settings', { type: 'redirect', redirect_to: null })], bodies) });
    await tabTo(page, page.getByRole('button', { name: 'Cancel' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('The step is complete.')).toBeVisible();
    expect(bodies).toEqual([{ step: 'totp_enroll', values: { action: 'cancel' } }]);
  });

  test('a person enrolls TOTP in a sign_in flow with the keyboard only', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.totpSignIn, mock: mockFlows(totpEnroll(), [done('flw_totp', 'sign_in')], bodies) });
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeFocused();
    await tabTo(page, page.getByLabel('Code from the authenticator app'));
    await page.keyboard.type('654321');
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([{ step: 'totp_enroll', values: { totp_code: '654321', action: 'submit' } }]);
  });
});

test.describe('second factor at sign-in', () => {
  for (const groups of [true, false]) {
    test(`the TOTP submit is the primary action and the first submit button (${groups ? 'with' : 'without'} groups)`, async ({ page }) => {
      await openScreen(page, { ...screens.secondFactor, mock: mockFlows(secondFactor({ groups })) });
      const buttons = page.locator('form button');
      await expect(buttons).toHaveText(['Use a passkey or a security key', 'Continue', 'Use a recovery code']);
      await expect(buttons.nth(0)).toHaveClass(/oathid-button-secondary/);
      await expect(buttons.nth(1)).toHaveClass(/oathid-button-primary/);
      await expect(buttons.nth(2)).toHaveClass(/oathid-button-secondary/);
      await expect(page.locator('form button[type="submit"]').first()).toHaveAttribute('value', 'totp');
      const field = page.getByLabel('Code from the authenticator app');
      await expect(field).toHaveAttribute('autocomplete', 'one-time-code');
      await expect(field).toHaveAttribute('inputmode', 'numeric');
    });

    test(`a person signs in with a TOTP code with the keyboard only (${groups ? 'with' : 'without'} groups)`, async ({ page }) => {
      const bodies: Body[] = [];
      await openScreen(page, { ...screens.secondFactor, mock: mockFlows(secondFactor({ groups }), [done('flw_signin', 'sign_in')], bodies) });
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
      await tabTo(page, page.getByLabel('Code from the authenticator app'));
      await page.keyboard.type('123456');
      await page.keyboard.press('Enter');
      await expect(page.getByText('You are signed in.')).toBeVisible();
      expect(bodies).toEqual([{ step: 'second_factor', values: { totp_code: '123456', method: 'totp' } }]);
    });
  }

  test('a person signs in with a recovery code with the keyboard only', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.secondFactor,
      mock: mockFlows(secondFactor(), [recoveryCodeEntry(), done('flw_signin', 'sign_in')], bodies),
    });
    await tabTo(page, page.getByRole('button', { name: 'Use a recovery code' }));
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Recovery code')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Recovery code')).toBeFocused();
    await page.keyboard.type(RECOVERY_CODES[0]!);
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'second_factor', values: { method: 'recovery_code' } },
      { step: 'recovery_code', values: { recovery_code: RECOVERY_CODES[0], action: 'submit' } },
    ]);
  });

  test('"Use a different method" goes back without the recovery code', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.recoveryCodeEntry, mock: mockFlows(recoveryCodeEntry(), [secondFactor()], bodies) });
    await tabTo(page, page.getByRole('button', { name: 'Use a different method' }));
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Code from the authenticator app')).toBeVisible();
    expect(bodies).toEqual([{ step: 'recovery_code', values: { action: 'back' } }]);
  });
});

/* A discoverable passkey for localhost in the virtual authenticator of Chromium (DevTools protocol). */
async function addPasskey(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  const credentialId = randomBytes(16);
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  await cdp.send('WebAuthn.addCredential', {
    authenticatorId,
    credential: {
      credentialId: credentialId.toString('base64'),
      isResidentCredential: true,
      rpId: 'localhost',
      privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
      userHandle: Buffer.from('user-ada').toString('base64'),
      signCount: 0,
    },
  });
  return credentialId.toString('base64url');
}

test.describe('step-up', () => {
  test('a person completes a step-up with a passkey with the keyboard only', async ({ page }) => {
    const credentialId = await addPasskey(page);
    const bodies: Body[] = [];
    const flow = stepUp([{ id: credentialId, type: 'public-key' }]);
    await openScreen(page, { ...screens.stepUp, mock: mockFlows(flow, [done('flw_stepup', 'step_up', { type: 'redirect', redirect_to: null })], bodies) });
    await expect(page.getByRole('heading', { level: 1, name: 'Confirm that it is you' })).toBeFocused();
    await expect(page).toHaveTitle('Confirm that it is you');
    await tabTo(page, page.getByRole('button', { name: 'Use a passkey or a security key' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('The step is complete.')).toBeVisible();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]!.step).toBe('step_up');
    expect(Object.keys(bodies[0]!.values!)).toEqual(['passkey']);
    const assertion = bodies[0]!.values!.passkey;
    expect(assertion.id).toBe(credentialId);
    expect(assertion.response.signature).toMatch(/^[A-Za-z0-9_-]+$/);
    const clientData = JSON.parse(Buffer.from(assertion.response.clientDataJSON, 'base64url').toString('utf8'));
    expect(clientData).toMatchObject({ type: 'webauthn.get', challenge: 'c3RlcC11cC1jaGFsbGVuZ2U' });
  });

  test('the step-up path without a flow ID starts a step_up flow', async ({ page }) => {
    const starts: unknown[] = [];
    await openScreen(page, {
      ...screens.stepUp,
      path: '/step-up?client_id=cli_sample&return_to=http%3A%2F%2Flocalhost%3A3001%2F',
      mock: mockFlows(stepUp(), [], [], starts),
    });
    expect(starts).toEqual([{ type: 'step_up', mode: 'browser', client_id: 'cli_sample', return_to: 'http://localhost:3001/' }]);
    await expect(page).toHaveURL(/[?&]flow=flw_stepup/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Confirm that it is you');
  });

  test('a step_up flow on the sign-in path gets the step-up title', async ({ page }) => {
    await openScreen(page, { ...screens.stepUp, path: '/sign-in?flow=flw_stepup' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Confirm that it is you');
    await expect(page).toHaveTitle('Confirm that it is you');
  });

  test('in a step-up, Enter in the TOTP field sends the code, and "Back to the app" sends only cancel', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.stepUp, mock: mockFlows(stepUp([], { groups: false }), [stepUp([], { groups: false })], bodies) });
    await tabTo(page, page.getByLabel('Code from the authenticator app'));
    await page.keyboard.type('246810');
    await page.keyboard.press('Enter');
    await expect.poll(() => bodies.length).toBe(1);
    await tabTo(page, page.getByRole('button', { name: 'Back to the app' }), 20);
    await page.keyboard.press('Enter');
    await expect.poll(() => bodies.length).toBe(2);
    expect(bodies).toEqual([
      { step: 'step_up', values: { totp_code: '246810', method: 'totp' } },
      { step: 'step_up', values: { action: 'cancel' } },
    ]);
  });

  test('a step-up without a method for the level shows an alert and "Back to the app"', async ({ page }) => {
    await openScreen(page, screens.stepUpUnavailable);
    await expect(page.getByRole('alert')).toHaveText(/Add a passkey or an authenticator app/);
    await expect(page.locator('form button')).toHaveText(['Back to the app']);
    await expect(page.locator('form button')).toHaveClass(/oathid-button-secondary/);
  });
});
