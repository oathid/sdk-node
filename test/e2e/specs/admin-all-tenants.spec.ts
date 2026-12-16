import { expect, test, type Page } from '@playwright/test';
import { tabTo } from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the access of an API key to all tenants (oathid/sdk-node#120, server release 0.33.1).
// The value ["*"] in tenant_ids gives a key of the roles tenant_admin, support_agent or auditor
// access to all tenants. The server refuses such a key without tenants.
//
// The first test makes a tenant_admin key with "All tenants" in the admin app, with the keyboard
// only. A person signs in with that key. The start page lists the two tenants of the test and the
// dev tenant, and the person opens a tenant. The second test sends incorrect lists to the Admin API.
//
// The tests skip if the server does not have the value ["*"]. At the end, the test revokes each
// key of this run and deletes the two tenants. Thus a subsequent gate sees no change. A test never
// writes a new API key to a log or to a message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

interface Tenant {
  id: string;
  name: string;
}

interface ApiKeyItem {
  id: string;
  name: string;
  role: string;
  tenant_ids: string[];
  revoked_at?: string | null;
}

interface Problem {
  code?: string;
  errors?: Array<{ pointer?: string; code?: string }>;
}

/** The text in the name of each API key that a test of this run makes. */
const KEY_MARK = `all-tenants gate ${env.runId}`;

const tenants: Tenant[] = [];

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/**
 * A slug of 2 to 63 lowercase letters, digits and hyphens. After a failed test, the next
 * worker makes new tenants, thus each slug has a random part.
 */
function tenantSlug(label: string, browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `all-${label}-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
}

/** List all API keys of the stack: each page, until the response has no next_cursor. */
async function listKeys(): Promise<ApiKeyItem[]> {
  const keys: ApiKeyItem[] = [];
  let cursor: string | null | undefined = null;
  do {
    const res: { status: number; body: { data?: ApiKeyItem[]; next_cursor?: string | null } } = await admin(
      `/api-keys?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    if (res.status !== 200) throw new Error(`GET /api-keys: HTTP ${res.status}`);
    keys.push(...(res.body.data ?? []));
    cursor = res.body.next_cursor;
  } while (cursor);
  return keys;
}

/** Revoke each API key of this run that is not revoked. */
async function revokeKeysOfThisRun(): Promise<string[]> {
  const failed: string[] = [];
  for (const key of await listKeys()) {
    if (key.name.includes(KEY_MARK) && !key.revoked_at) {
      const res = await admin<unknown>(`/api-keys/${encodeURIComponent(key.id)}`, { method: 'DELETE' });
      if (res.status !== 204) failed.push(`DELETE /api-keys/${key.id}: HTTP ${res.status}`);
    }
  }
  return failed;
}

/** Send a request to the Admin API with a different API key. Give the status and the body. */
async function withKey<T>(key: string, path: string): Promise<{ status: number; body: T }> {
  const res = await fetch(`${env.adminUrl}/admin/v1${path}`, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' } });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as T };
}

test.beforeAll(async ({ browserName }) => {
  await requireServerFeatures('admin_principal', 'api_key_all_tenants');
  for (const label of ['a', 'b']) {
    const slug = tenantSlug(label, browserName);
    const name = `All tenants gate ${label.toUpperCase()} ${browserName}`;
    const res = await admin<{ id: string }>('/tenants', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ slug, name, issuer: `${env.issuer}/t/${slug}` }),
    });
    if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    tenants.push({ id: res.body.id, name });
  }
});

