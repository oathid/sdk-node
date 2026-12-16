import { expect, test, type Page } from '@playwright/test';
import { replaceText, tabTo } from './admin-config-fixtures';
import {
  DIRECTORY_CONFLICT,
  DIRECTORY_UNAVAILABLE,
  directoryScreen,
  HOOK_SECRET,
  IMPORTS,
  LEGACY_URL,
  mockDirectoryApi,
  openDirectoryPage,
  problem,
  refused,
  requestsOf,
  settled,
  signIn,
  T,
  TENANT,
  TENANT_PATH,
  UUID,
  type TenantFixture,
} from './admin-directory-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { pressTab } from './browsers';
import { describeScreenGates } from './screen-gates';

// The directory module of a tenant in the admin app (oathid/sdk-node#107). The tests examine an
// identity import from the directory, and the hook migrate_credential with the directory module.
// The tests mock the Admin API with page.route (admin-directory-fixtures.ts). The keyboard tests
// use pressTab, the arrow keys, Enter, Escape and typed text only, no click().

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const HOOK_PAGE = 'hooks/migrate-credential';
const MODULE_HOOK = { module: 'directory', timeout_ms: 2000, failure_policy: 'fail_closed' };

const startButton = (page: Page) => page.getByRole('button', { name: 'Import from the directory' });
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: 'The changes are saved.' });

/** The tenant has the module form of the hook. */
const withModuleHook = (tenant: TenantFixture) => {
  tenant.settings.hooks = { migrate_credential: { ...MODULE_HOOK } };
};
/** The tenant has no hook migrate_credential. */
const withoutHook = (tenant: TenantFixture) => {
  tenant.settings.hooks = {};
};
/** The tenant has no module in the slot directory. */
const withoutDirectory = (tenant: TenantFixture) => {
  delete tenant.settings.modules.directory;
  delete tenant.settings.module_config.directory;
};

/** Make sure that the page does not hold the value. Examine the document, the fields, the storage, the URL and the history. */
async function expectNotOnPage(page: Page, value: string): Promise<void> {
  const found = await page.evaluate((secret) => {
    const places: string[] = [document.documentElement.outerHTML, location.href, JSON.stringify(history.state)];
    for (const field of Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))) places.push(field.value);
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) places.push(store.getItem(store.key(i)!) ?? '');
    }
    return places.filter((text) => text.includes(secret)).length;
  }, value);
  expect(found, 'places on the page with the secret').toBe(0);
}

/** Start the import from the directory with the keyboard only: open the confirmation, then confirm. */
async function confirmDirectoryImport(page: Page): Promise<void> {
  await tabTo(page, startButton(page));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Import the accounts of the directory?')).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Start the import' })).toBeFocused();
  await page.keyboard.press('Enter');
}

