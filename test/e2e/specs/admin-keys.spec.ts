import { expect, test, type Locator, type Page } from '@playwright/test';
import { admin } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the admin pages for identity schemas, signing keys and API keys
// (oathid/sdk-node#14). A person does each flow with the keyboard only: Tab, Enter
// and typed text. The Admin API of the stack then shows the result.
//
// A later gate must not see a change of these tests:
// - The tests use a tenant of their own, thus a key rotation does not change the keys
//   of the dev tenant. The last step deletes the tenant.
// - Each API key of a test has the run ID in its name. The last step revokes each such
//   key that is still active, also after a failure.
// - A test never writes a new API key to a log or to a message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

interface ApiKeyItem {
  id: string;
  name: string;
  revoked_at?: string | null;
}

interface SigningKeyItem {
  kid: string;
  alg: string;
  state: string;
}

/** The text in the name of each API key that a test of this run makes. */
const KEY_MARK = `admin-keys gate ${env.runId}`;

let tenantId = '';

/**
 * A slug of 2 to 63 lowercase letters, digits and hyphens. After a failed test, the next
 * worker makes a new tenant, thus each slug has a random part.
 */
function tenantSlug(browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `keys-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
}

/** Put the API key of the dev stack in sessionStorage before the admin app starts. */
async function signIn(page: Page): Promise<void> {
  await page.addInitScript((key) => sessionStorage.setItem('oathid.admin.apiKey', key), env.adminKey);
}

/**
 * Move the focus to the next control. WebKit on macOS moves the focus to the text fields
 * only with Tab, and to each control with Option+Tab (test/ui/browsers.ts).
 */
async function pressTab(page: Page, browserName: string): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' && browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
}

/** Press Tab until the element has the focus. */
async function tabTo(page: Page, browserName: string, target: Locator, max = 60): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await pressTab(page, browserName);
  }
  await expect(target).toBeFocused();
}

/** Wait until the page has no loading text. */
async function settled(page: Page): Promise<void> {
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** Send a request to the Admin API with a different API key. Give only the status. */
async function statusWithKey(key: string, path: string): Promise<number> {
  const res = await fetch(`${env.adminUrl}/admin/v1${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
  await res.body?.cancel();
  return res.status;
}

/** Revoke each API key of this run that is still active. */
async function revokeKeysOfThisRun(): Promise<void> {
  const list = await admin<{ data?: ApiKeyItem[] }>('/api-keys?limit=200');
  for (const key of list.body?.data ?? []) {
    if (key.name.includes(KEY_MARK) && !key.revoked_at) {
      const res = await admin<unknown>(`/api-keys/${encodeURIComponent(key.id)}`, { method: 'DELETE' });
      if (res.status !== 204) throw new Error(`DELETE /api-keys/${key.id}: HTTP ${res.status}`);
    }
  }
}

test.beforeAll(async ({ browserName }) => {
  const slug = tenantSlug(browserName);
  const res = await admin<{ id: string }>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug, name: `Keys gate ${browserName}`, issuer: `${env.issuer}/t/${slug}` }),
  });
  if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  tenantId = res.body.id;
});

