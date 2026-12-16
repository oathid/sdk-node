import { expect, test, type Page } from '@playwright/test';
import {
  contrastRefusal,
  LOGO_URL,
  mockConfigApi,
  openConfigPage,
  problem,
  replaceText,
  requestsOf,
  riskPolicyFixture,
  signIn,
  tabTo,
  TENANT,
  tenantHash,
  UUID,
} from './admin-config-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { pressTab } from './browsers';
import { describeScreenGates, type GateScreen } from './screen-gates';

// The configuration pages of the admin app (oathid/sdk-node#14, part A): themes, the risk
// policy, flow definitions and webhooks. The tests mock the Admin API with page.route
// (admin-config-fixtures.ts). The keyboard tests use pressTab, Enter, Space and typed text only.

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const THEME = `/tenants/${TENANT}/themes/thm_01JSHOP`;
const RISK = `/tenants/${TENANT}/risk-policy`;
const SIGN_IN_FLOW = `/tenants/${TENANT}/flow-definitions/sign_in`;
const WEBHOOK = `/tenants/${TENANT}/webhooks/whk_01JCRM`;

/** The custom property of a token on a card of the theme preview. */
function previewToken(page: Page, scheme: 'light' | 'dark', token: string): Promise<string> {
  return page
    .locator(`.preview[data-scheme="${scheme}"] .preview-page`)
    .evaluate((el, name) => getComputedStyle(el).getPropertyValue(`--oathid-${name}`).trim(), token);
}