test.describe('the import from the directory', () => {
  test('a person starts an import from the directory with the keyboard only, and the job page shows the job', async ({ page }) => {
    await page.clock.install();
    const api = await openDirectoryPage(page, 'identity-imports', {
      importSequence: [{ state: 'queued' }, { state: 'completed', total: 3, passed: 2, skipped: 1, completed_at: '2026-12-16T10:01:00Z' }],
    });
    await expect(page.getByText('An import makes identities from an NDJSON file, with their password hashes, or from the directory module of the tenant.', { exact: false })).toBeVisible();
    await tabTo(page, page.getByRole('link', { name: 'Start an import' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Start an identity import')).toBeFocused();
    const section = page.getByRole('region', { name: 'Import from the directory' });
    await expect(section).toContainText('OathID reads the accounts of the directory module of the tenant (LDAP or Active Directory).');
    await expect(page.getByRole('form', { name: 'Import a file' })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    // The confirmation tells the effect. The focus moves to its title.
    await tabTo(page, startButton(page));
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('group', { name: 'Import the accounts of the directory?' });
    await expect(page.getByText('Import the accounts of the directory?')).toBeFocused();
    await expect(confirm).toContainText('OathID reads all accounts of the directory now, and then starts a job.');
    await expect(confirm.getByRole('button', { name: 'Start the import' })).toHaveAccessibleDescription(/It skips an account whose identifiers all belong to one identity that exists\./);
    expect(requestsOf(api, 'POST', IMPORTS)).toHaveLength(0);
    await expectNoAxeViolations(page);
    await pressTab(page);
    await expect(confirm.getByRole('button', { name: 'Start the import' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(h1(page, 'Identity import imp_01JDIR1')).toBeFocused();
    const [post] = requestsOf(api, 'POST', IMPORTS);
    expect(post?.headers['content-type']).toBe('application/json');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({ source: 'directory' });
    const state = page.locator('.properties').first();
    await expect(state).toContainText(/State\s*In the queue/);
    await page.clock.fastForward(5000);
    await expect(state).toContainText(/State\s*Completed/);
    await expect(state).toContainText(/Lines\s*3\s*Imported\s*2\s*Failed\s*0\s*Skipped\s*1/);
    await expect(page.getByRole('status').filter({ hasText: 'The import is completed.' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('Escape and "Cancel" close the confirmation, send no request, and move the focus back to the button', async ({ page }) => {
    const api = await openDirectoryPage(page, 'identity-imports/new');
    await tabTo(page, startButton(page));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Import the accounts of the directory?')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(startButton(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('group', { name: 'Import the accounts of the directory?' }).getByRole('button', { name: 'Cancel' }));
    await page.keyboard.press('Enter');
    await expect(startButton(page)).toBeFocused();
    expect(requestsOf(api, 'POST', IMPORTS)).toHaveLength(0);
  });

  test('the page shows the message and the problem of a 409 and of a 503 response, and a new attempt starts the job', async ({ page }) => {
    const api = await openDirectoryPage(page, 'identity-imports/new', {
      overrides: [
        { method: 'POST', path: /identity-imports$/, status: 409, body: DIRECTORY_CONFLICT, times: 1 },
        { method: 'POST', path: /identity-imports$/, status: 503, body: DIRECTORY_UNAVAILABLE, times: 1 },
      ],
    });
    await confirmDirectoryImport(page);
    const error = page.locator('#directory-import-error');
    await expect(error).toBeFocused();
    const alert = error.getByRole('alert');
    await expect(alert).toContainText('The import did not start.');
    await expect(alert).toContainText(
      'OathID cannot use the directory module of the tenant, or the directory gave no accounts. Examine the module of the slot directory and its configuration. Then try again.',
    );
    await expect(alert.getByRole('link', { name: 'Go to the modules' })).toHaveAttribute('href', `${T}/modules`);
    await expect(alert).toContainText('the tenant has no directory module: select a module for the slot directory in settings.modules');
    await expect(alert.locator('.alert-meta')).toContainText(/Status\s*409\s*Code\s*conflict\s*Trace ID\s*trc_conflict_9b1d/);
    await expect(h1(page, 'Start an identity import')).toBeVisible();
    await expect(startButton(page)).toBeVisible();
    await expectNoAxeViolations(page);

    // The second attempt gets 503: a different directory failure. The next action is a new attempt.
    await confirmDirectoryImport(page);
    await expect(error).toBeFocused();
    await expect(alert).toContainText('The directory server did not give a correct response. Try again later.');
    await expect(alert).not.toContainText('OathID cannot use the directory module');
    await expect(alert.getByRole('link')).toHaveCount(0);
    await expect(alert.locator('.alert-meta')).toContainText(/Status\s*503\s*Code\s*service_unavailable\s*Trace ID\s*trc_service_unavailable_9b1d/);
    await expectNoAxeViolations(page);

    // Each attempt has its own idempotency key.
    await confirmDirectoryImport(page);
    await expect(h1(page, 'Identity import imp_01JDIR1')).toBeFocused();
    const keys = requestsOf(api, 'POST', IMPORTS).map((r) => r.headers['idempotency-key']);
    expect(keys).toHaveLength(3);
    for (const key of keys) expect(key).toMatch(UUID);
    expect(new Set(keys).size).toBe(3);
  });
});

test.describe('the hook migrate_credential', () => {
  test('the page shows the stored HTTPS hook without its secret', async ({ page }) => {
    await openDirectoryPage(page, HOOK_PAGE);
    await expect(h1(page, 'Password migration hook')).toBeVisible();
    await expect(page).toHaveTitle('Password migration hook - OathID Admin');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Password migration' })).toHaveAttribute('aria-current', 'page');
    await expect(radio(page, 'HTTPS endpoint')).toBeChecked();
    await expect(page.getByLabel('URL')).toHaveValue(LEGACY_URL);
    await expect(page.getByLabel('New signing secret')).toHaveValue('');
    await expect(page.getByLabel('New signing secret')).toHaveAttribute('type', 'password');
    await expect(page.getByLabel('New signing secret')).toHaveAccessibleDescription('A secret is stored. Leave the field empty to keep it. A new value replaces it.');
    await expect(page.getByLabel('Timeout in milliseconds')).toHaveValue('2000');
    await expect(page.getByLabel('Timeout in milliseconds')).toHaveAccessibleDescription('From 100 to 10,000. The default is 2,000.');
    await expect(radio(page, 'Stop the sign-in')).toBeChecked();
    await expectNotOnPage(page, 'whsec_c3RvcmVkLXNlY3JldC1vZi10aGUtaG9vaw==');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person changes the HTTPS hook to the directory module and back with the keyboard only, and each PATCH sends If-Match', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE);
    await tabTo(page, radio(page, 'HTTPS endpoint'));
    await page.keyboard.press('ArrowDown');
    await expect(radio(page, 'Directory module (LDAP or Active Directory)')).toBeChecked();
    await expect(page.getByLabel('URL')).toHaveCount(0);
    await expect(page.locator('#mode-directory')).toHaveText('The slot directory uses this module: directory.ldap');
    await expect(page.getByText('OathID does a bind to the directory with the identifier and the password.', { exact: false })).toBeVisible();
    await expectNoAxeViolations(page);
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');

    await expect(saved(page)).toBeVisible();
    const [toModule] = requestsOf(api, 'PATCH', TENANT_PATH);
    expect(toModule?.headers['if-match']).toBe('"v1"');
    expect(toModule?.headers['content-type']).toBe('application/merge-patch+json');
    expect(toModule?.body).toEqual({ settings: { hooks: { migrate_credential: { url: null, module: 'directory' } } } });
    // The server keeps the module form without a URL and without a secret.
    expect((api.tenant().settings as { hooks: unknown }).hooks).toEqual({ migrate_credential: MODULE_HOOK });
    await expect(radio(page, 'Directory module (LDAP or Active Directory)')).toBeChecked();

    // Back to the HTTPS form: the module form has no secret, thus the form asks for a new one.
    await tabTo(page, radio(page, 'Directory module (LDAP or Active Directory)'));
    await page.keyboard.press('ArrowUp');
    await expect(radio(page, 'HTTPS endpoint')).toBeChecked();
    await expect(page.getByLabel('URL')).toHaveValue('');
    await expect(page.getByLabel('Signing secret')).toHaveAttribute('aria-required', 'true');
    await pressTab(page);
    await expect(page.getByLabel('URL')).toBeFocused();
    await page.keyboard.type(LEGACY_URL);
    await pressTab(page);
    await expect(page.getByLabel('Signing secret')).toBeFocused();
    await page.keyboard.type(HOOK_SECRET);
    await page.keyboard.press('Enter');

    await expect(saved(page)).toBeVisible();
    const toUrl = requestsOf(api, 'PATCH', TENANT_PATH)[1];
    expect(toUrl?.headers['if-match']).toBe('"v2"');
    expect(toUrl?.body).toEqual({ settings: { hooks: { migrate_credential: { module: null, url: LEGACY_URL, secret: HOOK_SECRET } } } });
    expect(api.hookSecret()).toBe(HOOK_SECRET);
    // After the save, the form is empty: the page never holds the secret.
    await expect(page.getByLabel('New signing secret')).toHaveValue('');
    await expectNotOnPage(page, HOOK_SECRET);
  });

  test('a person removes the hook, and adds a hook with the directory module and its own timeout and policy', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE);
    await tabTo(page, radio(page, 'HTTPS endpoint'));
    await page.keyboard.press('ArrowUp');
    await expect(radio(page, 'No hook')).toBeChecked();
    await expect(page.getByLabel('Timeout in milliseconds')).toHaveCount(0);
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(saved(page)).toBeVisible();
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[0]?.body).toEqual({ settings: { hooks: { migrate_credential: null } } });

    await tabTo(page, radio(page, 'No hook'));
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(radio(page, 'Directory module (LDAP or Active Directory)')).toBeChecked();
    await tabTo(page, page.getByLabel('Timeout in milliseconds'));
    await replaceText(page, '3500');
    await tabTo(page, radio(page, 'Stop the sign-in'));
    await page.keyboard.press('ArrowDown');
    await expect(radio(page, 'Continue as for an unknown identifier')).toBeChecked();
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(saved(page)).toBeVisible();
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[1]?.body).toEqual({
      settings: { hooks: { migrate_credential: { module: 'directory', timeout_ms: 3500, failure_policy: 'fail_open' } } },
    });
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[1]?.headers['if-match']).toBe('"v2"');
  });

  test('the form checks the values before the request', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE, { tenant: withoutHook });
    await expect(radio(page, 'No hook')).toBeChecked();
    await radio(page, 'HTTPS endpoint').check();
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByLabel('URL')).toBeFocused();
    await expect(page.locator('#url-error')).toHaveText('Error: Type a URL.');
    await expect(page.locator('#secret-error')).toHaveText('Error: Type a signing secret. A new HTTPS hook must have one.');
    await expect(page.getByLabel('Signing secret')).toHaveAttribute('aria-describedby', 'secret-hint secret-error');

    await page.getByLabel('URL').fill('http://legacy.acme.example.com/migrate');
    await page.getByLabel('Signing secret').fill('whsec_short');
    await page.getByLabel('Timeout in milliseconds').fill('50');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.locator('#url-error')).toHaveText('Error: Type a full URL that starts with https://.');
    await expect(page.locator('#secret-error')).toHaveText('Error: Type whsec_ and 16 to 64 bytes in standard Base64.');
    await expect(page.locator('#timeout_ms-error')).toHaveText('Error: Type a whole number from 100 to 10,000.');
    expect(requestsOf(api, 'PATCH', TENANT_PATH)).toHaveLength(0);
    await expectNoAxeViolations(page);
  });

  test('without a module in the slot directory, the module form links to the modules page and sends no request', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE, { tenant: withoutDirectory });
    await radio(page, 'Directory module (LDAP or Active Directory)').check();
    const notice = page.locator('#mode-directory');
    await expect(notice).toContainText('The tenant has no module in the slot directory. Select a module and set its configuration first.');
    await expect(notice.getByRole('link', { name: 'Go to the modules' })).toHaveAttribute('href', `${T}/modules`);
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.locator('#mode')).toBeFocused();
    await expect(page.locator('#mode-error')).toHaveText('Error: Select a module for the slot directory on the modules page first.');
    expect(requestsOf(api, 'PATCH', TENANT_PATH)).toHaveLength(0);
    await expectNoAxeViolations(page);
  });

  test('a field error of the server shows on its field', async ({ page }) => {
    await openDirectoryPage(page, HOOK_PAGE, {
      overrides: [
        {
          method: 'PATCH',
          path: /^\/tenants\/[^/]+$/,
          status: 400,
          body: problem(400, 'The request is not valid.', 'validation_failed', {
            errors: [{ pointer: '/settings/hooks/migrate_credential/module', code: 'invalid', detail: 'select a module for the slot directory in settings.modules' }],
          }),
          times: 1,
        },
      ],
    });
    await radio(page, 'Directory module (LDAP or Active Directory)').check();
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.locator('#mode')).toBeFocused();
    await expect(page.locator('#mode-error')).toHaveText('Error: select a module for the slot directory in settings.modules (invalid)');
    await expect(page.getByRole('alert').filter({ hasText: 'The changes are not saved.' })).toContainText('validation_failed');
  });

  test('a 412 response keeps the values, and the reload shows the current version', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE);
    api.changeBehind({ settings: { hooks: { migrate_credential: { failure_policy: 'fail_open' } } } });
    await tabTo(page, radio(page, 'HTTPS endpoint'));
    await page.keyboard.press('ArrowDown');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');

    const alert = page.locator('#conflict-alert');
    await expect(alert).toBeFocused();
    await expect(alert).toContainText('Another person or process changed this item after you opened it.');
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[0]?.headers['if-match']).toBe('"v1"');
    await expect(radio(page, 'Directory module (LDAP or Active Directory)')).toBeChecked();
    await expectNoAxeViolations(page);

    await tabTo(page, alert.getByRole('button', { name: 'Reload the current version' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The current version is loaded.' })).toBeVisible();
    await expect(radio(page, 'HTTPS endpoint')).toBeChecked();
    await expect(radio(page, 'Continue as for an unknown identifier')).toBeChecked();
    await expect(alert).toHaveCount(0);
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(saved(page)).toBeVisible();
    expect(requestsOf(api, 'PATCH', TENANT_PATH)[1]?.headers['if-match']).toBe('"v2"');
  });

  test('the page shows the warning of the tenant, and the tenant page links to the hook page', async ({ page }) => {
    await openDirectoryPage(page, '', { warnings: ['migrate_credential_timing'] });
    const manage = page.getByRole('region', { name: 'Manage this tenant' });
    await expect(manage.getByRole('link', { name: 'Password migration' })).toHaveAttribute('href', `${T}/${HOOK_PAGE}`);
    await page.goto(`/${T}/${HOOK_PAGE}`);
    await settled(page);
    await expect(page.getByRole('region', { name: 'Warnings' })).toContainText(
      'The migrate_credential hook can show that an account does not exist, because the sign-in form is uniform.',
    );
  });
});

