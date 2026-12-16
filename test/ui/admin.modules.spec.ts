import { expect, test, type Page } from '@playwright/test';
import { replaceText, tabTo } from './admin-config-fixtures';
import {
  ACCOUNT_SID,
  mockModulesApi,
  modulesScreen,
  openModulesPage,
  principal,
  problem,
  refused,
  requestsOf,
  settled,
  signIn,
  T,
  TENANT,
} from './admin-modules-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { pressTab } from './browsers';
import { describeScreenGates } from './screen-gates';

// The module configuration and the secrets of a tenant (oathid/sdk-node#79), the new methods
// of the flow definitions, and the warnings of a tenant. The tests mock the Admin API with
// page.route (admin-modules-fixtures.ts). The keyboard tests use pressTab, Enter, Space and
// typed text only, no click().

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
/** A field by its ID. The IDs of the module fields have dots, thus the locator does not use a CSS ID selector. */
const byId = (page: Page, id: string) => page.locator(`[id="${id}"]`);
const TENANT_PATH = `/tenants/${TENANT}`;
const slotGroup = (page: Page, slot: string) => page.getByRole('group', { name: slot, exact: true });
const moduleSelect = (page: Page, slot: string) => slotGroup(page, slot).getByLabel('Module', { exact: true });

test.describe('modules', () => {
  test('the page shows the module of each slot and the form of the module from its JSON Schema', async ({ page }) => {
    await openModulesPage(page, 'modules');
    await expect(h1(page, 'Modules')).toBeVisible();
    await expect(page).toHaveTitle('Modules - OathID Admin');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Modules' })).toHaveAttribute('aria-current', 'page');

    // The key driver cannot change: the page shows its module without a select.
    const keys = slotGroup(page, 'keys.driver');
    await expect(keys.getByRole('combobox')).toHaveCount(0);
    await expect(keys).toContainText('Local keys (keys.local), built-in');
    await expect(keys).toContainText('The key driver of a tenant cannot change after the creation of the tenant.');
    await expect(keys).toContainText('This module has no configuration.');

    await expect(moduleSelect(page, 'email.sender')).toHaveValue('email.smtp');
    // The select offers the permitted modules only: sms.console is not permitted.
    const sms = moduleSelect(page, 'sms.provider');
    await expect(sms).toHaveValue('sms.twilio');
    await expect(sms.locator('option')).toHaveText(['Twilio (sms.twilio)', 'HTTP gateway (sms.http)']);
    await expect(slotGroup(page, 'sms.provider')).toContainText('This slot has no built-in module.');
    // A module without a slot, for example a social connector, has no form.
    await expect(page.getByText('social.google')).toHaveCount(0);

    // The form of the Twilio module: the title and the description of the schema are English texts of the server.
    const config = page.getByRole('group', { name: 'Configuration of Twilio' });
    const sid = config.getByLabel('Account SID');
    await expect(sid).toHaveValue(ACCOUNT_SID);
    await expect(sid).toHaveAttribute('aria-required', 'true');
    await expect(config.locator('label[for="config-sms.provider-account_sid"] [lang="en"]')).toHaveText('Account SID');
    await expect(config.locator('[id="config-sms.provider-account_sid-hint"] [lang="en"]')).toHaveText('The SID of the Twilio account.');
    // A member with x-oathid-secret is a select of the names of the secrets, never a value.
    const token = config.getByLabel('Auth token');
    await expect(token).toHaveJSProperty('tagName', 'SELECT');
    await expect(token).toHaveValue('twilio_auth_token');
    await expect(token.locator('option')).toHaveText(['Select a secret', 'twilio_auth_token', 'sms_api_token']);
    await expect(config.getByRole('link', { name: 'Go to the secrets of the tenant' })).toHaveAttribute('href', `${T}/secrets`);
    await expect(config.getByLabel('Messaging service SID')).toHaveValue('');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person selects a different module and sets its configuration with the keyboard only', async ({ page }) => {
    const api = await openModulesPage(page, 'modules');
    await tabTo(page, moduleSelect(page, 'sms.provider'));
    // Typed letters select an item of a closed list, in each engine.
    await page.keyboard.type('HTTP');
    await expect(moduleSelect(page, 'sms.provider')).toHaveValue('sms.http');

    // The form changes to the fields of the HTTP gateway, with the defaults of its schema.
    const config = page.getByRole('group', { name: 'Configuration of HTTP gateway' });
    await expect(config.getByLabel('HTTP method')).toHaveValue('POST');
    await expect(config.getByLabel('Timeout')).toHaveValue('2000');
    await expect(config.getByLabel('Timeout')).toHaveAttribute('inputmode', 'numeric');
    await expect(config.getByLabel('Send again after a failure')).toBeChecked();
    await expect(byId(page, 'config-sms.provider-url-hint')).toContainText('The module connects only to the host of this value.');
    await expect(byId(page, 'config-sms.provider-timeout_ms-hint')).toHaveText('A whole number. The minimum is 100. The maximum is 10,000. Default: 2,000.');
    await pressTab(page);
    await expect(config.getByLabel('Endpoint URL')).toBeFocused();
    await page.keyboard.type('https://sms.example.com/send');
    await tabTo(page, config.getByLabel('API token'));
    await page.keyboard.type('sms');
    await expect(config.getByLabel('API token')).toHaveValue('sms_api_token');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeFocused();
    const [patch] = requestsOf(api, 'PATCH', TENANT_PATH);
    expect(patch?.headers['if-match']).toBe('"v1"');
    expect(patch?.headers['content-type']).toBe('application/merge-patch+json');
    // A merge patch: null removes the members of the Twilio configuration. The members with the default stay out.
    expect(patch?.body).toEqual({
      settings: {
        modules: { 'sms.provider': 'sms.http' },
        module_config: { 'sms.provider': { account_sid: null, auth_token: null, url: 'https://sms.example.com/send', token: 'sms_api_token' } },
      },
    });
    expect((api.tenant().settings as Record<string, unknown>).module_config).toEqual({
      'sms.provider': { url: 'https://sms.example.com/send', token: 'sms_api_token' },
    });

    // The next save sends the ETag of the response, and only the change.
    await tabTo(page, config.getByLabel('Timeout'));
    await replaceText(page, '3000');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    const second = requestsOf(api, 'PATCH', TENANT_PATH)[1];
    expect(second?.headers['if-match']).toBe('"v2"');
    expect(second?.body).toEqual({ settings: { module_config: { 'sms.provider': { timeout_ms: 3000 } } } });
  });

  test('the form checks each value of the schema before the request', async ({ page }) => {
    const api = await openModulesPage(page, 'modules');
    const sid = byId(page, 'config-sms.provider-account_sid');
    await sid.fill('XX12');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(sid).toBeFocused();
    await expect(byId(page, 'config-sms.provider-account_sid-error')).toHaveText('Error: The value does not agree with the pattern ^AC[A-Za-z0-9_]+$.');
    await expect(sid).toHaveAttribute('aria-invalid', 'true');
    await expect(sid).toHaveAttribute('aria-describedby', 'config-sms.provider-account_sid-hint config-sms.provider-account_sid-error');

    await moduleSelect(page, 'sms.provider').selectOption('sms.http');
    await byId(page, 'config-sms.provider-url').fill('sms.example.com');
    await byId(page, 'config-sms.provider-timeout_ms').fill('50');
    await byId(page, 'config-sms.provider-rate').fill('fast');
    await byId(page, 'config-sms.provider-contact').fill('ops');
    await byId(page, 'config-sms.provider-sender').fill('ab');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(byId(page, 'config-sms.provider-url')).toBeFocused();
    const errors = {
      url: 'Type a full URL, for example https://sms.example.com/send.',
      timeout_ms: 'The minimum is 100.',
      rate: 'Type a number.',
      token: 'Select a value.',
      contact: 'Type an email address.',
      sender: 'Type 3 characters or more.',
    };
    for (const [name, text] of Object.entries(errors)) {
      await expect(byId(page, `config-sms.provider-${name}-error`)).toHaveText(`Error: ${text}`);
    }
    await expectNoAxeViolations(page);
    expect(requestsOf(api, 'PATCH', TENANT_PATH)).toHaveLength(0);
  });

  test('a field error of the Admin API goes to its field', async ({ page }) => {
    const refusal = problem(400, 'The request is not valid.', 'validation_failed', {
      errors: [
        { pointer: '/settings/modules/email.sender', code: 'not_permitted', detail: 'the module operates only in the dev role' },
        { pointer: '/settings/module_config/sms.provider', code: 'invalid', detail: "missing property 'auth_token'" },
        { pointer: '/settings/module_config/sms.provider/account_sid', code: 'invalid', detail: 'does not match pattern' },
        { pointer: '/settings/sms_countries', code: 'required', detail: 'give at least one region' },
      ],
    });
    await openModulesPage(page, 'modules', { overrides: [{ method: 'PATCH', path: /^\/tenants\/[^/]+$/, status: 400, body: refusal }] });
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(moduleSelect(page, 'email.sender')).toBeFocused();
    await expect(byId(page, 'module-email.sender-error')).toHaveText('Error: the module operates only in the dev role (not_permitted)');
    const group = byId(page, 'config-sms.provider');
    await expect(group).toHaveAttribute('aria-describedby', 'config-sms.provider-error');
    await expect(byId(page, 'config-sms.provider-error')).toHaveText("Error: missing property 'auth_token' (invalid)");
    await expect(byId(page, 'config-sms.provider-account_sid-error')).toHaveText('Error: does not match pattern (invalid)');
    // A pointer without a field of the page shows in the problem.
    const alert = page.locator('#form-error');
    await expect(alert).toContainText('The changes are not saved.');
    await expect(alert).toContainText('/settings/sms_countries');
    await expectNoAxeViolations(page);
  });

  test('a 412 response keeps the input, and the reload action loads the current version', async ({ page }) => {
    const api = await openModulesPage(page, 'modules');
    // A different person changes the configuration after the read.
    api.changeBehind({ settings: { module_config: { 'sms.provider': { messaging_service_sid: 'MG-other' } } } });
    const field = byId(page, 'config-sms.provider-messaging_service_sid');
    await tabTo(page, field);
    await page.keyboard.type('MG-mine');
    await page.keyboard.press('Enter');

    const alert = page.getByRole('alert');
    await expect(alert).toBeFocused();
    await expect(alert).toContainText('Another person or process changed this item after you opened it.');
    await expect(alert).toContainText('Your changes are not saved. They stay in the form until you reload the item.');
    await expect(field).toHaveValue('MG-mine');
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[0]?.headers['if-match']).toBe('"v1"');
    await expectNoAxeViolations(page);

    await pressTab(page);
    await expect(alert.getByRole('button', { name: 'Reload the current version' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(field).toHaveValue('MG-other');
    await expect(page.getByRole('status').filter({ hasText: 'The current version is loaded.' })).toBeVisible();

    // The save after the reload sends the new ETag.
    await field.fill('MG-mine');
    await field.press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const second = requestsOf(api, 'PATCH', TENANT_PATH)[1];
    expect(second?.headers['if-match']).toBe('"v2"');
    expect(second?.body).toEqual({ settings: { module_config: { 'sms.provider': { messaging_service_sid: 'MG-mine' } } } });
  });

  test('a stored name of a secret that the tenant does not have stays in the select', async ({ page }) => {
    await openModulesPage(page, 'modules', {
      tenant: (tenant) => {
        tenant.settings.module_config['sms.provider'].auth_token = 'old_token';
      },
    });
    const token = byId(page, 'config-sms.provider-auth_token');
    await expect(token).toHaveValue('old_token');
    await expect(token.locator('option:checked')).toHaveText('old_token (not found)');
  });

  test('a slot without a module offers "No module", and a module that is not permitted stays selected', async ({ page }) => {
    await openModulesPage(page, 'modules', {
      tenant: (tenant) => {
        delete (tenant.settings.modules as Record<string, string>)['sms.provider'];
        (tenant.settings as Record<string, unknown>).module_config = {};
      },
    });
    const sms = moduleSelect(page, 'sms.provider');
    await expect(sms).toHaveValue('');
    await expect(sms.locator('option')).toHaveText(['No module', 'Twilio (sms.twilio)', 'HTTP gateway (sms.http)']);
    await expect(slotGroup(page, 'sms.provider')).toContainText('Select a module to set its configuration.');
  });
});

test.describe('secrets', () => {
  test('the list shows the name and the times of each secret, never a value', async ({ page }) => {
    await openModulesPage(page, 'secrets');
    await expect(h1(page, 'Secrets')).toBeVisible();
    await expect(page).toHaveTitle('Secrets - OathID Admin');
    const table = page.getByRole('table', { name: 'Secrets' });
    await expect(table.getByRole('columnheader')).toHaveText(['Name', 'Value', 'Last change', 'Created', 'Actions']);
    await expect(table.getByRole('row')).toHaveCount(3);
    await expect(table.getByRole('row', { name: /twilio_auth_token/ }).getByRole('cell')).toContainText([
      'twilio_auth_token',
      'Set',
      // The format of a time differs between the browser engines, for example "Dec 2, 2026 at 09:30:00 UTC" in WebKit.
      /Dec 2, 2026.*09:30:00 UTC/,
      /Dec 1, 2026.*09:00:00 UTC/,
    ]);
    await expect(page.locator('#secret-value')).toHaveAttribute('type', 'password');
    await expect(page.locator('#secret-value')).toHaveAttribute('autocomplete', 'new-password');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page, 80);
  });

  test('a person sets a secret with the keyboard only, and the page never shows the value after the save', async ({ page }) => {
    const value = 'S3cr3t-V4lue-9f2c-ä';
    const api = await openModulesPage(page, 'secrets');
    await tabTo(page, page.getByLabel('Name'));
    await page.keyboard.type('sms_gateway_key');
    await pressTab(page);
    await expect(page.locator('#secret-value')).toBeFocused();
    await page.keyboard.type(value);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('status').filter({ hasText: 'The secret sms_gateway_key is set.' })).toBeVisible();
    const [put] = requestsOf(api, 'PUT', `${TENANT_PATH}/secrets/sms_gateway_key`);
    expect(put?.body).toEqual({ value });
    expect(api.secrets().find((s) => s.name === 'sms_gateway_key')?.value).toBe(value);
    // The form is empty, and the list shows the new secret as "Set".
    await expect(page.locator('#secret-value')).toHaveValue('');
    await expect(page.getByLabel('Name')).toHaveValue('');
    await expect(page.getByRole('row', { name: /sms_gateway_key/ })).toContainText('Set');
    // No part of the page has the value: not the text, not an attribute, not an input, not the storage.
    const found = await page.evaluate((secret) => {
      const inputs = Array.from(document.querySelectorAll('input, textarea, select')).map((el) => (el as HTMLInputElement).value);
      return {
        html: document.documentElement.outerHTML.includes(secret),
        inputs: inputs.some((v) => v.includes(secret)),
        storage: JSON.stringify({ ...sessionStorage, ...localStorage }).includes(secret),
      };
    }, value);
    expect(found).toEqual({ html: false, inputs: false, storage: false });
    await expect(page.getByText(value)).toHaveCount(0);
  });

  test('"Set a new value" puts the name in the form, and the PUT replaces the value', async ({ page }) => {
    const api = await openModulesPage(page, 'secrets');
    await tabTo(page, page.getByRole('button', { name: 'Set a new value of twilio_auth_token' }));
    await page.keyboard.press('Enter');
    await expect(page.locator('#secret-value')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveValue('twilio_auth_token');
    await page.keyboard.type('new-twilio-token');
    await page.keyboard.press('Enter');
    await expect(page.getByText('The secret twilio_auth_token is set.')).toBeVisible();
    expect(requestsOf(api, 'PUT', `${TENANT_PATH}/secrets/twilio_auth_token`)).toHaveLength(1);
    // The row shows the time of the change. The list has no new row.
    await expect(page.getByRole('table', { name: 'Secrets' }).getByRole('row')).toHaveCount(3);
    await expect(page.getByRole('row', { name: /twilio_auth_token/ })).toContainText(/Dec 15, 2026.*10:00:00 UTC/);
  });

  test('the form checks the name and the value, and shows the refusal of the server', async ({ page }) => {
    const api = await openModulesPage(page, 'secrets', {
      overrides: [
        {
          method: 'PUT',
          path: /secrets/,
          status: 400,
          body: problem(400, 'The request is not valid.', 'validation_failed', {
            errors: [{ pointer: '/value', code: 'too_long', detail: 'the maximum is 8 KiB (8192 bytes)' }],
          }),
        },
      ],
    });
    const submit = page.getByRole('button', { name: 'Set secret' });
    await submit.press('Enter');
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.locator('#secret-name-error')).toHaveText('Error: Type a name.');
    await expect(page.locator('#secret-value-error')).toHaveText('Error: Type a value.');
    await page.getByLabel('Name').fill('Bad Name');
    await page.locator('#secret-value').fill('x'.repeat(8193));
    await submit.press('Enter');
    await expect(page.locator('#secret-name-error')).toContainText('Use lowercase letters, digits');
    await expect(page.locator('#secret-value-error')).toHaveText('Error: The maximum is 8 KiB.');
    expect(requestsOf(api, 'PUT', /secrets/)).toHaveLength(0);

    // The server counts the bytes, and refuses a value that is too long.
    await page.getByLabel('Name').fill('sms_key');
    await page.locator('#secret-value').fill('value');
    await submit.press('Enter');
    await expect(page.locator('#secret-value')).toBeFocused();
    await expect(page.locator('#secret-value-error')).toHaveText('Error: The value is too long.');
    await expect(page.locator('#form-error')).toContainText('The secret is not set.');
    await expectNoAxeViolations(page);
  });

  test('a person deletes a secret after a confirmation with the keyboard only', async ({ page }) => {
    const api = await openModulesPage(page, 'secrets');
    await tabTo(page, page.getByRole('button', { name: 'Delete sms_api_token' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Delete this secret?')).toBeFocused();
    await expectNoAxeViolations(page);
    // Escape cancels, and the focus goes back to the button.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Delete sms_api_token' })).toBeFocused();
    expect(requestsOf(api, 'DELETE', /secrets/)).toHaveLength(0);

    await page.keyboard.press('Enter');
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Delete the secret' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The secret sms_api_token is deleted.' })).toBeFocused();
    expect(requestsOf(api, 'DELETE', `${TENANT_PATH}/secrets/sms_api_token`)).toHaveLength(1);
    await expect(page.getByRole('row', { name: /sms_api_token/ })).toHaveCount(0);
  });

  test('a secret that a module configuration names cannot go: the page shows the conflict and a link to the modules', async ({ page }) => {
    await openModulesPage(page, 'secrets');
    await page.getByRole('button', { name: 'Delete twilio_auth_token' }).press('Enter');
    await page.getByRole('button', { name: 'Delete the secret' }).press('Enter');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The secret is not deleted.');
    await expect(alert).toContainText('conflict');
    await expect(page.getByText('A module configuration uses this secret.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to the modules' })).toHaveAttribute('href', `${T}/modules`);
    await expect(page.getByRole('row', { name: /twilio_auth_token/ })).toHaveCount(1);
    await expectNoAxeViolations(page);
  });
});

