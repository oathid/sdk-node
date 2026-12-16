import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { pressTab } from './browsers';
import { LINK_TOKEN, completedFlow, identifierWithMethods, magicLinkCode } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { ACCOUNT_URL } from './servers';

/* The screens of the magic links (oathid/sdk-node#11, part 2, Preview 3 contract part B). */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const problemJson = (body: unknown, status: number) => ({ status, contentType: 'application/problem+json', body: JSON.stringify(body) });

const RETURN_TO = `${ACCOUNT_URL}/signed-in`;
const EXPIRED = {
  type: 'https://docs.oathid.dev/errors/flow_expired',
  title: 'The link is not valid.',
  status: 410,
  code: 'flow_expired',
  trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
  client_id: 'cli_sample',
  return_to: RETURN_TO,
};

/* The problem of a token that the server does not know: without the client of a flow. */
const UNKNOWN = { type: EXPIRED.type, title: EXPIRED.title, status: 410, code: 'flow_expired', trace_id: EXPIRED.trace_id };
/* The preview of the token gives the client and the return URL of its flow (oathid/oathid#217). */
const PREVIEW = { address: 'a...@example.com', flow_type: 'sign_in', client_id: 'cli_sample', return_to: RETURN_TO };

type Body = { step?: string; values?: Record<string, unknown> };

interface LinkMock {
  /** The bodies of POST /v1/links. */
  links: unknown[];
  /** The bodies of the flow submits. */
  submits: Body[];
  /** The bodies of POST /v1/flows. */
  starts: unknown[];
  /** Each request URL of the page. */
  urls: string[];
}

interface LinkMockOptions {
  /** The response of POST /v1/links without confirm. */
  preview?: { status: number; body: unknown };
  /** The response of POST /v1/links with confirm = true. */
  use?: { status: number; body: unknown };
  /** The flow of GET /v1/flows/{id} and of POST /v1/flows. */
  flow?: unknown;
  /** The flows of the submits, in sequence. */
  next?: unknown[];
  theme?: unknown;
}

/** Mock the theme, the link endpoint and the Flow API, and record the requests. */
async function mockLink(page: Page, options: LinkMockOptions = {}): Promise<LinkMock> {
  const recorded: LinkMock = { links: [], submits: [], starts: [], urls: [] };
  const queue = [...(options.next ?? [])];
  let current = options.flow ?? completedFlow('flw_link', 'sign_in');
  page.on('request', (request: Request) => recorded.urls.push(request.url()));
  await page.route('**/v1/theme**', (route) => route.fulfill(json(options.theme ?? { id: 'default', tokens: {} })));
  await page.route('**/v1/links', (route) => {
    const body = route.request().postDataJSON() as { confirm?: boolean };
    recorded.links.push(body);
    const reply = body.confirm
      ? (options.use ?? { status: 200, body: { flow_id: 'flw_link', flow_type: 'sign_in' } })
      : (options.preview ?? { status: 200, body: PREVIEW });
    return route.fulfill(reply.status === 200 ? json(reply.body) : problemJson(reply.body, reply.status));
  });
  await page.route('**/v1/flows', (route) => {
    recorded.starts.push(route.request().postDataJSON());
    return route.fulfill(json(current, 201));
  });
  await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(current)));
  await page.route('**/v1/flows/*/submit', (route) => {
    recorded.submits.push(route.request().postDataJSON());
    current = queue.shift() ?? current;
    return route.fulfill(json(current));
  });
  return recorded;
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

/** Collect the console messages of the page. */
function consoleTexts(page: Page): string[] {
  const texts: string[] = [];
  page.on('console', (message) => texts.push(message.text()));
  return texts;
}

/** Expect that the token is in no URL of the page or of a request, no storage and no console message. */
async function expectTokenNotKept(page: Page, mock: LinkMock, console: string[]): Promise<void> {
  expect(page.url()).not.toContain(LINK_TOKEN);
  expect(mock.urls.filter((url) => url.includes(LINK_TOKEN))).toEqual([]);
  const stored = await page.evaluate(() => JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie, history.state]));
  expect(stored).not.toContain(LINK_TOKEN);
  expect(console.filter((text) => text.includes(LINK_TOKEN))).toEqual([]);
}

const LINK_PATH = `/link#token=${LINK_TOKEN}`;
const confirmText = (page: Page) => page.locator('.oathid-card .oathid-text');

