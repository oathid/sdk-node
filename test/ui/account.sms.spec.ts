import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import { completedFlow, identifierWithMethods, smsCode } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/* The screens of the SMS codes (oathid/sdk-node#11, part 1, Preview 3 contract part A). */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

type Body = { step?: string; values?: Record<string, unknown> };

interface Reply {
  flow: unknown;
  status?: number;
}

/** Mock the Flow API. GET returns the first flow. Each submit records its body and returns the next reply. */
function mockFlows(first: unknown, next: Reply[] = [], bodies: Body[] = []) {
  return async (page: Page) => {
    const queue = [...next];
    let current = first;
    await page.route('**/v1/theme**', (route) => route.fulfill(json({ id: 'default', tokens: {} })));
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(current)));
    await page.route('**/v1/flows/*/submit', (route) => {
      bodies.push(route.request().postDataJSON());
      const reply = queue.shift() ?? { flow: current };
      current = reply.flow;
      return route.fulfill(json(reply.flow, reply.status ?? 200));
    });
  };
}

async function tabTo(page: Page, target: Locator, maxTabs = 20): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) {
      return;
    }
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

const PHONE = '+44 20 7946 0000';
const HINT = 'Use the international format, for example +44 20 7946 0000.';
const phoneError = (key: string, text: string) => ({ key, text, type: 'error' });
const PHONE_COUNTRY = phoneError('error.phone_country', 'You cannot use a phone number from this country.');

const screens = {
  phone: {
    name: 'identifier step with a phone number and a country error',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(identifierWithMethods(['sms_code'], { messages: [PHONE_COUNTRY] })),
    ready: async (page) => {
      await expect(page.locator('button[value="sms_code"]')).toBeVisible();
    },
  },
  any: {
    name: 'identifier step with an email address or a phone number',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(identifierWithMethods(['email_code', 'password', 'sms_code'])),
    ready: async (page) => {
      await expect(page.locator('input[name="identifier"][type="text"]')).toBeVisible();
    },
  },
  code: {
    name: 'code step of an SMS',
    path: '/sign-in?flow=flw_signin',
    mock: mockFlows(smsCode()),
    ready: async (page) => {
      await expect(page.locator('input[name="code"]')).toBeVisible();
    },
  },
} satisfies Record<string, GateScreen>;

describeScreenGates('SMS codes', Object.values(screens));

test.describe('SMS codes: focus', () => {
  for (const screen of Object.values(screens)) {
    test(`${screen.name}: each control shows a visible focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('identifier step', () => {
  test('a phone field has the label, the hint and the autocomplete value of the server', async ({ page }) => {
    await openScreen(page, { ...screens.phone, mock: mockFlows(identifierWithMethods(['sms_code'])) });
    const field = page.getByLabel('Phone number');
    await expect(field).toHaveAttribute('type', 'tel');
    await expect(field).toHaveAttribute('autocomplete', 'username webauthn');
    await expect(field).toHaveAttribute('dir', 'ltr');
    await expect(field).toHaveAccessibleDescription(HINT);
    await expect(page.getByText(HINT)).toBeVisible();
  });

  test('the field for the two identifiers is a text field with the hint', async ({ page }) => {
    await openScreen(page, screens.any);
    const field = page.getByLabel('Email address or phone number');
    await expect(field).toHaveAttribute('type', 'text');
    await expect(field).toHaveAccessibleDescription(HINT);
    await expect(page.getByRole('button')).toHaveText(['Email me a code', 'Sign in with a password', 'Text me a code']);
  });

  for (const [type, error] of [
    ['tel', phoneError('error.phone_invalid', 'Enter the phone number in the international format, for example +44 20 7946 0000.')],
    ['tel', PHONE_COUNTRY],
    ['text', phoneError('error.identifier_any_invalid', 'Enter a valid email address or phone number.')],
  ] as const) {
    test(`the node error ${error.key} follows the hint in the description of the field`, async ({ page }) => {
      const methods = type === 'tel' ? (['sms_code'] as const) : (['email_code', 'sms_code'] as const);
      await openScreen(page, { ...screens.phone, mock: mockFlows(identifierWithMethods([...methods], { messages: [error] })) });
      const field = page.locator('input[name="identifier"]');
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(field).toHaveAccessibleDescription(`${HINT} ${error.text}`);
    });
  }
});

test.describe('code step', () => {
  test('a person signs in with an SMS code with the keyboard only', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, {
      ...screens.any,
      mock: mockFlows(
        identifierWithMethods(['email_code', 'sms_code']),
        [
          { flow: identifierWithMethods(['email_code', 'sms_code'], { messages: [PHONE_COUNTRY] }), status: 400 },
          { flow: smsCode() },
          { flow: completedFlow('flw_signin', 'sign_in') },
        ],
        bodies,
      ),
    });
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    const field = page.getByLabel('Email address or phone number');
    await expect(field).toBeFocused();
    await page.keyboard.type('+1 202 555 0100');
    await tabTo(page, page.getByRole('button', { name: 'Text me a code' }));
    await page.keyboard.press('Enter');

    /* A number of a different country: the focus moves to the field with the error. */
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toBeFocused();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.type(PHONE);
    await tabTo(page, page.getByRole('button', { name: 'Text me a code' }));
    await page.keyboard.press('Enter');

    await expect(page.getByText('We sent a code to +44 •••••••• 00.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    const code = page.getByLabel('Code');
    await expect(code).toBeFocused();
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await page.keyboard.type('123456');
    await page.keyboard.press('Enter');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(bodies).toEqual([
      { step: 'identifier', values: { identifier: '+1 202 555 0100', method: 'sms_code' } },
      { step: 'identifier', values: { identifier: PHONE, method: 'sms_code' } },
      { step: 'code', values: { code: '123456' } },
    ]);
  });

  test('"Send a new code" sends only the action', async ({ page }) => {
    const bodies: Body[] = [];
    await openScreen(page, { ...screens.code, mock: mockFlows(smsCode(), [{ flow: smsCode() }], bodies) });
    await tabTo(page, page.getByRole('button', { name: 'Send a new code' }));
    await page.keyboard.press('Enter');
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies).toEqual([{ step: 'code', values: { action: 'resend' } }]);
  });
});