// The actions of each role (oathid/sdk-node#16): startIdentityImport for the import from the
// directory, and updateTenant for the hook form, from x-oathid-roles of openapi/admin.yaml. The
// mock refuses each request that the role cannot do, and each test makes sure that the app sent none.
test.describe('the actions of each role', () => {
  for (const role of ['owner', 'tenant_admin', 'auditor'] as const) {
    const change = role !== 'auditor';
    test(`${role}: the pages show only the permitted actions, and send no refused request`, async ({ page }) => {
      const api = await openDirectoryPage(page, HOOK_PAGE, { role, tenant: withModuleHook });
      const main = page.locator('main');
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Password migration' })).toBeVisible();
      await expect(main.getByRole('button', { name: 'Save changes' })).toHaveCount(change ? 1 : 0);
      await expect(main.getByRole('radio')).toHaveCount(change ? 5 : 0);
      await expect(main.getByRole('heading', { name: 'Current values' })).toHaveCount(change ? 0 : 1);
      if (!change) {
        // The read of the module form: module, and no url.
        await expect(main.locator('pre.json')).toContainText('"module": "directory"');
        await expect(main.locator('pre.json')).not.toContainText('"url"');
      }
      await expectNoAxeViolations(page);

      await page.goto(`/${T}/identity-imports/new`);
      if (change) {
        await expect(h1(page, 'Start an identity import')).toBeVisible();
        await expect(startButton(page)).toBeVisible();
      } else {
        await expect(h1(page, 'No access to this page')).toBeVisible();
        await expect(startButton(page)).toHaveCount(0);
      }
      expect(refused(api), 'requests that the role cannot do').toEqual([]);
    });
  }

  test('support_agent: the app shows no link to the hook page, and the page shows no access', async ({ page }) => {
    await signIn(page);
    const api = await mockDirectoryApi(page, { role: 'support_agent' });
    for (const path of [HOOK_PAGE, 'identity-imports/new']) {
      await page.goto(`/${T}/${path}`);
      await expect(h1(page, 'No access to this page')).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Password migration' })).toHaveCount(0);
    }
    expect(refused(api)).toEqual([]);
    expect(api.requests.filter((r) => r.path.startsWith(TENANT_PATH))).toEqual([]);
  });

  // The role support_agent gets a TenantSummary (oathid/sdk-node#114). It has no `settings` and no ETag.
  test('a TenantSummary of the read gives a clear state on the hook page, and no change request', async ({ page }) => {
    const summary = { id: TENANT, slug: 'acme', name: 'Acme Corp', issuer: 'https://id.acme.example.com', ui_url: 'https://id.acme.example.com' };
    const api = await openDirectoryPage(page, HOOK_PAGE, { overrides: [{ method: 'GET', path: new RegExp(`^${TENANT_PATH}$`), status: 200, body: summary }] });
    const alert = page.locator('main [role="alert"]');
    await expect(alert).toContainText('The API key gets only a summary of this tenant. This page uses all the data of the tenant.');
    await expect(page.locator('main form')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Current values' })).toHaveCount(0);
    await expectNoAxeViolations(page);
    expect(api.requests.filter((r) => r.method !== 'GET')).toEqual([]);
  });

  test('the mock refuses an operation that the role cannot do: the guard of the tests above can fail', async ({ page }) => {
    const api = await openDirectoryPage(page, HOOK_PAGE, { role: 'auditor' });
    const status = await page.evaluate(async (path) => {
      const key = sessionStorage.getItem('oathid.admin.apiKey');
      const res = await fetch(`/admin/v1${path}/identity-imports`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: '{"source":"directory"}',
      });
      return res.status;
    }, TENANT_PATH);
    expect(status).toBe(403);
    expect(refused(api)).toEqual([`POST ${IMPORTS} (startIdentityImport)`]);
  });
});