test.describe('flow definitions of Preview 3', () => {
  test('the sign-in flow offers password, SMS and magic link, and the profile step, with the keyboard only', async ({ page }) => {
    const api = await openModulesPage(page, 'flow-definitions/sign_in');
    const methods = page.getByRole('group', { name: 'Methods' });
    await expect(methods.getByRole('checkbox')).toHaveCount(5);
    await expect(methods.getByRole('listitem')).toContainText(['Passkey', 'Email code', 'Password', 'Text message code (SMS)', 'Email sign-in link']);
    await expect(page.getByLabel('Profile step')).toHaveValue('');

    await tabTo(page, page.locator('#method-password'));
    await page.keyboard.press('Space');
    await tabTo(page, page.getByLabel('Profile step'));
    await page.keyboard.type('After');
    await expect(page.getByLabel('Profile step')).toHaveValue('registration');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    const [put] = requestsOf(api, 'PUT', `${TENANT_PATH}/flow-definitions/sign_in`);
    expect(put?.headers['if-match']).toBe('"v1"');
    expect(put?.body).toEqual({
      enabled: true,
      methods: ['passkey', 'email_code', 'password'],
      registration_enabled: true,
      passkey_enrollment: 'offer',
      profile_step: 'registration',
    });

    // The list of the flow definitions shows the new method.
    await tabTo(page, page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Flow definitions' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Flow definitions')).toBeFocused();
    await expect(page.getByRole('row', { name: /Sign-in/ })).toContainText('Passkey, Email code, Password');
  });

  test('the settings flow has no new method and no profile step', async ({ page }) => {
    await openModulesPage(page, 'flow-definitions/settings');
    await expect(page.getByRole('group', { name: 'Methods' }).getByRole('checkbox')).toHaveCount(4);
    await expect(page.locator('#method-password')).toHaveCount(0);
    await expect(page.getByLabel('Profile step')).toHaveCount(0);
  });
});