test.describe('themes', () => {
  test('the list shows each theme and what it applies to', async ({ page }) => {
    await openConfigPage(page, 'themes');
    await expect(h1(page, 'Themes')).toBeVisible();
    await expect(page).toHaveTitle('Themes - OathID Admin');
    const table = page.getByRole('table', { name: 'Themes' });
    await expect(table.getByRole('link', { name: 'Acme default' })).toHaveAttribute('href', tenantHash('themes/thm_01JDEFAULT'));
    await expect(table.getByRole('link', { name: 'cli_web01' })).toHaveAttribute('href', tenantHash('clients/cli_web01'));
    await expect(table.getByRole('cell', { name: 'All clients (default theme of the tenant)' })).toBeVisible();
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Themes' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Create theme' })).toHaveAttribute('href', tenantHash('themes/new'));
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person creates a theme with the keyboard only, and the POST sends an Idempotency-Key', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/new');
    await expect(h1(page, 'Create a theme')).toBeVisible();
    await expectKeyboardFocusVisible(page, 90);
    await tabTo(page, page.getByLabel('Name'));
    await page.keyboard.type('Partner portal');
    await pressTab(page);
    await expect(page.getByLabel('Client ID')).toBeFocused();
    await page.keyboard.type('cli_partner03');
    await pressTab(page);
    await expect(page.locator('#light-color-primary')).toBeFocused();
    await page.keyboard.type('#0f5c4d');
    await tabTo(page, page.locator('#dark-color-primary'));
    await page.keyboard.type('#7fd8c4');
    await tabTo(page, page.getByLabel('Languages'));
    await page.keyboard.type('en, fr');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The theme is created.' })).toBeFocused();
    const [post] = requestsOf(api, 'POST', `/tenants/${TENANT}/themes`);
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({
      name: 'Partner portal',
      client_id: 'cli_partner03',
      tokens: { 'color-primary': '#0f5c4d' },
      tokens_dark: { 'color-primary': '#7fd8c4' },
      languages: ['en', 'fr'],
    });
    await expectNoAxeViolations(page);
    await tabTo(page, page.getByRole('link', { name: 'Open the theme' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Partner portal')).toBeFocused();
  });

  test('the create form checks the values before the request', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/new');
    await page.getByLabel('Name').focus();
    await page.locator('#light-color-muted').fill('#12');
    await page.getByLabel('Logo URL').fill('logo.svg');
    await page.getByLabel('Languages').fill('en, 12');
    await page.getByLabel('Text overrides').fill('{"en": ["no"]}');
    await page.getByLabel('Other tokens').fill('radius 4px');
    await page.getByRole('button', { name: 'Create theme' }).press('Enter');
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#light-color-muted')).toHaveAttribute('aria-describedby', 'light-color-muted-hint light-color-muted-error');
    await expect(page.locator('#light-color-muted-error')).toHaveText('Error: Type a color as #rgb or #rrggbb, for example #1d4ed8.');
    await expect(page.locator('#logo_url-error')).toContainText('Type a full URL');
    await expect(page.locator('#languages-error')).toContainText('This value is not a language tag: 12');
    await expect(page.locator('#texts-error')).toContainText('Type a JSON object of languages.');
    await expect(page.locator('#other_tokens-error')).toContainText('This line is not correct: radius 4px');
    expect(requestsOf(api, 'POST', /themes/)).toHaveLength(0);
    await expectNoAxeViolations(page);
  });

  test('the theme page shows the theme and a preview of its light and dark colors', async ({ page }) => {
    await openConfigPage(page, 'themes/thm_01JSHOP');
    await expect(h1(page, 'Web shop')).toBeVisible();
    await expect(page).toHaveTitle('Theme Web shop - OathID Admin');
    await expect(page.getByRole('link', { name: 'cli_web01' })).toHaveAttribute('href', tenantHash('clients/cli_web01'));
    await expect(page.locator('#light-color-primary')).toHaveValue('#0f5c4d');
    await expect(page.locator('#dark-color-surface')).toHaveValue('#13221f');
    await expect(page.locator('#light-color-error')).toHaveValue('');
    await expect(page.getByLabel('Other tokens')).toHaveValue('font-family: Georgia, serif\nradius: 10px');
    await expect(page.getByLabel('Languages')).toHaveValue('en, fr');
    await expect(page.getByLabel('Text overrides')).toHaveValue(/"sign_in.title": "Bienvenue"/);
    await expect(page.getByLabel('Logo URL')).toHaveValue(LOGO_URL);

    // The preview uses the colors of the form, and the built-in colors for the empty fields.
    expect(await previewToken(page, 'light', 'color-surface')).toBe('#ffffff');
    expect(await previewToken(page, 'light', 'color-error')).toBe('#b91c1c');
    expect(await previewToken(page, 'dark', 'color-surface')).toBe('#13221f');
    expect(await previewToken(page, 'dark', 'color-error')).toBe('#fca5a5');
    expect(await previewToken(page, 'dark', 'radius')).toBe('10px');
    const logo = page.locator('.preview[data-scheme="light"] .preview-logo');
    await expect(logo).toHaveAttribute('src', LOGO_URL);
    await expect.poll(() => logo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    // A change in the form changes the preview immediately.
    await page.locator('#dark-color-surface').fill('#000000');
    await expect.poll(() => previewToken(page, 'dark', 'color-surface')).toBe('#000000');

    await expect(page.getByRole('heading', { name: 'Legal links' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Other fields' })).toBeVisible();
    await expect(page.locator('pre.json').last()).toContainText('preview_url');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page, 90);
  });

  test('the preview shows the pairs with too little contrast, not the colors', async ({ page }) => {
    await openConfigPage(page, 'themes/thm_01JSHOP');
    await page.locator('#light-color-muted').fill('#999999');
    const light = page.locator('.preview[data-scheme="light"]');
    await expect(light.locator('.preview-page')).toHaveCount(0);
    await expect(light.getByRole('listitem')).toHaveText([
      'Light colors: color-muted on color-background has a contrast of 2.64:1. The minimum is 4.5:1.',
      'Light colors: color-muted on color-surface has a contrast of 2.84:1. The minimum is 4.5:1.',
    ]);
    // The dark set does not change.
    await expect(page.locator('.preview[data-scheme="dark"] .preview-page')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a person updates a theme with the keyboard only: the PATCH is a merge patch with If-Match', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/thm_01JSHOP');
    await tabTo(page, page.locator('#light-color-primary'));
    await replaceText(page, '#115e59');
    await tabTo(page, page.locator('#dark-color-muted'));
    await replaceText(page, '');
    await tabTo(page, page.getByLabel('Languages'));
    await replaceText(page, 'en, fr, ar');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeFocused();
    const [patch] = requestsOf(api, 'PATCH', THEME);
    expect(patch?.headers['if-match']).toBe('"v1"');
    expect(patch?.headers['content-type']).toBe('application/merge-patch+json');
    expect(patch?.body).toEqual({
      tokens: { 'color-primary': '#115e59' },
      tokens_dark: { 'color-muted': null },
      languages: ['en', 'fr', 'ar'],
    });
    expect(api.current('theme:thm_01JSHOP')?.tokens_dark).not.toHaveProperty('color-muted');

    // The next save sends the ETag of the response.
    await tabTo(page, page.getByLabel('Name'));
    await replaceText(page, 'Web shop 2');
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Web shop 2')).toBeVisible();
    const second = requestsOf(api, 'PATCH', THEME)[1];
    expect(second?.headers['if-match']).toBe('"v2"');
    expect(second?.body).toEqual({ name: 'Web shop 2' });
  });

  test('a person removes the dark colors and the client: the patch sends null', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/thm_01JSHOP');
    await page.getByLabel('Client ID').fill('');
    for (const token of ['color-primary', 'color-primary-contrast', 'color-text', 'color-muted', 'color-background', 'color-surface']) {
      await page.locator(`#dark-${token}`).fill('');
    }
    await page.getByLabel('Text overrides').fill('{"en": {"sign_in.title": "Welcome to the shop"}}');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    expect(requestsOf(api, 'PATCH', THEME)[0]?.body).toEqual({ client_id: null, tokens_dark: null, texts: { fr: null } });
    await expect(page.locator('.properties').getByText('All clients (default theme of the tenant)')).toBeVisible();
  });

  test('a 412 response keeps the input, and the reload action loads the current version', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/thm_01JSHOP');
    // A different person renames the theme after the read.
    api.changeBehind('theme:thm_01JSHOP', { name: 'Shop (changed by Ada)' });
    await tabTo(page, page.getByLabel('Name'));
    await replaceText(page, 'Shop (my change)');
    await page.keyboard.press('Enter');

    const alert = page.getByRole('alert');
    await expect(alert).toBeFocused();
    await expect(alert).toContainText('Another person or process changed this item after you opened it.');
    await expect(alert).toContainText('Your changes are not saved. They stay in the form until you reload the item.');
    await expect(alert).toContainText('The reload replaces the values in the form, thus your changes are lost.');
    await expect(page.getByLabel('Name')).toHaveValue('Shop (my change)');
    expect(requestsOf(api, 'PATCH', THEME)[0]?.headers['if-match']).toBe('"v1"');
    await expectNoAxeViolations(page);

    await pressTab(page);
    await expect(alert.getByRole('button', { name: 'Reload the current version' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByLabel('Name')).toHaveValue('Shop (changed by Ada)');
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByRole('status').filter({ hasText: 'The current version is loaded.' })).toBeVisible();
    await expect(h1(page, 'Shop (changed by Ada)')).toBeVisible();

    // The save after the reload sends the new ETag.
    await replaceText(page, 'Shop (my change)');
    await page.keyboard.press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    expect(requestsOf(api, 'PATCH', THEME)[1]?.headers['if-match']).toBe('"v2"');
  });

  test('the Admin API refuses colors with too little contrast: each pair shows with its ratio', async ({ page }) => {
    await openConfigPage(page, 'themes/thm_01JSHOP', [{ method: 'PATCH', path: /themes/, status: 400, body: contrastRefusal }]);
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    const alert = page.locator('#form-error');
    await expect(alert).toHaveRole('alert');
    await expect(alert).toContainText('The changes are not saved.');
    const pairs = alert.getByRole('list', { name: 'These color pairs do not have the contrast of WCAG 2.2 level AA:' });
    await expect(pairs.getByRole('listitem')).toHaveText([
      'Dark colors: color-muted on color-surface has a contrast of 3.2:1. The minimum is 4.5:1.',
      'Light colors: color-border on color-surface has a contrast of 2.41:1. The minimum is 3:1.',
    ]);
    // The focus goes to the first field with an error. Each field shows its pair.
    await expect(page.locator('#light-color-border')).toBeFocused();
    await expect(page.locator('#light-color-border')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#dark-color-muted-error')).toContainText('color-muted on color-surface has a contrast of 3.2:1');
    await expectNoAxeViolations(page);
  });

  test('a person deletes a theme with the keyboard only', async ({ page }) => {
    const api = await openConfigPage(page, 'themes/thm_01JSHOP');
    await tabTo(page, page.getByRole('button', { name: 'Delete theme' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Delete the theme Web shop? You cannot undo the delete.')).toBeFocused();
    expect(requestsOf(api, 'DELETE', THEME)).toHaveLength(0);
    await expectNoAxeViolations(page);

    // Cancel moves the focus back, and deletes nothing.
    await pressTab(page);
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Delete theme' })).toBeFocused();

    await page.keyboard.press('Enter');
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Delete theme' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The theme is deleted.' })).toBeFocused();
    expect(requestsOf(api, 'DELETE', THEME)).toHaveLength(1);
    await expect(page.getByRole('link', { name: 'Go to the list of themes' })).toHaveAttribute('href', tenantHash('themes'));
    await expectNoAxeViolations(page);
  });

  test('a failed delete shows the problem', async ({ page }) => {
    await openConfigPage(page, 'themes/thm_01JSHOP', [
      { method: 'DELETE', path: /themes/, status: 403, body: problem(403, 'The key cannot delete themes.', 'forbidden') },
    ]);
    await page.getByRole('button', { name: 'Delete theme' }).press('Enter');
    await page.getByRole('button', { name: 'Delete theme' }).press('Enter');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The item is not deleted.');
    await expect(alert).toContainText('forbidden');
    await expect(page.locator('#theme-delete-error')).toBeFocused();
  });
});

test.describe('risk policy', () => {
  test('a person changes the risk policy with the keyboard only: the PUT sends each member and If-Match', async ({ page }) => {
    const api = await openConfigPage(page, 'risk-policy');
    await expect(h1(page, 'Risk policy')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Risk policy' })).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    const ip = page.getByRole('group', { name: 'Flow submits from one IP address' });
    await expect(ip.getByLabel('Window (seconds)')).toHaveValue('60');
    await tabTo(page, ip.getByLabel('Block from'));
    await replaceText(page, '80');
    await tabTo(page, page.getByLabel('Delay (milliseconds)'));
    await replaceText(page, '2000');
    await page.keyboard.press('Enter');

    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const [put] = requestsOf(api, 'PUT', RISK);
    expect(put?.headers['if-match']).toBe('"v1"');
    expect(put?.body).toEqual({
      ip_velocity: { window_seconds: 60, delay_threshold: 20, block_threshold: 80 },
      identifier_velocity: { window_seconds: 900, delay_threshold: 6, block_threshold: 12 },
      ip_identifiers: { window_seconds: 600, delay_threshold: 5, block_threshold: 10 },
      code_guessing: { max_failures: 5, lock_seconds: 900, free_codes: 3, max_code_wait_seconds: 7200 },
      delay_ms: 2000,
    });
  });

  test('the form checks the numbers, and an empty optional field uses the default of the server', async ({ page }) => {
    const api = await openConfigPage(page, 'risk-policy');
    const ip = page.getByRole('group', { name: 'Flow submits from one IP address' });
    await ip.getByLabel('Window (seconds)').fill('0');
    await page.getByLabel('Delay (milliseconds)').fill('20000');
    await page.getByLabel('Codes without a wait').fill('');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(ip.getByLabel('Window (seconds)')).toBeFocused();
    await expect(page.locator('#ip_velocity-window_seconds-error')).toHaveText('Error: Type a whole number of 1 or more.');
    await expect(page.locator('#delay_ms-error')).toHaveText('Error: Type a whole number from 0 to 10000.');
    expect(requestsOf(api, 'PUT', RISK)).toHaveLength(0);

    await ip.getByLabel('Window (seconds)').fill('30');
    await page.getByLabel('Delay (milliseconds)').fill('1000');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const body = requestsOf(api, 'PUT', RISK)[0]?.body as { code_guessing: Record<string, number> };
    expect(body.code_guessing).toEqual({ max_failures: 5, lock_seconds: 900, max_code_wait_seconds: 7200 });
  });

  test('a field error of the Admin API goes to its field', async ({ page }) => {
    await openConfigPage(page, 'risk-policy', [
      {
        method: 'PUT',
        path: /risk-policy/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/identifier_velocity/block_threshold', code: 'out_of_range', detail: 'the minimum is 1' }],
        }),
      },
    ]);
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    const field = page.getByRole('group', { name: 'Flow submits for one identifier' }).getByLabel('Block from');
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#form-error')).toContainText('The changes are not saved.');
  });

  test('a 412 response on the PUT shows the reload action', async ({ page }) => {
    const api = await openConfigPage(page, 'risk-policy');
    api.changeBehind('risk-policy', { delay_ms: 500 });
    await page.getByLabel('Delay (milliseconds)').fill('2500');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByLabel('Delay (milliseconds)')).toHaveValue('2500');
    await page.getByRole('button', { name: 'Reload the current version' }).press('Enter');
    await expect(page.getByLabel('Delay (milliseconds)')).toHaveValue('500');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

test.describe('flow definitions', () => {
  test('the list shows each flow type with its methods', async ({ page }) => {
    await openConfigPage(page, 'flow-definitions');
    await expect(h1(page, 'Flow definitions')).toBeVisible();
    const table = page.getByRole('table', { name: 'Flow definitions' });
    await expect(table.getByRole('row')).toHaveCount(6);
    await expect(table.getByRole('link', { name: 'Sign-in' })).toHaveAttribute('href', tenantHash('flow-definitions/sign_in'));
    await expect(table.getByRole('row', { name: /Settings/ })).toContainText('Passkey, Authenticator app (TOTP), Recovery code');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('one failed read of a flow type shows the error, and no table', async ({ page }) => {
    await openConfigPage(page, 'flow-definitions', [
      { path: /flow-definitions\/settings$/, status: 404, body: problem(404, 'Not found.', 'not_found') },
    ]);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the flow definitions.');
    await expect(alert).toContainText('not_found');
    await expect(page.getByRole('table', { name: 'Flow definitions' })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('a person changes the sequence of the methods with the keyboard only', async ({ page }) => {
    const api = await openConfigPage(page, 'flow-definitions/sign_in');
    await expect(h1(page, 'Flow definition: Sign-in')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    const methods = page.getByRole('group', { name: 'Methods' });
    // Preview 3 adds password, sms_code and magic_link (admin.modules.spec.ts).
    await expect(methods.getByRole('checkbox')).toHaveCount(5);

    await tabTo(page, page.getByRole('button', { name: 'Move Email code up' }));
    await page.keyboard.press('Enter');
    // The focus stays on the button of the method that moved.
    await expect(page.getByRole('button', { name: 'Move Email code up' })).toBeFocused();
    await expect(methods.getByRole('listitem').first()).toContainText('Email code');
    await expect(page.getByRole('button', { name: 'Move Email code up' })).toHaveAttribute('aria-disabled', 'true');

    await tabTo(page, page.getByLabel('Start a registration for an unknown identifier'));
    await page.keyboard.press('Space');
    await tabTo(page, page.getByLabel('Passkey after a registration'));
    // Typed letters select an item of a closed list, in each engine.
    await page.keyboard.type('Do not');
    await expect(page.getByLabel('Passkey after a registration')).toHaveValue('skip');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');

    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const [put] = requestsOf(api, 'PUT', SIGN_IN_FLOW);
    expect(put?.headers['if-match']).toBe('"v1"');
    expect(put?.body).toEqual({ enabled: true, methods: ['email_code', 'passkey'], registration_enabled: false, passkey_enrollment: 'skip' });
  });

  test('a flow needs a method, and a new method goes to the end', async ({ page }) => {
    const api = await openConfigPage(page, 'flow-definitions/settings');
    await expect(h1(page, 'Flow definition: Settings')).toBeVisible();
    const methods = page.getByRole('group', { name: 'Methods' });
    await expect(methods.getByRole('checkbox')).toHaveCount(4);
    // The page shows no registration fields for the flow `settings`.
    await expect(page.getByLabel('Passkey after a registration')).toHaveCount(0);
    await methods.getByLabel(/Security key/).press('Space');
    await expect(methods.getByRole('listitem').nth(3)).toContainText('Security key');
    for (const name of [/Passkey/, /Authenticator app/, /Recovery code/, /Security key/]) {
      await methods.getByLabel(name).press('Space');
    }
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(methods).toBeFocused();
    await expect(page.locator('#methods-error')).toHaveText('Error: Select one method or more.');
    expect(requestsOf(api, 'PUT', /flow-definitions/)).toHaveLength(0);

    await methods.getByLabel(/Recovery code/).press('Space');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    expect(requestsOf(api, 'PUT', /flow-definitions\/settings/)[0]?.body).toEqual({ enabled: true, methods: ['recovery_code'], registration_enabled: false });
  });

  test('an unknown flow type is not a page', async ({ page }) => {
    await signIn(page);
    await mockConfigApi(page);
    await page.goto(`/${tenantHash('flow-definitions/magic_link')}`);
    await expect(h1(page, 'Page not found')).toBeVisible();
  });
});

test.describe('webhooks', () => {
  test('the list shows each webhook', async ({ page }) => {
    await openConfigPage(page, 'webhooks');
    await expect(h1(page, 'Webhooks')).toBeVisible();
    const table = page.getByRole('table', { name: 'Webhooks' });
    await expect(table.getByRole('link', { name: 'https://crm.example.com/hooks/oathid' })).toHaveAttribute('href', tenantHash('webhooks/whk_01JCRM'));
    await expect(table.getByRole('row', { name: /siem/ })).toContainText('1 event types');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person creates a webhook with the keyboard only, and sees the secret one time', async ({ page }) => {
    const api = await openConfigPage(page, 'webhooks/new');
    await expect(h1(page, 'Create a webhook')).toBeVisible();
    await expectKeyboardFocusVisible(page);
    await tabTo(page, page.getByLabel('URL'));
    await page.keyboard.type('https://hooks.example.com/oathid');
    await tabTo(page, page.getByLabel(/An identity is created/));
    await page.keyboard.press('Space');
    await tabTo(page, page.getByLabel(/A session is revoked/));
    await page.keyboard.press('Space');
    await tabTo(page, page.getByLabel('Description'));
    await page.keyboard.type('Audit copy');
    await tabTo(page, page.getByRole('button', { name: 'Create webhook' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The webhook is created.' })).toBeFocused();
    await expect(page.locator('#webhook-secret')).toHaveText('whsec_dGVzdC1zZWNyZXQtNGY4YTJjMWU5YjdkNmE1Zg==');
    await expect(page.getByText('Copy the signing secret now.')).toBeVisible();
    const [post] = requestsOf(api, 'POST', `/tenants/${TENANT}/webhooks`);
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({
      url: 'https://hooks.example.com/oathid',
      event_types: ['oathid.identity.created', 'oathid.session.revoked'],
      enabled: true,
      description: 'Audit copy',
    });
    await expectNoAxeViolations(page);
  });

  test('the create form needs a URL and an event type', async ({ page }) => {
    const api = await openConfigPage(page, 'webhooks/new');
    await page.getByRole('button', { name: 'Create webhook' }).press('Enter');
    await expect(page.getByLabel('URL')).toBeFocused();
    await expect(page.locator('#url-error')).toHaveText('Error: Type a URL.');
    await expect(page.locator('#event_types-error')).toHaveText('Error: Select one event type or more.');
    await page.getByLabel('URL').fill('ftp://files.example.com');
    await page.getByRole('button', { name: 'Create webhook' }).press('Enter');
    await expect(page.locator('#url-error')).toContainText('Type a full URL');
    expect(requestsOf(api, 'POST', /webhooks/)).toHaveLength(0);
    await expectNoAxeViolations(page);
  });

  test('a person updates a webhook and sends a test event with the keyboard only', async ({ page }) => {
    const api = await openConfigPage(page, 'webhooks/whk_01JCRM');
    await expect(h1(page, 'https://crm.example.com/hooks/oathid')).toBeVisible();
    await expect(page.getByLabel(/An identity is created/)).toBeChecked();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await tabTo(page, page.getByLabel(/An identity is deleted/));
    await page.keyboard.press('Space');
    await tabTo(page, page.getByLabel('Description'));
    await replaceText(page, 'Sync new identities');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const [patch] = requestsOf(api, 'PATCH', WEBHOOK);
    expect(patch?.headers['if-match']).toBe('"v1"');
    expect(patch?.headers['content-type']).toBe('application/merge-patch+json');
    expect(patch?.body).toEqual({ event_types: ['oathid.identity.created'], description: 'Sync new identities' });

    await tabTo(page, page.getByRole('button', { name: 'Send a test event' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The test event evt_01JTEST1 is in the outbox.' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The test event evt_01JTEST2 is in the outbox.' })).toBeVisible();
    const tests = requestsOf(api, 'POST', `${WEBHOOK}/test`);
    expect(tests).toHaveLength(2);
    expect(tests[0]?.headers['idempotency-key']).toMatch(UUID);
    expect(tests[1]?.headers['idempotency-key']).not.toBe(tests[0]?.headers['idempotency-key']);
  });

  test('a failed test event shows the problem', async ({ page }) => {
    await openConfigPage(page, 'webhooks/whk_01JCRM', [
      { method: 'POST', path: /\/test$/, status: 429, body: problem(429, 'Too many requests.', 'rate_limited') },
    ]);
    await page.getByRole('button', { name: 'Send a test event' }).press('Enter');
    await expect(page.getByRole('alert')).toContainText('The test event is not sent.');
    await expect(page.getByRole('alert')).toContainText('rate_limited');
  });

  test('a 412 response on the webhook PATCH shows the reload action', async ({ page }) => {
    const api = await openConfigPage(page, 'webhooks/whk_01JCRM');
    api.changeBehind('webhook:whk_01JCRM', { enabled: false });
    await page.getByLabel('Description').fill('Mine');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByRole('alert')).toBeFocused();
    await page.getByRole('button', { name: 'Reload the current version' }).press('Enter');
    await expect(page.getByLabel('Enabled')).not.toBeChecked();
    await expect(page.getByLabel('Description')).toHaveValue('Sync identities to the CRM');
  });

  test('a person deletes a webhook with the keyboard only', async ({ page }) => {
    const api = await openConfigPage(page, 'webhooks/whk_01JCRM');
    await tabTo(page, page.getByRole('button', { name: 'Delete webhook' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Delete the webhook for https://crm.example.com/hooks/oathid? You cannot undo the delete.')).toBeFocused();
    await pressTab(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The webhook is deleted.' })).toBeFocused();
    expect(requestsOf(api, 'DELETE', WEBHOOK)).toHaveLength(1);
  });
});

test('without an ETag, the page sends no update and shows the reload action', async ({ page }) => {
  // A proxy removed the ETag of the first read. The update cannot send If-Match, thus the page does not send it.
  const api = await openConfigPage(page, 'risk-policy', [{ method: 'GET', path: /risk-policy$/, status: 200, body: riskPolicyFixture(), times: 1 }]);
  await page.getByLabel('Delay (milliseconds)').fill('2500');
  await page.getByRole('button', { name: 'Save changes' }).press('Enter');
  const alert = page.getByRole('alert');
  await expect(alert).toBeFocused();
  await expect(alert).toContainText('The server did not give the version of this item.');
  await expect(page.getByLabel('Delay (milliseconds)')).toHaveValue('2500');
  expect(requestsOf(api, 'PUT', RISK)).toHaveLength(0);
  await expectNoAxeViolations(page);

  // The reload gets the ETag. The save after it sends If-Match.
  await page.getByRole('button', { name: 'Reload the current version' }).press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save changes' }).press('Enter');
  await expect(page.getByText('The changes are saved.')).toBeVisible();
  expect(requestsOf(api, 'PUT', RISK)[0]?.headers['if-match']).toBe('"v1"');
});

test('a 428 response shows the reload action', async ({ page }) => {
  await openConfigPage(page, 'webhooks/whk_01JCRM', [
    { method: 'PATCH', path: /webhooks/, status: 428, body: problem(428, 'The request must send the If-Match header.', 'precondition_required') },
  ]);
  await page.getByRole('button', { name: 'Save changes' }).press('Enter');
  await expect(page.getByRole('alert')).toBeFocused();
  await expect(page.getByRole('alert')).toContainText('The server did not give the version of this item.');
  await expect(page.getByRole('button', { name: 'Reload the current version' })).toBeVisible();
});

// The gates of each new screen (screen-gates.ts): axe-core in the light, dark and
// forced-colors modes and in ar-XB, the right-to-left layout without overflow, also at
// 320 px, and en-XA. The admin app has hash routes, and the gates add ?locale= to the path.
// Thus each screen opens "/" and an init script sets the hash before the app starts.
function adminScreen(name: string, path: string, ready: (page: Page) => Promise<void>, overrides: Parameters<typeof mockConfigApi>[1] = []): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await mockConfigApi(page, overrides);
      await page.addInitScript((hash) => {
        if (!location.hash) history.replaceState(null, '', hash);
      }, tenantHash(path));
    },
    ready: async (page) => {
      await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
      await ready(page);
    },
  };
}

const visible = (selector: string) => async (page: Page) => {
  await expect(page.locator(selector).first()).toBeVisible();
};

describeScreenGates('admin configuration pages', [
  adminScreen('themes', 'themes', visible('main table')),
  adminScreen('create theme', 'themes/new', visible('main form .preview-page')),
  adminScreen('theme', 'themes/thm_01JSHOP', visible('main .preview-logo')),
  adminScreen('theme with low contrast in the preview', 'themes/thm_01JSHOP', async (page) => {
    await page.locator('#light-color-muted').fill('#999999');
    await expect(page.locator('.preview-blocked')).toBeVisible();
  }),
  adminScreen(
    'theme refused for contrast',
    'themes/thm_01JSHOP',
    async (page) => {
      await page.locator('#name').press('Enter');
      await expect(page.locator('#form-error .contrast-list li')).toHaveCount(2);
    },
    [{ method: 'PATCH', path: /themes/, status: 400, body: contrastRefusal }],
  ),
  adminScreen(
    'theme update conflict',
    'themes/thm_01JSHOP',
    async (page) => {
      await page.locator('#name').press('Enter');
      await expect(page.locator('#conflict-alert')).toBeVisible();
    },
    [{ method: 'PATCH', path: /themes/, status: 412, body: problem(412, 'The resource changed.', 'precondition_failed') }],
  ),
  adminScreen('theme delete question', 'themes/thm_01JSHOP', async (page) => {
    await page.locator('#theme-delete-heading ~ button').press('Enter');
    await expect(page.locator('#theme-delete-question')).toBeFocused();
  }),
  adminScreen('risk policy', 'risk-policy', visible('main form')),
  adminScreen('risk policy saved', 'risk-policy', async (page) => {
    await page.locator('#delay_ms').press('Enter');
    await expect(page.locator('main p.status:not(:empty)')).toHaveCount(1);
  }),
  adminScreen('flow definitions', 'flow-definitions', visible('main table')),
  adminScreen('flow definition', 'flow-definitions/sign_in', visible('main .method-list')),
  adminScreen('flow definition with an error', 'flow-definitions/verification', async (page) => {
    await page.locator('#method-email_code').press('Space');
    await page.locator('#method-email_code').press('Enter');
    await expect(page.locator('#methods-error')).toBeVisible();
  }),
  adminScreen('webhooks', 'webhooks', visible('main table')),
  adminScreen('create webhook', 'webhooks/new', visible('main form')),
  adminScreen('webhook created', 'webhooks/new', async (page) => {
    await page.locator('#url').fill('https://hooks.example.com/a');
    await page.locator('#event-oathid\\.flow\\.failed').press('Space');
    await page.locator('#url').press('Enter');
    await expect(page.locator('#webhook-secret')).toBeVisible();
  }),
  adminScreen('webhook', 'webhooks/whk_01JCRM', visible('main #webhook-test-heading')),
  adminScreen('webhook test event sent', 'webhooks/whk_01JCRM', async (page) => {
    await page.locator('#webhook-test-heading ~ .form-actions button').press('Enter');
    await expect(page.locator('#webhook-test-heading ~ .form-actions [role="status"]:not(:empty)')).toBeVisible();
  }),
]);