test.afterAll(async () => {
  await revokeKeysOfThisRun();
  if (tenantId) {
    const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenantId)}`, { method: 'DELETE' });
    if (res.status !== 204) throw new Error(`DELETE /tenants/${tenantId}: HTTP ${res.status}`);
  }
});

test('a person creates an identity schema with the keyboard only, and reads its traits and its JSON', async ({ page, browserName }) => {
  await signIn(page);
  await page.goto(`${env.adminUrl}/#/tenants/${tenantId}/schemas`);
  await expect(page.getByRole('heading', { level: 1, name: 'Identity schemas' })).toBeVisible();
  await settled(page);
  // A new tenant has the default schema.
  await expect(page.getByRole('link', { name: 'Default', exact: true })).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the list of schemas').toEqual([]);

  await tabTo(page, browserName, page.getByRole('link', { name: 'Create schema' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Create a schema' })).toBeFocused();
  await pressTab(page, browserName);
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.keyboard.type('Gate schema');
  await pressTab(page, browserName);
  await expect(page.getByLabel('Schema ID')).toBeFocused();
  await page.keyboard.type('sch_gate');
  // The JSON field has a template with an email address as the identifier.
  await pressTab(page, browserName);
  await expect(page.getByLabel('JSON Schema')).toBeFocused();
  await pressTab(page, browserName);
  await expect(page.getByRole('button', { name: 'Create schema' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'The schema is created.' })).toBeFocused();
  await pressTab(page, browserName);
  await expect(page.getByRole('link', { name: 'Open the schema' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Gate schema' })).toBeFocused();
  await settled(page);
  await expect(page.getByRole('table', { name: 'The traits of this schema' }).getByRole('row')).toHaveText([
    /Trait/,
    /email\s*string\s*email\s*Yes\s*email/,
  ]);
  const tree = page.getByRole('list', { name: 'JSON Schema' });
  await expect(tree).toContainText('x-oathid');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the schema').toEqual([]);

  const stored = await admin<{ name?: string; schema?: { required?: string[] } }>(`/tenants/${tenantId}/schemas/sch_gate`);
  expect(stored.status).toBe(200);
  expect(stored.body.name).toBe('Gate schema');
  expect(stored.body.schema?.required).toEqual(['email']);
});

test('a person rotates the signing keys with the keyboard only, after the confirmation', async ({ page, browserName }) => {
  const before = await admin<{ data: SigningKeyItem[] }>(`/tenants/${tenantId}/keys`);
  expect(before.status).toBe(200);
  const nextKids = before.body.data.filter((k) => k.state === 'next').map((k) => k.kid);
  expect(nextKids.length).toBeGreaterThan(0);

  await signIn(page);
  await page.goto(`${env.adminUrl}/#/tenants/${tenantId}/keys`);
  await expect(page.getByRole('heading', { level: 1, name: 'Signing keys' })).toBeVisible();
  await settled(page);
  const table = page.getByRole('table', { name: 'Signing keys' });
  for (const kid of nextKids) await expect(table.getByRole('row', { name: new RegExp(kid) })).toContainText('Next');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the signing keys').toEqual([]);

  await tabTo(page, browserName, page.getByRole('button', { name: 'Rotate keys' }));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Rotate the signing keys of this tenant?')).toBeFocused();
  await expect(page.getByText('The previous key is retired.')).toBeVisible();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the confirmation').toEqual([]);
  await pressTab(page, browserName);
  await expect(page.getByRole('button', { name: 'Rotate the keys' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('status').filter({ hasText: 'The signing keys are rotated.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rotate keys' })).toBeFocused();
  for (const kid of nextKids) await expect(table.getByRole('row', { name: new RegExp(kid) })).toContainText('Current');

  const after = await admin<{ data: SigningKeyItem[] }>(`/tenants/${tenantId}/keys`);
  expect(after.body.data.filter((k) => k.state === 'current').map((k) => k.kid).sort()).toEqual([...nextKids].sort());
});

test('an owner creates an API key with the keyboard only, sees it one time, and revokes it', async ({ page, browserName }) => {
  // The default access "All tenants" sends ["*"] (oathid/sdk-node#120). An earlier server refuses that value.
  await requireServerFeatures('api_key_all_tenants');
  const name = `${KEY_MARK} ${browserName}`;
  if (browserName === 'chromium') await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  if (browserName === 'webkit') await page.context().grantPermissions(['clipboard-read']);
  await signIn(page);
  await page.goto(`${env.adminUrl}/#/api-keys`);
  await expect(page.getByRole('heading', { level: 1, name: 'API keys' })).toBeVisible();
  await settled(page);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the API keys').toEqual([]);

  await tabTo(page, browserName, page.getByRole('link', { name: 'Create API key' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Create an API key' })).toBeFocused();
  await pressTab(page, browserName);
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.keyboard.type(name);
  // The defaults: the role auditor (read only) and all tenants.
  await pressTab(page, browserName);
  await expect(page.getByLabel('Role')).toHaveValue('auditor');
  await pressTab(page, browserName);
  await expect(page.getByLabel('Tenant access')).toHaveValue('all');
  await pressTab(page, browserName);
  await expect(page.getByRole('button', { name: 'Create API key' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
  const secret = (await page.locator('#api-key-value').textContent()) ?? '';
  expect(secret.startsWith('oak_'), 'the key has the prefix oak_').toBe(true);
  expect(await statusWithKey(secret, '/tenants?limit=1'), 'the new key reads the tenants').toBe(200);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the new key').toEqual([]);

  await pressTab(page, browserName);
  await expect(page.getByRole('button', { name: 'Copy key' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The key is copied.' })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied === secret, 'the clipboard has the key').toBe(true);

  // The app does not keep the key: not in the storage and not in the URL.
  const kept = await page.evaluate((value) => {
    const texts = [location.href, JSON.stringify(history.state)];
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) texts.push(store.getItem(store.key(i)!) ?? '');
    }
    return texts.some((text) => text.includes(value));
  }, secret);
  expect(kept, 'the key is in the storage or the URL').toBe(false);

  await pressTab(page, browserName);
  await expect(page.getByRole('link', { name: 'Go to the API keys' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'API keys' })).toBeFocused();
  await settled(page);
  expect(await page.getByText(secret).count(), 'the list shows the key').toBe(0);

  const revoke = page.getByRole('button', { name: `Revoke ${name}`, exact: true });
  await tabTo(page, browserName, revoke, 200);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Revoke this API key?')).toBeFocused();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the confirmation').toEqual([]);
  await pressTab(page, browserName);
  await expect(page.getByRole('button', { name: 'Revoke the key' })).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(page.getByRole('status').filter({ hasText: `The API key ${name} is revoked.` })).toBeFocused();
  await expect(revoke).toHaveCount(0);
  expect(await statusWithKey(secret, '/tenants?limit=1'), 'the revoked key reads the tenants').toBe(401);
  const list = await admin<{ data: ApiKeyItem[] }>('/api-keys?limit=200');
  expect(list.body.data.filter((k) => k.name === name && !k.revoked_at)).toEqual([]);
});