test.describe('tenant warnings', () => {
  const WARNINGS = ['breached_passwords_missing', 'migrate_credential_timing', 'sms_smpp_plaintext', 'future_check'];
  const TEXTS = [
    'Passwords are on, but no list of breached passwords is loaded. breached_passwords_missing',
    'The migrate_credential hook can show that an account does not exist, because the sign-in form is uniform. migrate_credential_timing',
    'The SMPP connector sends the password without encryption. sms_smpp_plaintext',
    'The server gives a warning that this version of the admin app does not know. future_check',
  ];

  test('the tenant page shows each warning, and links to the new pages', async ({ page }) => {
    await openModulesPage(page, '', { warnings: WARNINGS });
    await expect(h1(page, 'Acme Corp')).toBeVisible();
    const notice = page.getByRole('region', { name: 'Warnings' });
    await expect(notice.getByRole('listitem')).toHaveText(TEXTS);
    await expect(notice.locator('code')).toHaveText(WARNINGS);
    // The settings view does not repeat the warnings as other fields.
    await expect(page.getByRole('heading', { name: 'Other fields' })).toHaveCount(0);
    const manage = page.getByRole('region', { name: 'Manage this tenant' });
    await expect(manage.getByRole('link', { name: 'Modules' })).toHaveAttribute('href', `${T}/modules`);
    await expect(manage.getByRole('link', { name: 'Secrets' })).toHaveAttribute('href', `${T}/secrets`);
    await expectNoAxeViolations(page);
  });

  test('the flow definitions pages show the warnings, and read them again after a save', async ({ page }) => {
    const api = await openModulesPage(page, 'flow-definitions', { warnings: WARNINGS });
    await expect(page.getByRole('region', { name: 'Warnings' }).getByRole('listitem')).toHaveText(TEXTS);
    await page.goto(`/${T}/flow-definitions/sign_in`);
    await settled(page);
    await expect(page.getByRole('region', { name: 'Warnings' }).getByRole('listitem')).toHaveCount(WARNINGS.length);
    const reads = () => requestsOf(api, 'GET', TENANT_PATH).length;
    const before = reads();
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByText('The changes are saved.')).toBeVisible();
    await expect.poll(reads).toBe(before + 1);
  });

  test('a tenant without warnings shows no notice', async ({ page }) => {
    await openModulesPage(page, '');
    await expect(h1(page, 'Acme Corp')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Warnings' })).toHaveCount(0);
    await page.goto(`/${T}/flow-definitions`);
    await settled(page);
    await expect(page.getByRole('region', { name: 'Warnings' })).toHaveCount(0);
  });
});