const screens = {
  link: {
    name: 'link page',
    path: LINK_PATH,
    mock: async (page) => {
      await mockLink(page);
    },
    ready: async (page) => {
      await expect(page.locator('button[data-action="link_continue"]')).toBeVisible();
    },
  },
  reload: {
    name: 'sign-in page after a reload of the link page',
    path: `/link?client_id=cli_sample&return_to=${encodeURIComponent(RETURN_TO)}`,
    mock: async (page) => {
      await mockLink(page);
    },
    ready: async (page) => {
      await page.waitForURL(/\/sign-in\?link_error=expired&client_id=cli_sample/);
      await expect(page.locator('button[data-action="start_again"]')).toBeVisible();
    },
  },
  unknown: {
    name: 'sign-in page after a link that the server does not know',
    path: LINK_PATH,
    mock: async (page) => {
      await mockLink(page, { preview: { status: 410, body: UNKNOWN } });
    },
    ready: async (page) => {
      await page.waitForURL(/\/sign-in\?link_error=expired/);
      await expect(page.locator('.oathid-actions button').first()).toBeVisible();
      await expect(page.locator('button[data-action="start_again"]')).toHaveCount(0);
    },
  },
  expired: {
    name: 'sign-in page after a link that is not valid',
    path: `/sign-in?link_error=expired&client_id=cli_sample&return_to=${encodeURIComponent(RETURN_TO)}`,
    mock: async (page) => {
      await mockLink(page);
    },
    ready: async (page) => {
      await expect(page.locator('button[data-action="start_again"]')).toBeVisible();
    },
  },
  identifier: {
    name: 'identifier step with the magic link',
    path: '/sign-in?flow=flw_signin',
    mock: async (page) => {
      await mockLink(page, { flow: identifierWithMethods(['email_code', 'magic_link']) });
    },
    ready: async (page) => {
      await expect(page.locator('button[value="magic_link"]')).toBeVisible();
    },
  },
  code: {
    name: 'code step of a magic link',
    path: '/sign-in?flow=flw_signin',
    mock: async (page) => {
      await mockLink(page, { flow: magicLinkCode() });
    },
    ready: async (page) => {
      await expect(page.locator('input[name="code"]')).toBeVisible();
    },
  },
} satisfies Record<string, GateScreen>;

describeScreenGates('magic links', Object.values(screens));

test.describe('magic links: focus', () => {
  for (const screen of Object.values(screens)) {
    test(`${screen.name}: each control shows a visible focus`, async ({ page }) => {
      await openScreen(page, screen);
      await expectKeyboardFocusVisible(page);
    });
  }
});

