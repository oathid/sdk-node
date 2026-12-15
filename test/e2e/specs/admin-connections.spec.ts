import { expect, test, type Page } from '@playwright/test';
import { pressTab, tabTo } from '../support/account-ui';
import { admin } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the admin pages for connections and identity imports (oathid/sdk-node#15), against
// the Admin API of the stack. A person does each flow with the keyboard only: Tab, the arrow
// keys, Space, Enter and typed text. The Admin API of the stack then shows the result.
//
// The server features are of Preview 3: the connections (oathid/oathid#35, #36) and the
// identity import (oathid/oathid#42). Without its feature, a test skips, and the skip text
// gives the response of the server (support/capabilities.ts).
//
// A subsequent gate must not see a change of these tests. Thus the tests use a tenant of
// their own, and the last step deletes the tenant. A test never writes a secret to a log or
// to the message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

const MANY_TABS = 120;

let tenantId = '';

/**
 * A slug of 2 to 63 lowercase letters, digits and hyphens. After a failed test, the next
 * worker makes a new tenant, thus each slug has a random part.
 */
function tenantSlug(browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `conn-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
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

/** Selects the text of the focused field and types a new value. */
async function replaceText(page: Page, text: string): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  await page.keyboard.type(text);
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

test.beforeAll(async ({ browserName }) => {
  const slug = tenantSlug(browserName);
  const res = await admin<{ id: string }>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug, name: `Connections gate ${browserName}`, issuer: `${env.issuer}/t/${slug}` }),
  });
  if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  tenantId = res.body.id;
});

test.afterAll(async () => {
  if (tenantId) {
    const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenantId)}`, { method: 'DELETE' });
    if (res.status !== 204) throw new Error(`DELETE /tenants/${tenantId}: HTTP ${res.status}`);
  }
});

test('a person creates, updates and deletes a connection with the keyboard only, and the page never shows the secret', async ({ page, browserName }) => {
  await requireServerFeatures('connections');
  const secret = `e2e-secret-${crypto.randomUUID()}`;
  await openAdmin(page, 'connections');
  await expect(page.getByRole('heading', { level: 1, name: 'Connections' })).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the list of connections').toEqual([]);

  await tabTo(page, page.getByRole('link', { name: 'Create connection' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Create a connection' })).toBeFocused();
  await tabTo(page, page.getByRole('radio', { name: 'Other provider' }), MANY_TABS);
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Google' })).toBeChecked();
  await expect(page.getByLabel('Name')).toHaveValue('Google');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the create form').toEqual([]);
  await tabTo(page, page.getByLabel('Client ID'), MANY_TABS);
  await page.keyboard.type(`e2e-${browserName}-${env.runId}.apps.example.com`);
  await pressTab(page);
  await expect(page.getByLabel('Client secret')).toBeFocused();
  await page.keyboard.type(secret);
  await tabTo(page, page.getByRole('button', { name: 'Create connection' }), MANY_TABS);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'The connection is created.' })).toBeFocused();
  const connectionId = ((await page.locator('.properties code').first().textContent()) ?? '').trim();
  expect(connectionId).toMatch(/^con_/);
  const stored = await admin<Record<string, unknown>>(`/tenants/${tenantId}/connections/${connectionId}`);
  expect(stored.status).toBe(200);
  expect(stored.body.client_secret_set).toBe(true);
  expect(Object.hasOwn(stored.body, 'client_secret'), 'the read has client_secret').toBe(false);
  await expect(page.locator('#callback-url')).toHaveText(String(stored.body.callback_url));
  expect(await pageHolds(page, secret), 'the page holds the client secret').toBe(false);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the new connection').toEqual([]);

  await tabTo(page, page.getByRole('link', { name: 'Open the connection' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Google' })).toBeFocused();
  await settled(page);
  await expect(page.locator('.properties').first()).toContainText(/Client secret\s*Set/);
  await expect(page.getByLabel('New client secret')).toHaveValue('');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the connection').toEqual([]);

  // An update without a new secret keeps the stored secret.
  await tabTo(page, page.getByLabel('Name'), MANY_TABS);
  await replaceText(page, `Google ${browserName}`);
  await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
  const updated = await admin<Record<string, unknown>>(`/tenants/${tenantId}/connections/${connectionId}`);
  expect(updated.body.name).toBe(`Google ${browserName}`);
  expect(updated.body.client_secret_set).toBe(true);
  expect(await pageHolds(page, secret), 'the page holds the client secret').toBe(false);

  await tabTo(page, page.getByRole('button', { name: 'Delete connection' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByText(`Delete the connection Google ${browserName}? You cannot undo the delete.`)).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Delete connection' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'The connection is deleted.' })).toBeFocused();
  expect((await admin(`/tenants/${tenantId}/connections/${connectionId}`)).status).toBe(404);
});

test('a person uploads an NDJSON file with the keyboard only, and the job page shows the result and the lines with an error', async ({ page, browserName }) => {
  await requireServerFeatures('identity_import');
  const email = `import-${browserName}-${env.runId}@example.com`.toLowerCase();
  const badValue = `not-an-address-${env.runId}`;
  const file = [
    JSON.stringify({ traits: { email }, identifiers: [{ type: 'email', value: email, verified: true }] }),
    JSON.stringify({ traits: { email: badValue }, identifiers: [{ type: 'email', value: badValue, verified: true }] }),
  ].join('\n');

  await openAdmin(page, 'identity-imports');
  await expect(page.getByRole('heading', { level: 1, name: 'Identity imports' })).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the list of imports').toEqual([]);
  await tabTo(page, page.getByRole('link', { name: 'Start an import' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Start an identity import' })).toBeFocused();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the upload form').toEqual([]);

  await tabTo(page, page.getByLabel('NDJSON file'), MANY_TABS);
  const chooser = page.waitForEvent('filechooser');
  await page.keyboard.press('Space');
  await (await chooser).setFiles({ name: 'people.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from(file) });
  await tabTo(page, page.getByRole('button', { name: 'Upload and start' }), MANY_TABS);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1, name: /^Identity import imp_/ })).toBeFocused();
  // The page reads the job again every 5 seconds until the job is completed.
  const properties = page.locator('.properties').first();
  await expect(properties).toContainText(/State\s*Completed/, { timeout: 60_000 });
  await expect(properties).toContainText(/Lines\s*2/);
  await expect(properties).toContainText(/Imported\s*1/);
  await expect(properties).toContainText(/Failed\s*1/);
  const rows = page.getByRole('table', { name: 'Errors by line' }).getByRole('row');
  await expect(rows.nth(1)).toContainText(/^2/);
  expect(await pageHolds(page, badValue), 'the page shows a value of the file').toBe(false);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the job page').toEqual([]);

  const importId = ((await properties.locator('code').first().textContent()) ?? '').trim();
  const job = await admin<{ state: string; passed: number; failed: number; errors: Array<{ line: number }> }>(
    `/tenants/${tenantId}/identity-imports/${importId}`,
  );
  expect(job.status).toBe(200);
  expect(job.body).toMatchObject({ state: 'completed', passed: 1, failed: 1 });
  expect(job.body.errors.map((e) => e.line)).toEqual([2]);

  await tabTo(page, page.getByRole('link', { name: 'Go to the list of import jobs' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Identity imports' })).toBeFocused();
  await settled(page);
  await expect(page.getByRole('row', { name: new RegExp(importId) })).toContainText('Completed');
});