// The gates of each new screen (screen-gates.ts): axe-core in the light, dark and forced-colors
// modes and in ar-XB, the right-to-left layout without overflow, also at 320 px, and en-XA. The
// selectors do not use texts, because the pseudo-locales change the texts.
const visible = (selector: string) => async (page: Page) => {
  await expect(page.locator(selector).first()).toBeVisible();
};

async function openConfirm(page: Page): Promise<void> {
  await page.locator('#import-directory-heading ~ .form-actions button').press('Enter');
  await expect(page.locator('#directory-import-title')).toBeFocused();
}

async function refusedImport(page: Page): Promise<void> {
  await openConfirm(page);
  await page.locator('.confirm .button-primary').press('Enter');
  await expect(page.locator('#directory-import-error')).toBeFocused();
}

describeScreenGates('admin pages for the directory module', [
  directoryScreen('start identity import with the directory', 'identity-imports/new', visible('main #import-directory-heading')),
  directoryScreen('directory import confirmation', 'identity-imports/new', openConfirm),
  directoryScreen('directory import refused with 409', 'identity-imports/new', refusedImport, {
    overrides: [{ method: 'POST', path: /identity-imports$/, status: 409, body: DIRECTORY_CONFLICT }],
  }),
  directoryScreen('directory import refused with 503', 'identity-imports/new', refusedImport, {
    overrides: [{ method: 'POST', path: /identity-imports$/, status: 503, body: DIRECTORY_UNAVAILABLE }],
  }),
  directoryScreen('migrate hook with HTTPS', HOOK_PAGE, visible('main #url'), { warnings: ['migrate_credential_timing'] }),
  directoryScreen('migrate hook with the directory module', HOOK_PAGE, visible('main #mode-directory'), { tenant: withModuleHook }),
  directoryScreen('migrate hook without a directory module', HOOK_PAGE, visible('main #mode-directory a'), {
    tenant: (tenant) => {
      withModuleHook(tenant);
      withoutDirectory(tenant);
    },
  }),
  directoryScreen(
    'migrate hook with errors',
    HOOK_PAGE,
    async (page) => {
      await page.locator('#mode-url').check();
      await page.locator('main button[type="submit"]').press('Enter');
      await expect(page.locator('#secret-error')).toBeVisible();
    },
    { tenant: withoutHook },
  ),
  directoryScreen(
    'migrate hook update conflict',
    HOOK_PAGE,
    async (page) => {
      await page.locator('main button[type="submit"]').press('Enter');
      await expect(page.locator('#conflict-alert')).toBeVisible();
    },
    { overrides: [{ method: 'PATCH', path: /^\/tenants\/[^/]+$/, status: 412, body: problem(412, 'The resource changed.', 'precondition_failed') }] },
  ),
  directoryScreen('migrate hook read only', HOOK_PAGE, visible('main pre.json'), { role: 'auditor', tenant: withModuleHook }),
]);