test.describe('identifier and code steps', () => {
  test('a person asks for a sign-in link with the keyboard only, and the code step tells about the link and the code', async ({ page }) => {
    const mock = await mockLink(page, { flow: identifierWithMethods(['email_code', 'magic_link']), next: [magicLinkCode()] });
    await page.goto('/sign-in?flow=flw_signin');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await pressTab(page);
    await expect(page.getByLabel('Email address')).toBeFocused();
    await page.keyboard.type('ada@example.com');
    await tabTo(page, page.getByRole('button', { name: 'Email me a sign-in link' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('We sent a sign-in link and a code to a...@example.com.')).toBeVisible();
    await expect(page.getByLabel('Code')).toHaveAttribute('autocomplete', 'one-time-code');
    expect(mock.submits).toEqual([{ step: 'identifier', values: { identifier: 'ada@example.com', method: 'magic_link' } }]);
  });
});

test.describe('magic link with the SMS codes', () => {
  test('the identifier field takes an email address or a phone number, and the link button sends the method magic_link', async ({ page }) => {
    const mock = await mockLink(page, { flow: identifierWithMethods(['magic_link', 'sms_code']), next: [magicLinkCode()] });
    await page.goto('/sign-in?flow=flw_signin');
    const field = page.getByLabel('Email address or phone number');
    await expect(field).toHaveAttribute('type', 'text');
    await expect(field).toHaveAccessibleDescription('Use the international format, for example +44 20 7946 0000.');
    await expect(page.locator('button[name="method"]')).toHaveText(['Email me a sign-in link', 'Text me a code']);
    await tabTo(page, field);
    await page.keyboard.type('ada@example.com');
    await tabTo(page, page.getByRole('button', { name: 'Email me a sign-in link' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('We sent a sign-in link and a code to a...@example.com.')).toBeVisible();
    expect(mock.submits).toEqual([{ step: 'identifier', values: { identifier: 'ada@example.com', method: 'magic_link' } }]);
  });
});

test.describe('link page', () => {
  test('a person continues the sign-in on this device with the keyboard only', async ({ page }) => {
    const console = consoleTexts(page);
    const mock = await mockLink(page);
    await page.goto(LINK_PATH);
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeFocused();
    await expect(confirmText(page)).toHaveText('Sign in as a...@example.com on this device?');
    /* The page removed the token from the address bar after the read, and wrote the client of the preview into the query. */
    expect(new URL(page.url()).hash).toBe('');
    expect(new URL(page.url()).pathname).toBe('/link');
    expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ client_id: 'cli_sample', return_to: RETURN_TO });
    await expect(page).toHaveTitle('Sign in');
    await pressTab(page);
    const button = page.getByRole('button', { name: 'Continue the sign-in' });
    await expect(button).toBeFocused();
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/sign-in\?flow=flw_link/);
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(mock.links).toEqual([{ token: LINK_TOKEN }, { token: LINK_TOKEN, confirm: true }]);
    await expectTokenNotKept(page, mock, console);
  });

  test('the back button does not open the link page with the token again', async ({ page }) => {
    await mockLink(page);
    await page.goto('/sign-in?flow=flw_link');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    await page.goto(LINK_PATH);
    await expect(confirmText(page)).toBeVisible();
    await page.getByRole('button', { name: 'Continue the sign-in' }).press('Enter');
    await page.waitForURL(/\/sign-in\?flow=flw_link/);
    await page.goBack();
    expect(page.url()).not.toContain(LINK_TOKEN);
  });

  test('a link of a registration goes to the registration page', async ({ page }) => {
    const mock = await mockLink(page, {
      preview: { status: 200, body: { address: 'n...@example.com', flow_type: 'registration' } },
      use: { status: 200, body: { flow_id: 'flw_reg', flow_type: 'registration' } },
      flow: completedFlow('flw_reg', 'registration'),
    });
    await page.goto(LINK_PATH);
    await expect(page.getByRole('heading', { level: 1, name: 'Register' })).toBeFocused();
    await expect(page).toHaveTitle('Register');
    await expect(confirmText(page)).toHaveText('Sign in as n...@example.com on this device?');
    await tabTo(page, page.getByRole('button', { name: 'Continue the sign-in' }));
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/registration\?flow=flw_reg/);
    await expect(page.getByText('You are signed in.')).toBeVisible();
    expect(mock.links).toHaveLength(2);
  });

  test('the page shows the address of the server, not a value of the URL', async ({ page }) => {
    await mockLink(page);
    await page.goto(`/link?address=mallory%40example.com#token=${LINK_TOKEN}&address=mallory%40example.com`);
    await expect(confirmText(page)).toHaveText('Sign in as a...@example.com on this device?');
    await expect(page.getByText('mallory')).toHaveCount(0);
  });

  test('a link that is not valid opens the sign-in page, and "Sign in" starts a new sign-in with the keyboard only', async ({ page }) => {
    const console = consoleTexts(page);
    const mock = await mockLink(page, { preview: { status: 410, body: EXPIRED }, flow: identifierWithMethods(['email_code', 'magic_link']) });
    await page.goto(LINK_PATH);
    await page.waitForURL(/\/sign-in\?link_error=expired/);
    const url = new URL(page.url());
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe(RETURN_TO);
    await expect(page.getByRole('alert')).toHaveText('The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(mock.starts).toEqual([]);
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(mock.starts).toEqual([expect.objectContaining({ type: 'sign_in', client_id: 'cli_sample', return_to: RETURN_TO })]);
    await expect(page).toHaveURL(/flow=flw_signin/);
    expect(new URL(page.url()).searchParams.has('link_error')).toBe(false);
    await expectTokenNotKept(page, mock, console);
  });

  test('after a reload of the link page, "Sign in" starts a new sign-in for the client of the preview with the keyboard only', async ({ page }) => {
    const console = consoleTexts(page);
    const mock = await mockLink(page, { flow: identifierWithMethods(['email_code', 'magic_link']) });
    await page.goto(LINK_PATH);
    await expect(confirmText(page)).toHaveText('Sign in as a...@example.com on this device?');
    const read = new URL(page.url());
    expect(`${read.pathname}${read.hash}`).toBe('/link');
    expect(Object.fromEntries(read.searchParams)).toEqual({ client_id: 'cli_sample', return_to: RETURN_TO });
    /* The reload loses the token: it was in memory only. The page sends no request for the link. */
    await page.reload();
    await page.waitForURL(/\/sign-in\?link_error=expired/);
    const url = new URL(page.url());
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe(RETURN_TO);
    await expect(page.getByRole('alert')).toHaveText('The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(mock.links).toEqual([{ token: LINK_TOKEN }]);
    expect(mock.starts).toEqual([]);
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Email address')).toBeVisible();
    expect(mock.starts).toEqual([expect.objectContaining({ type: 'sign_in', client_id: 'cli_sample', return_to: RETURN_TO })]);
    await expect(page).toHaveURL(/flow=flw_signin/);
    await expectTokenNotKept(page, mock, console);
  });

  test('a used token whose problem has no client opens the sign-in page with the client of the preview', async ({ page }) => {
    const mock = await mockLink(page, { use: { status: 410, body: UNKNOWN } });
    await page.goto(LINK_PATH);
    await page.getByRole('button', { name: 'Continue the sign-in' }).press('Enter');
    await page.waitForURL(/\/sign-in\?link_error=expired/);
    const url = new URL(page.url());
    expect(url.searchParams.get('client_id')).toBe('cli_sample');
    expect(url.searchParams.get('return_to')).toBe(RETURN_TO);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(mock.links).toHaveLength(2);
  });

  test('a token that the server does not know, on a page without a client, gives only "Back" and starts no flow', async ({ page }) => {
    const mock = await mockLink(page, { preview: { status: 410, body: UNKNOWN } });
    /* An earlier page in the history: the person came from it. */
    await page.goto('/sign-in?flow=flw_link');
    await expect(page.getByText('You are signed in.')).toBeVisible();
    await page.goto(LINK_PATH);
    await page.waitForURL(/\/sign-in\?link_error=expired$/);
    await expect(page.getByRole('alert')).toContainText('The sign-in link is not valid.');
    await expect(page.locator('.oathid-card .oathid-actions').getByRole('button')).toHaveText(['Back']);
    expect(mock.starts).toEqual([]);
  });

  test('a token that someone used after the preview also opens the sign-in page', async ({ page }) => {
    const mock = await mockLink(page, { use: { status: 410, body: EXPIRED }, flow: identifierWithMethods(['email_code', 'magic_link']) });
    await page.goto(LINK_PATH);
    await page.getByRole('button', { name: 'Continue the sign-in' }).press('Enter');
    await page.waitForURL(/\/sign-in\?link_error=expired/);
    await expect(page.getByRole('alert')).toContainText('The sign-in link is not valid.');
    expect(mock.links).toHaveLength(2);
  });

  test('a page without a token opens the sign-in page with the error and without a request', async ({ page }) => {
    const mock = await mockLink(page);
    await page.goto('/link');
    await page.waitForURL(/\/sign-in\?link_error=expired$/);
    await expect(page.getByRole('alert')).toContainText('The sign-in link is not valid.');
    expect(mock.links).toEqual([]);
  });

  test('a network error offers "Try again", which reads the link again', async ({ page }) => {
    const mock = await mockLink(page);
    let failed = false;
    await page.route('**/v1/links', (route) => {
      if (!failed) {
        failed = true;
        return route.abort('failed');
      }
      return route.fallback();
    });
    await page.goto(LINK_PATH);
    await expect(page.getByRole('alert')).toContainText('The server is not available.');
    await tabTo(page, page.getByRole('button', { name: 'Try again' }));
    await page.keyboard.press('Enter');
    await expect(confirmText(page)).toHaveText('Sign in as a...@example.com on this device?');
    expect(mock.links).toEqual([{ token: LINK_TOKEN }]);
  });
});

/* Each new message comes from the translation table: a theme text for each key replaces the default text. */
test.describe('magic links: the texts come from the translation table', () => {
  const KEYS = ['button.magic_link', 'info.link_sent', 'info.link_confirm', 'button.link_continue', 'error.link_expired'];
  const texts = Object.fromEntries(KEYS.map((key) => [key, `Theme text of ${key}`]));
  const theme = { id: 'thm_texts', tokens: {}, texts };
  const pages: Array<{ name: string; path: string; flow?: unknown; keys: string[] }> = [
    { name: 'identifier', path: '/sign-in?flow=flw_signin', flow: identifierWithMethods(['email_code', 'magic_link']), keys: ['button.magic_link'] },
    { name: 'code', path: '/sign-in?flow=flw_signin', flow: magicLinkCode(), keys: ['info.link_sent'] },
    { name: 'link page', path: LINK_PATH, keys: ['info.link_confirm', 'button.link_continue'] },
    { name: 'sign-in page after a link that is not valid', path: '/sign-in?link_error=expired&client_id=cli_sample', keys: ['error.link_expired'] },
  ];

  for (const screen of pages) {
    test(`${screen.name}: each new text is the text of the theme`, async ({ page }) => {
      await mockLink(page, { theme, ...(screen.flow ? { flow: screen.flow } : {}) });
      await page.goto(screen.path);
      for (const key of screen.keys) {
        await expect(page.getByText(texts[key]!, { exact: true }).first(), key).toBeVisible();
      }
    });
  }

  test('the screens above cover each new key', () => {
    const covered = new Set(pages.flatMap((p) => p.keys));
    expect(KEYS.filter((key) => !covered.has(key))).toEqual([]);
  });
});
