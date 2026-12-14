import { expect, test, type Page } from '@playwright/test';
import { admin, createClient, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the dark colors of a tenant theme (oathid/sdk-node#3, record 0023). The Admin API
// refuses a theme whose color pairs do not have the contrast of WCAG 2.2 level AA. The
// account app applies the dark set of the theme (tokens_dark) in the dark color scheme.
// The admin app follows the color scheme of the system. The dark set is a server feature
// of Preview 2: the two tests of the dark set skip if the server of the stack does not
// have it (support/capabilities.ts). The test of the admin app uses no server feature.

// The injection of axe-core must not depend on the Content Security Policy of the UIs.
test.use({ bypassCSP: true });

// Each color pair of the two sets has the contrast of WCAG 2.2 level AA.
const LIGHT = {
  'color-primary': '#0f5c4d',
  'color-primary-contrast': '#ffffff',
  'color-text': '#10201c',
  'color-muted': '#3f524d',
  'color-background': '#f4f7f6',
  'color-surface': '#ffffff',
  'color-border': '#5e716c',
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
  'color-error': '#ffaaa5',
  'color-error-surface': '#3d0d0b',
  'color-success': '#8fe3b0',
  'color-success-surface': '#0a2a18',
  'color-focus': '#7fd8c4',
};

interface FieldError {
  pointer: string;
  code: string;
  scheme?: string;
  pair?: string[];
  ratio?: number;
  required?: number;
}

/** Makes a theme for a client of the dev tenant (POST /tenants/{tenant_id}/themes). */
async function createTheme(body: Record<string, unknown>) {
  const tenantId = await devTenantId();
  return admin<{ id?: string; code?: string; errors?: FieldError[] }>(`/tenants/${tenantId}/themes`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify(body),
  });
}

async function themedClient(tag: string): Promise<string> {
  const client = await createClient({
    name: `Theme ${tag} ${env.runId}`,
    redirectUri: env.redirectUri,
    scopes: ['openid', 'email'],
    firstParty: true,
  });
  return client.id;
}

/** The value of a color token on the sign-in component. */
function tokenOf(page: Page, name: string): Promise<string> {
  return page.locator('oathid-sign-in').evaluate((el, token) => (el as HTMLElement).style.getPropertyValue(`--oathid-${token}`), name);
}

test('the Admin API refuses a dark set with too little contrast, and names the pair', async () => {
  await requireServerFeatures('theme_dark');
  const clientId = await themedClient('refused');
  const res = await createTheme({
    name: `Refused ${env.runId}`,
    client_id: clientId,
    tokens: LIGHT,
    tokens_dark: { ...DARK, 'color-muted': '#3a4a46' },
  });
  expect(res.status).toBe(400);
  expect(res.body.code).toBe('validation_failed');
  const muted = res.body.errors?.find((e) => e.pointer === '/tokens_dark/color-muted' && e.pair?.[1] === 'color-surface');
  expect(muted).toMatchObject({ code: 'contrast_too_low', scheme: 'dark', pair: ['color-muted', 'color-surface'], required: 4.5 });
  expect(muted?.ratio).toBeLessThan(4.5);
});

test('the account app applies the dark colors of the theme in the dark mode, with no axe violations', async ({ page }) => {
  await requireServerFeatures('theme_dark');
  const clientId = await themedClient('dark');
  const res = await createTheme({ name: `Dark ${env.runId}`, client_id: clientId, tokens: { ...LIGHT, radius: '10px' }, tokens_dark: DARK });
  expect(res.status, JSON.stringify(res.body)).toBe(201);

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${env.issuer}/sign-in?client_id=${clientId}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => tokenOf(page, 'color-surface')).toBe(DARK['color-surface']);
  expect(await tokenOf(page, 'color-primary')).toBe(DARK['color-primary']);
  expect(await tokenOf(page, 'radius')).toBe('10px');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations in the dark mode').toEqual([]);

  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => tokenOf(page, 'color-surface')).toBe(LIGHT['color-surface']);
  expect(await tokenOf(page, 'color-primary')).toBe(LIGHT['color-primary']);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations in the light mode').toEqual([]);
});

test('the admin app follows the dark mode, and a person signs in with the keyboard only', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${env.adminUrl}/#/sign-in`);
  await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
  for (let i = 0; i < 10 && !(await page.getByLabel('API key').evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(page.getByLabel('API key')).toBeFocused();
  await page.keyboard.type(env.adminKey);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Tenants' })).toBeVisible();
  const background = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  expect(background).toBe('rgb(31, 41, 55)');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations in the dark mode').toEqual([]);
});