test.afterAll(async () => {
  const failed = await revokeKeysOfThisRun();
  for (const tenant of tenants.splice(0)) {
    const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenant.id)}`, { method: 'DELETE' });
    if (res.status !== 204) failed.push(`DELETE /tenants/${tenant.id}: HTTP ${res.status}`);
  }
  if (failed.length) throw new Error(`The cleanup did not complete: ${failed.join(', ')}`);
});

test('a person makes a key for all tenants in the admin app, signs in with it, and the app lists all tenants', async ({ page, browser, browserName }) => {
  const name = `${KEY_MARK} ${browserName}`;
  const [first, second] = tenants as [Tenant, Tenant];
  const dev = await admin<Tenant>(`/tenants/${await devTenantId()}`);
  expect(dev.status).toBe(200);

  // The owner key of the stack makes a tenant_admin key with "All tenants", with the keyboard only.
  await page.addInitScript((key) => sessionStorage.setItem('oathid.admin.apiKey', key), env.adminKey);
  await page.goto(`${env.adminUrl}/#/api-keys/new`);
  await expect(h1(page, 'Create an API key')).toBeVisible();
  await tabTo(page, page.getByLabel('Name'));
  await page.keyboard.type(name);
  await tabTo(page, page.getByLabel('Role'));
  await page.keyboard.type('Tenant');
  await expect(page.getByLabel('Role')).toHaveValue('tenant_admin');
  await tabTo(page, page.getByLabel('Tenant access'));
  await expect(page.getByLabel('Tenant access')).toHaveValue('all');
  await tabTo(page, page.getByRole('button', { name: 'Create API key' }));
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
  await expect(page.getByRole('definition').filter({ hasText: 'All tenants' })).toHaveCount(1);
  const secret = (await page.locator('#api-key-value').textContent()) ?? '';
  expect(secret.startsWith('oak_'), 'the key has the prefix oak_').toBe(true);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the new key').toEqual([]);

  // The Admin API keeps ["*"]. The list of the admin app shows "All tenants", not "*".
  const created = (await listKeys()).find((k) => k.name === name && !k.revoked_at);
  expect(created, 'the new key is in the list of the Admin API').toBeDefined();
  expect(created).toMatchObject({ role: 'tenant_admin', tenant_ids: ['*'] });
  await tabTo(page, page.getByRole('link', { name: 'Go to the API keys' }));
  await page.keyboard.press('Enter');
  await expect(h1(page, 'API keys')).toBeFocused();
  const row = page.getByRole('row', { name: new RegExp(name) });
  await expect(row).toContainText('All tenants');
  await expect(row).not.toContainText('*');

  // The credential of the new key gives ["*"].
  const me = await withKey<{ role?: string; tenant_ids?: string[] }>(secret, '/me');
  expect(me).toMatchObject({ status: 200, body: { role: 'tenant_admin', tenant_ids: ['*'] } });

  // A person signs in with the new key in a new browser context, with the keyboard only.
  const context = await browser.newContext({ bypassCSP: true });
  try {
    const signedIn = await context.newPage();
    await signedIn.goto(`${env.adminUrl}/#/sign-in`);
    await expect(h1(signedIn, 'Sign in')).toBeVisible();
    await tabTo(signedIn, signedIn.getByLabel('API key'));
    await signedIn.keyboard.type(secret);
    await signedIn.keyboard.press('Enter');
    await expect(h1(signedIn, 'Tenants')).toBeFocused();
    await expect(signedIn.getByRole('banner').locator('.principal dd').nth(1)).toHaveText('Tenant admin');

    // The start page lists all tenants, with a link to each tenant: the two tenants of the test and the dev tenant.
    const list = signedIn.locator('main').getByRole('table', { name: 'Tenants' });
    for (const tenant of [dev.body, first, second]) {
      await expect(list.getByRole('link', { name: tenant.name, exact: true }), tenant.name).toHaveAttribute('href', `#/tenants/${tenant.id}`);
    }
    expect(await axeViolations(signedIn), 'WCAG 2.2 AA violations on the tenant list of a key for all tenants').toEqual([]);

    // The person opens the second tenant, and then its clients.
    await tabTo(signedIn, list.getByRole('link', { name: second.name, exact: true }), 200);
    await signedIn.keyboard.press('Enter');
    await expect(h1(signedIn, second.name)).toBeFocused();
    await expect(signedIn).toHaveURL(new RegExp(`#/tenants/${second.id}$`));
    await tabTo(signedIn, signedIn.getByRole('region', { name: 'Manage this tenant' }).getByRole('link', { name: 'Clients' }));
    await signedIn.keyboard.press('Enter');
    await expect(h1(signedIn, 'Clients')).toBeFocused();
    await expect(signedIn.getByRole('link', { name: 'Create client' })).toBeVisible();
  } finally {
    await context.close();
  }

  // The Admin API agrees: the key lists the two tenants of the test and the dev tenant.
  const listed = await withKey<{ data: Tenant[] }>(secret, '/tenants?limit=200');
  expect(listed.status).toBe(200);
  expect(listed.body.data.map((t) => t.id)).toEqual(expect.arrayContaining([dev.body.id, first.id, second.id]));
});

test('the Admin API refuses a key without tenants, and "*" together with a tenant ID', async ({ browserName }) => {
  const name = `${KEY_MARK} refused ${browserName}`;
  const create = (body: Record<string, unknown>) =>
    admin<Problem>('/api-keys', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ name, ...body }),
    });
  const cases: Array<{ label: string; body: Record<string, unknown>; code: string }> = [
    { label: 'an auditor key with an empty list', body: { role: 'auditor', tenant_ids: [] }, code: 'required' },
    { label: 'a support_agent key without tenant_ids', body: { role: 'support_agent' }, code: 'required' },
    { label: 'a tenant_admin key with "*" and a tenant ID', body: { role: 'tenant_admin', tenant_ids: ['*', tenants[0]!.id] }, code: 'not_permitted' },
    { label: 'an owner key with ["*"]', body: { role: 'owner', tenant_ids: ['*'] }, code: 'not_permitted' },
  ];
  for (const { label, body, code } of cases) {
    const res = await create(body);
    expect(res.status, label).toBe(400);
    expect(res.body.code, label).toBe('validation_failed');
    expect(res.body.errors, label).toContainEqual(expect.objectContaining({ pointer: '/tenant_ids', code }));
  }

  // The server made no key.
  expect((await listKeys()).filter((k) => k.name === name)).toEqual([]);
});
