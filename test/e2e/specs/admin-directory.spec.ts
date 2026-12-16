import { expect, test, type Locator, type Page, type Request } from '@playwright/test';
import { pressTab, tabTo } from '../support/account-ui';
import { admin } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the admin pages for the directory module of a tenant (oathid/sdk-node#107), against the
// Admin API of the stack. A person starts an import from the directory and changes the hook
// migrate_credential with the keyboard only: Tab, the arrow keys, Enter and typed text. The Admin
// API of the stack then shows the result.
//
// The server feature is of Preview 3: the module directory.ldap (oathid/oathid#38). Without it,
// each test skips, and the skip text gives the response of the server (support/capabilities.ts).
//
// The test stack has no directory server. Thus the import test examines the two responses that
// make no job. Without a directory module, the server gives 409. With directory.ldap and an address
// where no server listens, the server gives 503. The UI tests with a mocked API examine the
// job page of an import from the directory.
//
// A subsequent gate must not see a change of these tests. Thus the tests use a tenant of their
// own, and the last step deletes the tenant. A test never writes a secret to a log or to the
// message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

const MANY_TABS = 120;
const DIRECTORY_MODULE = 'directory.ldap';
/** The tenant secret with the password of the service account of the directory. */
const BIND_SECRET = 'ldap_bind_password';
/**
 * The directory server of the configuration: the mail server of the stack, at a port where no
 * server listens. Its address is in the network of the stack (OATHID_UPSTREAM_ALLOWED_NETWORKS),
 * thus the server connects, and the connection fails. The dev role accepts ldap:// without TLS.
 */
const DIRECTORY_URL = 'ldap://mailpit:1389';
const LEGACY_URL = 'https://legacy.example.com/migrate';

interface TenantRead {
  settings: { modules?: Record<string, string>; hooks?: { migrate_credential?: Record<string, unknown> } };
}

let tenantId = '';

/** A slug of lowercase letters, digits and hyphens. After a failed test, the next worker makes a new tenant, thus the slug has a random part. */
function tenantSlug(browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `dir-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
}

/** Opens a page of the admin app for the tenant of the tests, signed in with the API key of the stack. */
async function openAdmin(page: Page, path: string): Promise<void> {
  await page.addInitScript((key) => sessionStorage.setItem('oathid.admin.apiKey', key), env.adminKey);
  await page.goto(`${env.adminUrl}/#/tenants/${tenantId}/${path}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
}

/** Waits until the page has no loading text. */
async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/**
 * Pushes Shift+Tab until the element has the focus: the focus goes back to an earlier control.
 * After the last control, Firefox moves the focus to the browser, thus Tab does not come back.
 */
async function shiftTabTo(page: Page, target: Locator, max = MANY_TABS): Promise<void> {
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(process.platform === 'darwin' && webkit ? 'Alt+Shift+Tab' : 'Shift+Tab');
  }
  await expect(target).toBeFocused();
}

/** Tells if the page holds the value: in the document, in a field, in the storage or in the URL. */
function pageHolds(page: Page, value: string): Promise<boolean> {
  return page.evaluate((secret) => {
    const places: string[] = [document.documentElement.outerHTML, location.href, JSON.stringify(history.state)];
    for (const field of Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))) places.push(field.value);
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) places.push(store.getItem(store.key(i)!) ?? '');
    }
    return places.some((text) => text.includes(secret));
  }, value);
}

/** A Standard Webhooks secret for the hook: whsec_ and 32 random bytes in standard Base64. */
function hookSecret(): string {
  return `whsec_${Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')}`;
}

/** Selects directory.ldap for the slot directory of the tenant, with a configuration and its tenant secret. */
async function selectDirectoryModule(): Promise<void> {
  const secret = await admin(`/tenants/${tenantId}/secrets/${BIND_SECRET}`, {
    method: 'PUT',
    body: JSON.stringify({ value: crypto.randomUUID() }),
  });
  expect(secret.status, 'PUT of the tenant secret of the directory').toBe(200);
  const read = await admin<TenantRead>(`/tenants/${tenantId}`);
  const res = await admin(`/tenants/${tenantId}`, {
    method: 'PATCH',
    headers: { 'If-Match': read.headers.get('etag') ?? '' },
    body: JSON.stringify({
      settings: {
        modules: { directory: DIRECTORY_MODULE },
        module_config: {
          directory: {
            url: DIRECTORY_URL,
            base_dn: 'ou=people,dc=example,dc=org',
            bind_dn: 'cn=oathid,dc=example,dc=org',
            bind_password: BIND_SECRET,
            user_filter: '(objectClass=inetOrgPerson)',
            login_attribute: 'mail',
            mapping: { email: 'mail' },
            timeout_ms: 2000,
          },
        },
      },
    }),
  });
  expect(res.status, `PATCH of the tenant with ${DIRECTORY_MODULE}: ${JSON.stringify(res.body)}`).toBe(200);
}

