import { expect, test, type Locator, type Page } from '@playwright/test';
import { pressTab, tabTo } from '../support/account-ui';
import { admin } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the admin pages for the module configuration and the secrets of a tenant
// (oathid/sdk-node#79), and the new members of the flow definitions, against the Admin API
// of the stack. A person does each flow with the keyboard only: Tab, Space, Enter and typed
// text. The Admin API of the stack then shows the result.
//
// The server features are of Preview 3: the module catalog and the tenant secrets
// (oathid/oathid#30), the module configuration (oathid/oathid#194) and the warnings of a
// tenant (oathid/oathid#34). Without its feature, a test skips, and the skip text gives the
// response of the server (support/capabilities.ts).
//
// A subsequent gate must not see a change of these tests. Thus the tests use a tenant of
// their own, and the last step deletes the tenant. A test never writes a secret value to a
// log or to the message of an assertion.

// The injection of axe-core must not depend on the Content Security Policy of the UI.
test.use({ bypassCSP: true });

const MANY_TABS = 120;

interface CatalogModule {
  id: string;
  slot: string | null;
  permitted: boolean;
  config_schema: { properties?: Record<string, { type?: unknown }> } | null;
}

interface TenantRead {
  name: string;
  settings: { modules?: Record<string, string>; module_config?: Record<string, unknown> };
  warnings?: string[];
}

let tenantId = '';