test.describe('the actions of each role', () => {
  const CHANGE: Record<string, boolean> = { owner: true, tenant_admin: true, auditor: false };

  for (const role of ['owner', 'tenant_admin', 'auditor'] as const) {
    test(`${role}: the module and secret pages show only the permitted actions`, async ({ page }) => {
      const change = CHANGE[role]!;
      const api = await openModulesPage(page, 'modules', { me: principal(role) });
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Modules' })).toHaveCount(1);
      await expect(nav.getByRole('link', { name: 'Secrets' })).toHaveCount(1);
      const main = page.locator('main');
      await expect(main.getByRole('button', { name: 'Save changes' })).toHaveCount(change ? 1 : 0);
      // The module selects of email.sender and sms.provider, and the secret select of the Twilio configuration.
      await expect(main.getByRole('combobox')).toHaveCount(change ? 3 : 0);
      await expect(main.getByRole('heading', { name: 'Current values' })).toHaveCount(change ? 0 : 1);
      if (!change) await expect(main.locator('pre.json')).toContainText('"sms.provider": "sms.twilio"');

      await page.goto(`/${T}/secrets`);
      await settled(page);
      await expect(page.getByRole('table', { name: 'Secrets' }).getByRole('row')).toHaveCount(3);
      await expect(main.getByRole('button', { name: /^Set a new value of/ })).toHaveCount(change ? 2 : 0);
      await expect(main.getByRole('button', { name: /^Delete / })).toHaveCount(change ? 2 : 0);
      await expect(main.getByRole('columnheader', { name: 'Actions' })).toHaveCount(change ? 1 : 0);
      await expect(main.getByRole('heading', { name: 'Set a secret' })).toHaveCount(change ? 1 : 0);
      expect(refused(api), 'requests that the role cannot do').toEqual([]);
    });
  }

  test('support_agent: the app shows no link to the new pages, and the pages show no access', async ({ page }) => {
    await signIn(page);
    const api = await mockModulesApi(page, { me: principal('support_agent') });
    for (const path of ['modules', 'secrets']) {
      await page.goto(`/${T}/${path}`);
      await expect(h1(page, 'No access to this page')).toBeVisible();
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Modules' })).toHaveCount(0);
      await expect(nav.getByRole('link', { name: 'Secrets' })).toHaveCount(0);
    }
    expect(refused(api)).toEqual([]);
    expect(api.requests.filter((r) => r.path === '/modules' || r.path.includes('/secrets'))).toEqual([]);
  });

  test('the mock refuses an operation that the role cannot do: the guard of the tests above can fail', async ({ page }) => {
    const api = await openModulesPage(page, 'modules', { me: principal('auditor') });
    const status = await page.evaluate(async (path) => {
      const key = sessionStorage.getItem('oathid.admin.apiKey');
      const res = await fetch(`/admin/v1${path}/secrets/x`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
      return res.status;
    }, TENANT_PATH);
    expect(status).toBe(403);
    expect(refused(api)).toEqual([`DELETE ${TENANT_PATH}/secrets/x (deleteSecret)`]);
  });
});

// The gates of each new screen (screen-gates.ts): axe-core in the light, dark and
// forced-colors modes and in ar-XB, the right-to-left layout without overflow, also at
// 320 px, and en-XA.
const visible = (selector: string) => async (page: Page) => {
  await expect(page.locator(selector).first()).toBeVisible();
};

describeScreenGates('admin modules and secrets', [
  modulesScreen('modules', 'modules', visible('main fieldset .field-group')),
  modulesScreen('modules with errors of the form', 'modules', async (page) => {
    await byId(page, 'module-sms.provider').selectOption('sms.http');
    await byId(page, 'config-sms.provider-url').fill('sms.example.com');
    await byId(page, 'config-sms.provider-url').press('Enter');
    await expect(byId(page, 'config-sms.provider-url-error')).toBeVisible();
  }),
  modulesScreen(
    'modules with field errors of the server',
    'modules',
    async (page) => {
      await byId(page, 'config-sms.provider-account_sid').press('Enter');
      await expect(page.locator('#form-error')).toBeVisible();
    },
    {
      overrides: [
        {
          method: 'PATCH',
          path: /^\/tenants\/[^/]+$/,
          status: 400,
          body: { status: 400, code: 'validation_failed', errors: [{ pointer: '/settings/module_config/sms.provider', code: 'invalid' }] },
        },
      ],
    },
  ),
  modulesScreen(
    'modules update conflict',
    'modules',
    async (page) => {
      await byId(page, 'config-sms.provider-account_sid').press('Enter');
      await expect(page.locator('#conflict-alert')).toBeVisible();
    },
    { overrides: [{ method: 'PATCH', path: /^\/tenants\/[^/]+$/, status: 412, body: { status: 412, code: 'precondition_failed' } }] },
  ),
  modulesScreen('modules of an auditor', 'modules', visible('main pre.json'), { me: principal('auditor') }),
  modulesScreen('secrets', 'secrets', visible('main table')),
  modulesScreen('secret set', 'secrets', async (page) => {
    await page.locator('#secret-name').fill('sms_key');
    await page.locator('#secret-value').fill('value-1');
    await page.locator('#secret-value').press('Enter');
    await expect(page.locator('#secret-form-heading ~ .form-actions [role="status"]:not(:empty)')).toBeVisible();
  }),
  modulesScreen('secret form with errors', 'secrets', async (page) => {
    await page.locator('#secret-name').press('Enter');
    await expect(page.locator('#secret-name-error')).toBeVisible();
  }),
  modulesScreen('secret delete question', 'secrets', async (page) => {
    await page.locator('[id="secret-delete-sms_api_token"]').press('Enter');
    await expect(page.locator('#secret-delete-confirm-title')).toBeFocused();
  }),
  // The problem has no title: the server text is not a text of the app, thus en-XA cannot transform it.
  modulesScreen(
    'secret in use',
    'secrets',
    async (page) => {
      await page.locator('[id="secret-delete-twilio_auth_token"]').press('Enter');
      await page.locator('#secret-delete-confirm-title ~ .form-actions .button-primary').press('Enter');
      await expect(page.locator('main [role="alert"]')).toBeVisible();
    },
    { overrides: [{ method: 'DELETE', path: /secrets/, status: 409, body: { status: 409, code: 'conflict' } }] },
  ),
  modulesScreen('tenant with warnings', '', visible('main .notice-warning'), { warnings: ['breached_passwords_missing', 'sms_smpp_plaintext', 'future_check'] }),
  modulesScreen('flow definitions with warnings', 'flow-definitions', visible('main .notice-warning'), {
    warnings: ['migrate_credential_timing'],
  }),
  modulesScreen('sign-in flow with the new methods', 'flow-definitions/sign_in', visible('main #profile_step'), {
    warnings: ['breached_passwords_missing'],
  }),
]);
