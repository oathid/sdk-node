import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { completed, registration, signInCode, signInIdentifier, verification } from './flow-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';

/*
 * The dark colors of a tenant theme (oathid/sdk-node#3, record 0023). The account app applies
 * `tokens` in the light mode and `tokens_dark` in the dark mode. Without a dark set, the dark
 * colors of OathID apply. Each color pair of the two sets has the contrast of WCAG 2.2 level
 * AA. The Admin API refuses a theme without this contrast.
 */

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const LIGHT = {
  'color-primary': '#0f5c4d',
  'color-primary-contrast': '#ffffff',
  'color-text': '#10201c',
  'color-muted': '#3f524d',
  'color-background': '#f4f7f6',
  'color-surface': '#ffffff',
  'color-border': '#5e716c',
  'color-border-subtle': '#c9d4d1',
  'color-error': '#a61b1b',
  'color-error-surface': '#fdf1f1',
  'color-success': '#14532d',
  'color-success-surface': '#effaf3',
  'color-focus': '#0f5c4d',
};

const DARK = {
  'color-primary': '#7fd8c4',
  'color-primary-contrast': '#04201a',
  'color-text': '#eef6f4',
  'color-muted': '#b9cbc6',
  'color-background': '#0b1513',
  'color-surface': '#13221f',
  'color-border': '#7c938d',
  'color-border-subtle': '#2b3d39',
  'color-error': '#ffaaa5',
  'color-error-surface': '#3d0d0b',
  'color-success': '#8fe3b0',
  'color-success-surface': '#0a2a18',
  'color-focus': '#7fd8c4',
};

/* The dark colors of OathID (tokens.css of @oathid/theme). */
const OATHID_DARK_SURFACE = '#1f2937';

const legalLinks = [{ url: 'https://acme.example.com/privacy', label: { key: 'legal.privacy', text: 'Privacy notice' } }];

/* A theme document of flow.yaml with a dark set. */
const darkTheme = {
  id: 'thm_acme',
  name: 'Acme',
  tokens: { ...LIGHT, radius: '10px' },
  tokens_dark: DARK,
  legal_links: legalLinks,
  languages: ['en'],
  texts: {},
};

/* The same theme without a dark set: the member tokens_dark is absent. */
const { tokens_dark: _unused, ...lightOnlyTheme } = darkTheme;

function mockFlow(flow: unknown, theme: unknown = darkTheme) {
  return async (page: Page) => {
    await page.route('**/v1/theme**', (route) => route.fulfill(json(theme)));
    await page.route(/\/v1\/flows\/[^/]+$/, (route) => route.fulfill(json(flow)));
    await page.route('**/v1/flows/*/submit', (route) => route.fulfill(json(flow)));
  };
}

const root = (page: Page): Locator => page.locator('.oathid-root').first();

/* Wait until the component applied the theme. The radius applies in the two modes. */
async function themeApplied(page: Page): Promise<void> {
  await expect(page.locator('.oathid-card').first()).toBeVisible();
  await expect.poll(() => root(page).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-radius'))).toBe('10px');
}

/* The values of the color tokens that apply to the component, and the background of the card. */
async function appliedColors(page: Page): Promise<{ tokens: Record<string, string>; card: string }> {
  return root(page).evaluate((el, names) => {
    const style = getComputedStyle(el);
    const tokens = Object.fromEntries(names.map((name) => [name, style.getPropertyValue(`--oathid-${name}`).trim()]));
    const card = el.querySelector('.oathid-card');
    return { tokens, card: card ? getComputedStyle(card).backgroundColor : '' };
  }, Object.keys(LIGHT));
}

const screens: GateScreen[] = [
  { name: 'tenant theme with dark colors: sign-in identifier step', path: '/sign-in?flow=flw_signin', mock: mockFlow(signInIdentifier()), ready: themeApplied },
  { name: 'tenant theme with dark colors: sign-in code step with an error', path: '/sign-in?flow=flw_signin', mock: mockFlow(signInCode(true)), ready: themeApplied },
  { name: 'tenant theme with dark colors: registration', path: '/registration?flow=flw_reg', mock: mockFlow(registration()), ready: themeApplied },
  { name: 'tenant theme with dark colors: verification', path: '/verification?flow=flw_ver', mock: mockFlow(verification()), ready: themeApplied },
  { name: 'tenant theme with dark colors: signed in', path: '/sign-in?flow=flw_signin', mock: mockFlow(completed()), ready: themeApplied },
];

describeScreenGates('tenant theme', screens);

test.describe('tenant theme in the dark mode', () => {
  test.use({ colorScheme: 'dark' });

  test('the dark colors of the tenant apply, with no axe violations and a visible focus', async ({ page }) => {
    await openScreen(page, screens[0]!);
    const applied = await appliedColors(page);
    expect(applied.tokens).toEqual(DARK);
    expect(applied.card).toBe('rgb(19, 34, 31)');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('the error colors of the tenant apply to an error message', async ({ page }) => {
    await openScreen(page, screens[1]!);
    const message = page.locator('.oathid-message-error').first();
    await expect(message).toBeVisible();
    expect(await message.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(61, 13, 11)');
    await expectNoAxeViolations(page);
  });

  test('without a dark set, the dark colors of OathID apply', async ({ page }) => {
    await openScreen(page, { ...screens[0]!, mock: mockFlow(signInIdentifier(), lightOnlyTheme) });
    const inline = await root(page).evaluate((el) => (el as HTMLElement).style.getPropertyValue('--oathid-color-surface'));
    expect(inline).toBe('');
    const applied = await appliedColors(page);
    expect(applied.tokens['color-surface']).toBe(OATHID_DARK_SURFACE);
    expect(applied.card).toBe('rgb(31, 41, 55)');
    await expectNoAxeViolations(page);
  });
});

test('the component applies the colors again when the color scheme of the system changes', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openScreen(page, screens[0]!);
  expect((await appliedColors(page)).tokens).toEqual(LIGHT);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(async () => (await appliedColors(page)).tokens).toEqual(DARK);
  await expectNoAxeViolations(page);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(async () => (await appliedColors(page)).tokens).toEqual(LIGHT);
  await expectNoAxeViolations(page);
});