/** A slug of lowercase letters, digits and hyphens. After a failed test, the next worker makes a new tenant, thus the slug has a random part. */
function tenantSlug(browserName: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `mod-${browserName}-${env.runId}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 55) + `-${random}`;
}

/** Opens a page of the admin app for the tenant of the tests, signed in with the API key of the stack. */
async function openAdmin(page: Page, path: string): Promise<void> {
  await page.addInitScript((key) => sessionStorage.setItem('oathid.admin.apiKey', key), env.adminKey);
  await page.goto(`${env.adminUrl}/#/tenants/${tenantId}${path ? `/${path}` : ''}`);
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

test.beforeAll(async ({ browserName }) => {
  const slug = tenantSlug(browserName);
  const res = await admin<{ id: string }>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug, name: `Modules gate ${browserName}`, issuer: `${env.issuer}/t/${slug}` }),
  });
  if (res.status !== 201) throw new Error(`POST /tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  tenantId = res.body.id;
});

test.afterAll(async () => {
  if (!tenantId) return;
  const res = await admin<unknown>(`/tenants/${encodeURIComponent(tenantId)}`, { method: 'DELETE' });
  expect(res.status, 'DELETE of the tenant of the tests').toBe(204);
});

test('the modules page shows the module of each slot of the catalog, and a save sends If-Match', async ({ page }) => {
  await requireServerFeatures('admin_modules', 'module_config');
  const catalog = await admin<{ data: CatalogModule[] }>('/modules');
  expect(catalog.status).toBe(200);
  const before = await admin<TenantRead>(`/tenants/${tenantId}`);
  const modules = before.body.settings.modules ?? {};
  await openAdmin(page, 'modules');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the modules page').toEqual([]);

  const slots = [...new Set(catalog.body.data.map((m) => m.slot).filter((slot): slot is string => typeof slot === 'string' && slot !== ''))];
  for (const slot of slots) {
    const group = page.getByRole('group', { name: slot, exact: true });
    await expect(group).toBeVisible();
    const current = modules[slot] ?? '';
    if (slot === 'keys.driver') {
      // The key driver cannot change: the page shows it without a select.
      await expect(group.getByRole('combobox', { name: 'Module', exact: true })).toHaveCount(0);
      continue;
    }
    const select = group.getByRole('combobox', { name: 'Module', exact: true });
    await expect(select).toHaveValue(current);
    // The select offers the permitted modules of the slot and the module of the tenant, never a refused module.
    const offered = await select.locator('option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    expect(offered, slot).toEqual(catalog.body.data.filter((m) => m.slot === slot && (m.permitted || m.id === current)).map((m) => m.id));
    // The form of the module of the tenant has a field for each member of its schema.
    const module = catalog.body.data.find((m) => m.id === current);
    const members = Object.keys(module?.config_schema?.properties ?? {});
    for (const member of members) await expect(page.locator(`[id="config-${slot}-${member}"]`)).toHaveCount(1);
  }

  // A different person renames the tenant after the read of the page: the save gets 412.
  const read = await admin(`/tenants/${tenantId}`);
  const renamed = await admin(`/tenants/${tenantId}`, {
    method: 'PATCH',
    headers: { 'If-Match': read.headers.get('etag') ?? '' },
    body: JSON.stringify({ name: `Modules gate renamed ${env.runId}` }),
  });
  expect(renamed.status).toBe(200);
  await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
  await page.keyboard.press('Enter');
  const alert = page.getByRole('alert');
  await expect(alert).toBeFocused();
  await expect(alert).toContainText('Another person or process changed this item after you opened it.');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the alert of the 412 response').toEqual([]);
  await pressTab(page);
  await expect(alert.getByRole('button', { name: 'Reload the current version' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);

  // The save after the reload sends the new ETag. The form changed nothing, thus the modules stay.
  await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
  const after = await admin<TenantRead>(`/tenants/${tenantId}`);
  expect(after.body.name).toBe(`Modules gate renamed ${env.runId}`);
  expect(after.body.settings.modules).toEqual(modules);
  expect(after.body.settings.module_config).toEqual(before.body.settings.module_config);
});

test('a person sets, changes and deletes a secret with the keyboard only, and the page never shows a value', async ({ page, browserName }) => {
  await requireServerFeatures('tenant_secrets');
  const name = `e2e_${browserName}_key`;
  const value = `e2e-${crypto.randomUUID()}-ä`;
  const changed = `e2e-${crypto.randomUUID()}`;
  await openAdmin(page, 'secrets');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the secrets page').toEqual([]);

  await tabTo(page, page.locator('#secret-name'), MANY_TABS);
  await page.keyboard.type(name);
  await pressTab(page);
  await expect(page.locator('#secret-value')).toBeFocused();
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: `The secret ${name} is set.` })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('Set');
  expect(await pageHolds(page, value), 'the page holds the value of the secret').toBe(false);

  // The Admin API gives the name and the times, never the value. The audit events do not have the value.
  const list = await admin<{ data: Array<{ name: string }> }>(`/tenants/${tenantId}/secrets`);
  expect(list.body.data.map((s) => s.name)).toContain(name);
  expect(JSON.stringify(list.body).includes(value), 'the list holds the value').toBe(false);
  const audit = await admin<unknown>(`/tenants/${tenantId}/audit-events?limit=50`);
  expect(JSON.stringify(audit.body).includes(value), 'the audit events hold the value').toBe(false);

  // A new value for the same name, after a reload of the page.
  await page.reload();
  await settled(page);
  await tabTo(page, page.getByRole('button', { name: `Set a new value of ${name}` }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.locator('#secret-value')).toBeFocused();
  await page.keyboard.type(changed);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: `The secret ${name} is set.` })).toBeVisible();
  expect(await pageHolds(page, changed), 'the page holds the new value of the secret').toBe(false);

  // The delete, after a confirmation. The list is above the form, thus the focus goes back.
  await shiftTabTo(page, page.getByRole('button', { name: `Delete ${name}` }));
  await page.keyboard.press('Enter');
  await expect(page.getByText('Delete this secret?')).toBeFocused();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the confirmation').toEqual([]);
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Delete the secret' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: `The secret ${name} is deleted.` })).toBeFocused();
  const rest = await admin<{ data: Array<{ name: string }> }>(`/tenants/${tenantId}/secrets`);
  expect(rest.body.data.map((s) => s.name)).not.toContain(name);
});

test('a person adds the password method to the sign-in flow with the keyboard only', async ({ page }) => {
  await requireServerFeatures('password');
  await openAdmin(page, 'flow-definitions/sign_in');
  const methods = page.getByRole('group', { name: 'Methods' });
  await expect(methods.getByRole('checkbox')).toHaveCount(5);
  await expect(page.getByLabel('Profile step')).toBeVisible();
  const before = await admin<{ methods: string[] }>(`/tenants/${tenantId}/flow-definitions/sign_in`);
  await tabTo(page, page.locator('#method-password'), MANY_TABS);
  await page.keyboard.press('Space');
  await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
  const after = await admin<{ methods: string[] }>(`/tenants/${tenantId}/flow-definitions/sign_in`);
  expect(after.body.methods).toEqual([...before.body.methods, 'password']);
});

test('the tenant page shows each warning of the Admin API', async ({ page }) => {
  await requireServerFeatures('tenant_warnings');
  const tenant = await admin<TenantRead>(`/tenants/${tenantId}`);
  const codes = tenant.body.warnings ?? [];
  await openAdmin(page, '');
  const notice = page.getByRole('region', { name: 'Warnings' });
  if (codes.length === 0) {
    await expect(notice).toHaveCount(0);
    return;
  }
  await expect(notice.locator('code')).toHaveText(codes);
  if (codes.includes('breached_passwords_missing')) {
    await expect(notice).toContainText('Passwords are on, but no list of breached passwords is loaded.');
  }
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the warnings').toEqual([]);
});