/** Starts the import from the directory with the keyboard only: the button, then the confirmation. */
async function startDirectoryImport(page: Page): Promise<void> {
  await tabTo(page, page.getByRole('button', { name: 'Import from the directory' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Import the accounts of the directory?')).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Start the import' })).toBeFocused();
  await page.keyboard.press('Enter');
}

test.beforeAll(async ({ browserName }) => {
  const slug = tenantSlug(browserName);
  const res = await admin<{ id: string }>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug, name: `Directory gate ${browserName}`, issuer: `${env.issuer}/t/${slug}` }),
  });
  if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  tenantId = res.body.id;
});

test.afterAll(async () => {
  if (!tenantId) return;
  const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenantId)}`, { method: 'DELETE' });
  expect(res.status, 'DELETE of the tenant of the tests').toBe(204);
});

test('a person starts an import from the directory with the keyboard only, and the page shows the 409 and the 503 of the server', async ({ page }) => {
  await requireServerFeatures('identity_import', 'directory_module');
  await openAdmin(page, 'identity-imports/new');
  await expect(page.getByRole('heading', { level: 1, name: 'Start an identity import' })).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the import page').toEqual([]);

  // The tenant has no directory module: 409 conflict, and a link to the modules page.
  await startDirectoryImport(page);
  const error = page.locator('#directory-import-error');
  await expect(error).toBeFocused();
  await expect(error).toContainText('The import did not start.');
  await expect(error).toContainText('OathID cannot use the directory module of the tenant, or the directory gave no accounts.');
  await expect(error.locator('.alert-meta')).toContainText(/Status\s*409\s*Code\s*conflict/);
  await expect(error.getByRole('link', { name: 'Go to the modules' })).toHaveAttribute('href', `#/tenants/${tenantId}/modules`);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the alert of the 409 response').toEqual([]);

  // directory.ldap with an address where no server listens: 503 service_unavailable.
  await selectDirectoryModule();
  await startDirectoryImport(page);
  await expect(error).toBeFocused();
  await expect(error).toContainText('The directory server did not give a correct response. Try again later.');
  await expect(error.locator('.alert-meta')).toContainText(/Status\s*503\s*Code\s*service_unavailable/);
  // The problem does not give the address of the directory server.
  await expect(error).not.toContainText('mailpit');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the alert of the 503 response').toEqual([]);

  // A failure of the directory makes no job.
  const jobs = await admin<{ data: unknown[] }>(`/tenants/${tenantId}/identity-imports`);
  expect(jobs.status).toBe(200);
  expect(jobs.body.data).toEqual([]);
});

test('a person changes the hook migrate_credential to the directory module and back with the keyboard only', async ({ page }) => {
  await requireServerFeatures('directory_module');
  const read = await admin<TenantRead>(`/tenants/${tenantId}`);
  if (read.body.settings.modules?.directory !== DIRECTORY_MODULE) await selectDirectoryModule();
  const patches: Request[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().endsWith(`/admin/v1/tenants/${tenantId}`)) patches.push(request);
  });
  await openAdmin(page, 'hooks/migrate-credential');
  await expect(page.getByRole('heading', { level: 1, name: 'Password migration hook' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'No hook', exact: true })).toBeChecked();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the hook page').toEqual([]);

  // No hook to the directory module.
  await tabTo(page, page.getByRole('radio', { name: 'No hook', exact: true }), MANY_TABS);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Directory module (LDAP or Active Directory)' })).toBeChecked();
  await expect(page.locator('#mode-directory')).toContainText(DIRECTORY_MODULE);
  await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
  const asModule = await admin<TenantRead>(`/tenants/${tenantId}`);
  // A read of the module form gives module, and no url.
  expect(asModule.body.settings.hooks?.migrate_credential).toEqual({ module: 'directory', timeout_ms: 2000, failure_policy: 'fail_closed' });
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the hook page with the module form').toEqual([]);

  // The directory module back to an HTTPS endpoint, with a new signing secret.
  const secret = hookSecret();
  await shiftTabTo(page, page.getByRole('radio', { name: 'Directory module (LDAP or Active Directory)' }));
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('radio', { name: 'HTTPS endpoint' })).toBeChecked();
  await pressTab(page);
  await expect(page.getByLabel('URL')).toBeFocused();
  await page.keyboard.type(LEGACY_URL);
  await pressTab(page);
  await expect(page.getByLabel('Signing secret')).toBeFocused();
  await page.keyboard.type(secret);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
  const asUrl = await admin<TenantRead>(`/tenants/${tenantId}`);
  expect(asUrl.body.settings.hooks?.migrate_credential).toEqual({ url: LEGACY_URL, timeout_ms: 2000, failure_policy: 'fail_closed' });
  expect(JSON.stringify(asUrl.body).includes(secret), 'the read of the tenant holds the secret').toBe(false);
  expect(await pageHolds(page, secret), 'the page holds the secret').toBe(false);

  // Each update sent the ETag of the version of the form.
  expect(patches).toHaveLength(2);
  for (const patch of patches) expect(await patch.headerValue('if-match')).toMatch(/^(W\/)?"/);
});
