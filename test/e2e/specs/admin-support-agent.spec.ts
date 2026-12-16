import { expect, test, type Page } from '@playwright/test';
import { tabTo } from '../support/account-ui';
import { admin } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures, requireSupportAgentTenants } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the role support_agent reads a summary of the tenants of its API key in the admin app
// (oathid/sdk-node#114, server release 0.32.1). The test makes two tenants and a support_agent
// key with only the first tenant. A person signs in with that key with the keyboard only. The
// start page lists the first tenant and not the second tenant. The overview of the first tenant
// shows only the fields of a TenantSummary, with no action to change the tenant. The page of
// the second tenant shows "not found", as the Admin API gives 404 not_found for it.
//
// At the end, the test revokes the key and deletes the two tenants. Thus a subsequent gate sees
// no change.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

interface Tenant {
  id: string;
  name: string;
}

interface CreatedKey {
  id: string;
  key: string;
}

const tenants: Tenant[] = [];
let apiKey: CreatedKey | null = null;

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/**
 * A slug of 2 to 63 lowercase letters, digits and hyphens. After a failed test, the next
 * worker makes new tenants, thus each slug has a random part.
 */
function tenantSlug(label: string, browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `support-${label}-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
}

/** The fields of a TenantSummary (admin.yaml): only these members. */
const SUMMARY_FIELDS = ['id', 'issuer', 'name', 'slug', 'ui_url'];

/** Sends a request to the Admin API with the support_agent key, not with the key of the stack. */
async function asSupportAgent(path: string, init: RequestInit = {}): Promise<{ status: number; code: unknown; etag: string | null; members: string[] }> {
  const res = await fetch(`${env.adminUrl}/admin/v1${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${apiKey!.key}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const text = await res.text();
  const body = (text ? JSON.parse(text) : null) as { code?: unknown } | null;
  return { status: res.status, code: body?.code, etag: res.headers.get('etag'), members: body ? Object.keys(body).sort() : [] };
}

test.beforeAll(async ({ browserName }) => {
  await requireServerFeatures('admin_principal');
  for (const label of ['a', 'b']) {
    const slug = tenantSlug(label, browserName);
    const name = `Support gate ${label.toUpperCase()} ${browserName}`;
    const res = await admin<{ id: string }>('/tenants', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({ slug, name, issuer: `${env.issuer}/t/${slug}` }),
    });
    if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
    tenants.push({ id: res.body.id, name });
  }
  const res = await admin<CreatedKey>('/api-keys', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: `e2e support tenants ${browserName} ${env.runId}`, role: 'support_agent', tenant_ids: [tenants[0]!.id] }),
  });
  if (res.status !== 201 || !res.body.key) throw new Error(`POST /admin/v1/api-keys (support_agent): HTTP ${res.status}`);
  apiKey = res.body;
});

test.afterAll(async () => {
  const failed: string[] = [];
  // Revoke the key first: it refers to the first tenant.
  if (apiKey) {
    const res = await admin<unknown>(`/api-keys/${encodeURIComponent(apiKey.id)}`, { method: 'DELETE' });
    if (res.status !== 204) failed.push(`DELETE /api-keys/{key_id}: HTTP ${res.status}`);
    apiKey = null;
  }
  for (const tenant of tenants.splice(0)) {
    const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenant.id)}`, { method: 'DELETE' });
    if (res.status !== 204) failed.push(`DELETE /tenants/${tenant.id}: HTTP ${res.status}`);
  }
  if (failed.length) throw new Error(`The cleanup did not complete: ${failed.join(', ')}`);
});

test('support_agent: a person signs in with the keyboard only, and sees only the summary of the tenant of the key, with no action', async ({ page }) => {
  await requireSupportAgentTenants(apiKey!.key);
  const [assigned, other] = tenants as [Tenant, Tenant];
  const main = page.locator('main');
  const nav = page.getByRole('navigation', { name: 'Main' });
  // Each request of the page to the Admin API, and each response with the status 403.
  const requests: string[] = [];
  const refused: string[] = [];
  page.on('response', (res) => {
    const url = new URL(res.url());
    if (!url.pathname.startsWith('/admin/v1/')) return;
    requests.push(`${res.request().method()} ${url.pathname}`);
    if (res.status() === 403) refused.push(`${res.request().method()} ${url.pathname}`);
  });

  // The sign-in with the keyboard only.
  await page.goto(`${env.adminUrl}/#/sign-in`);
  await expect(h1(page, 'Sign in')).toBeVisible();
  await tabTo(page, page.getByLabel('API key'));
  await page.keyboard.type(apiKey!.key);
  await page.keyboard.press('Enter');
  await expect(h1(page, 'Tenants')).toBeFocused();
  await expect(page.getByRole('banner').locator('.principal dd').nth(1)).toHaveText('Support agent');

  // The start page lists the tenant of the key, and not the second tenant. It has no action to change a tenant.
  const list = main.getByRole('table', { name: 'Tenants' });
  await expect(list.getByRole('link')).toHaveText([assigned.name]);
  await expect(list.getByRole('columnheader')).toHaveText(['Name', 'Slug', 'Issuer', 'ID']);
  await expect(list.getByRole('cell').nth(3)).toHaveText(assigned.id);
  await expect(main.getByText(other.name)).toHaveCount(0);
  await expect(main.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
  await expect(main.getByRole('button')).toHaveCount(0);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the tenant list of a support agent').toEqual([]);

  // The overview of the tenant of the key: only the fields of the summary, and no action to change or delete the tenant.
  await tabTo(page, list.getByRole('link', { name: assigned.name }));
  await page.keyboard.press('Enter');
  await expect(h1(page, assigned.name)).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`#/tenants/${assigned.id}$`));
  await expect(nav.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(main.locator('.properties dt')).toHaveText(['ID', 'Name', 'Slug', 'Issuer', 'UI URL']);
  await expect(main.locator('.properties code').first()).toHaveText(assigned.id);
  await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Manage this tenant']);
  await expect(main.getByRole('button')).toHaveCount(0);
  await expect(main.locator('form')).toHaveCount(0);
  await expect(main.getByRole('link', { name: /create|edit|change|delete/i })).toHaveCount(0);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the tenant summary of a support agent').toEqual([]);

  // The page of the second tenant shows "not found", and the app sends no request for that tenant.
  await page.goto(`${env.adminUrl}/#/tenants/${other.id}`);
  await expect(h1(page, 'Page not found')).toBeVisible();
  await expect(main.getByRole('link', { name: 'Go to the list of tenants' })).toHaveAttribute('href', '#/tenants');
  await expect(page.locator('.nav-tenant')).toHaveCount(0);
  expect(requests.filter((r) => r.includes(other.id)), 'requests for the second tenant').toEqual([]);
  expect(refused, 'requests that the Admin API refused with 403').toEqual([]);

  // The Admin API agrees. The key reads a summary of its tenant, without `settings` and without an ETag. It gets
  // 404 for the second tenant, and it cannot make a tenant.
  const read = await asSupportAgent(`/tenants/${assigned.id}`);
  expect(read).toMatchObject({ status: 200, etag: null, members: SUMMARY_FIELDS });
  expect(await asSupportAgent(`/tenants/${other.id}`)).toMatchObject({ status: 404, code: 'not_found' });
  const create = await asSupportAgent('/tenants', { method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() }, body: '{}' });
  expect(create).toMatchObject({ status: 403, code: 'forbidden' });
});
