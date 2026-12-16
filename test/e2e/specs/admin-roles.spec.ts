import { expect, test, type Locator, type Page } from '@playwright/test';
import { tabTo } from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures, requireSupportAgentTenants } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the admin app shows only the actions that the role of the API key can do
// (oathid/sdk-node#16). The owner key of the stack makes one API key for each role. The
// test signs in to the admin app with each key, and examines the actions on the pages. The app
// must send no request that the Admin API refuses with 403. At the end, the test revokes
// the keys. The gate runs before the attack simulator and before the gates in Firefox and
// WebKit, thus it leaves no key that is not revoked. It skips if the server has no GET /me.

// The injection of axe-core must not depend on the Content Security Policy of the UIs.
test.use({ bypassCSP: true });
test.describe.configure({ mode: 'serial' });

type Role = 'owner' | 'tenant_admin' | 'support_agent' | 'auditor';
const ROLES: Role[] = ['owner', 'tenant_admin', 'support_agent', 'auditor'];

const LABELS: Record<Role, string> = {
  owner: 'Owner',
  tenant_admin: 'Tenant admin',
  support_agent: 'Support agent',
  auditor: 'Auditor',
};

/* The expected actions of each role, from x-oathid-roles of the contract (admin.yaml). */
interface Expected {
  /** The start page lists the tenants. Else it is the page without access. */
  listTenants: boolean;
  createTenant: boolean;
  createIdentity: boolean;
  /** Null: the role cannot open the clients. */
  createClient: boolean | null;
  /** Null: the role cannot open the schemas and the signing keys. */
  keys: { createSchema: boolean; rotateKeys: boolean } | null;
  /** The list of the API keys: the owner only. */
  apiKeys: boolean;
  /** Themes, risk policy, flow definitions and webhooks: null if the role cannot open them, else if it can change them. */
  config: { change: boolean } | null;
  /** The links of the navigation on a page of the tenant. */
  navShown: string[];
  navHidden: string[];
  /** The pages that the role cannot open, after "#/tenants/{tenant_id}". "" is the tenant page. */
  noAccess: string[];
}

const CONFIG_NAV = ['Themes', 'Risk policy', 'Flow definitions', 'Webhooks'];
// Module configuration and tenant secrets (oathid/sdk-node#79).
const MODULES_NAV = ['Modules', 'Secrets'];
const TENANT_NAV = ['Tenants', 'Overview', 'Clients', 'Identities', 'Audit events', 'Schemas', 'Signing keys', ...CONFIG_NAV, ...MODULES_NAV];

const EXPECTED: Record<Role, Expected> = {
  owner: {
    listTenants: true,
    createTenant: true,
    createIdentity: true,
    createClient: true,
    keys: { createSchema: true, rotateKeys: true },
    apiKeys: true,
    config: { change: true },
    navShown: [...TENANT_NAV, 'API keys'],
    navHidden: [],
    noAccess: [],
  },
  tenant_admin: {
    listTenants: true,
    createTenant: false,
    createIdentity: true,
    createClient: true,
    keys: { createSchema: true, rotateKeys: true },
    apiKeys: false,
    config: { change: true },
    navShown: TENANT_NAV,
    navHidden: ['API keys'],
    noAccess: [],
  },
  // The role reads a TenantSummary of each tenant of its key (oathid/sdk-node#114, server release 0.32.1).
  support_agent: {
    listTenants: true,
    createTenant: false,
    createIdentity: false,
    createClient: null,
    keys: null,
    apiKeys: false,
    config: null,
    navShown: ['Tenants', 'Overview', 'Identities', 'Audit events'],
    navHidden: ['Clients', 'Schemas', 'Signing keys', 'API keys', ...CONFIG_NAV, ...MODULES_NAV],
    noAccess: ['/clients', '/identities/new', '/schemas', '/keys', '/themes', '/risk-policy', '/flow-definitions', '/webhooks', '/modules', '/secrets'],
  },
  auditor: {
    listTenants: true,
    createTenant: false,
    createIdentity: false,
    createClient: false,
    keys: { createSchema: false, rotateKeys: false },
    apiKeys: false,
    config: { change: false },
    navShown: TENANT_NAV,
    navHidden: ['API keys'],
    noAccess: ['/clients/new', '/identities/new', '/schemas/new', '/themes/new', '/webhooks/new'],
  },
};

interface CreatedKey {
  id: string;
  name: string;
  role: Role;
  key: string;
}

const keys = new Map<Role, CreatedKey>();
let tenantId = '';

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/**
 * Push Shift+Tab until the element has the focus: the focus goes back to an earlier control.
 * WebKit on macOS needs Option, as for pressTab (support/account-ui.ts).
 */
async function shiftTabTo(page: Page, target: Locator, max = 15): Promise<void> {
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press(process.platform === 'darwin' && webkit ? 'Alt+Shift+Tab' : 'Shift+Tab');
  }
  await expect(target).toBeFocused();
}

test.beforeAll(async ({ browserName }) => {
  await requireServerFeatures('admin_principal');
  tenantId = await devTenantId();
  for (const role of ROLES) {
    const res = await admin<CreatedKey>('/api-keys', {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        name: `e2e ${role} ${browserName} ${env.runId}`,
        role,
        // The owner has access to all tenants. The other keys get the dev tenant only.
        ...(role === 'owner' ? {} : { tenant_ids: [tenantId] }),
      }),
    });
    if (res.status !== 201 || !res.body.key) throw new Error(`POST /admin/v1/api-keys (${role}): HTTP ${res.status}`);
    keys.set(role, res.body);
  }
});

test.afterAll(async () => {
  const failed: string[] = [];
  for (const [role, key] of keys) {
    const res = await admin<unknown>(`/api-keys/${encodeURIComponent(key.id)}`, { method: 'DELETE' });
    if (res.status !== 204) failed.push(`${role}: HTTP ${res.status}`);
  }
  keys.clear();
  if (failed.length) throw new Error(`DELETE /admin/v1/api-keys did not revoke each key: ${failed.join(', ')}`);
});

/** Record each response of the Admin API with the status 403: the app showed an action that the role cannot do. */
function recordRefused(page: Page): string[] {
  const refused: string[] = [];
  page.on('response', (res) => {
    if (res.status() === 403 && new URL(res.url()).pathname.startsWith('/admin/v1/')) {
      refused.push(`${res.request().method()} ${new URL(res.url()).pathname}`);
    }
  });
  return refused;
}

async function signIn(page: Page, key: CreatedKey): Promise<void> {
  await page.goto(`${env.adminUrl}/#/sign-in`);
  await page.getByLabel('API key').fill(key.key);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('main h1')).not.toHaveText('Sign in');
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

async function open(page: Page, hash: string): Promise<void> {
  await page.goto(`${env.adminUrl}/${hash}`);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

async function expectHeader(page: Page, key: CreatedKey): Promise<void> {
  await expect(page.getByRole('banner').locator('.principal dd')).toHaveText([key.name, LABELS[key.role]]);
}

for (const role of ROLES) {
  const expected = EXPECTED[role];

  test(`${role}: the admin app shows only the permitted actions`, async ({ page }) => {
    const key = keys.get(role)!;
    if (role === 'support_agent') await requireSupportAgentTenants(key.key);
    const refused = recordRefused(page);
    const main = page.locator('main');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const tenant = `#/tenants/${tenantId}`;
    await signIn(page, key);
    await expectHeader(page, key);

    // The start page: the tenants of the key. The keys of the other roles have the dev tenant only.
    if (expected.listTenants) {
      await expect(h1(page, 'Tenants')).toBeVisible();
      const links = main.getByRole('table', { name: 'Tenants' }).getByRole('link');
      if (role === 'owner') await expect(links.first()).toBeVisible();
      else await expect(links).toHaveCount(1);
    } else {
      await expect(h1(page, 'No access to this page')).toBeVisible();
    }
    await expect(main.getByRole('link', { name: 'Create tenant' })).toHaveCount(expected.createTenant ? 1 : 0);

    // The tenant page: no role can change or delete the tenant on it. A support agent gets the summary, without `settings`.
    if (!expected.noAccess.includes('')) {
      await open(page, tenant);
      await expect(nav.getByRole('link', { name: 'Overview', exact: true })).toHaveAttribute('aria-current', 'page');
      await expect(main.locator('.properties code').first()).toHaveText(tenantId);
      await expect(main.getByRole('heading', { name: 'Settings' })).toHaveCount(role === 'support_agent' ? 0 : 1);
      await expect(main.getByRole('button')).toHaveCount(0);
      await expect(main.locator('form')).toHaveCount(0);
    }

    // The identities of the dev tenant: each role can open them.
    await open(page, `${tenant}/identities`);
    await expect(h1(page, 'Identities')).toBeVisible();
    for (const name of expected.navShown) await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
    for (const name of expected.navHidden) await expect(nav.getByRole('link', { name, exact: true })).toHaveCount(0);
    await expect(main.getByRole('link', { name: 'Create identity' })).toHaveCount(expected.createIdentity ? 1 : 0);

    await open(page, `${tenant}/audit-events`);
    await expect(h1(page, 'Audit events')).toBeVisible();

    if (expected.createClient !== null) {
      await open(page, `${tenant}/clients`);
      await expect(h1(page, 'Clients')).toBeVisible();
      await expect(main.getByRole('link', { name: 'Create client' })).toHaveCount(expected.createClient ? 1 : 0);
    }
    if (expected.keys) {
      await open(page, `${tenant}/schemas`);
      await expect(h1(page, 'Identity schemas')).toBeVisible();
      await expect(main.getByRole('link', { name: 'Create schema' })).toHaveCount(expected.keys.createSchema ? 1 : 0);
      await open(page, `${tenant}/keys`);
      await expect(h1(page, 'Signing keys')).toBeVisible();
      await expect(main.getByRole('button', { name: 'Rotate keys' })).toHaveCount(expected.keys.rotateKeys ? 1 : 0);
    }
    if (expected.config) {
      const change = expected.config.change;
      await open(page, `${tenant}/themes`);
      await expect(main.getByRole('link', { name: 'Create theme' })).toHaveCount(change ? 1 : 0);
      await open(page, `${tenant}/webhooks`);
      await expect(main.getByRole('link', { name: 'Create webhook' })).toHaveCount(change ? 1 : 0);
      // The risk policy: the edit form for a role that can change it, else the values without a form.
      await open(page, `${tenant}/risk-policy`);
      await expect(h1(page, 'Risk policy')).toBeVisible();
      await expect(main.getByRole('button', { name: 'Save changes' })).toHaveCount(change ? 1 : 0);
      await expect(main.getByRole('heading', { name: 'Current values' })).toHaveCount(change ? 0 : 1);
    }
    if (expected.apiKeys) {
      await open(page, '#/api-keys');
      await expect(main.getByRole('link', { name: 'Create API key' })).toBeVisible();
    } else {
      await open(page, '#/api-keys');
      await expect(h1(page, 'No access to this page'), 'the API keys').toBeVisible();
    }
    if (!expected.createTenant) {
      await open(page, '#/tenants/new');
      await expect(h1(page, 'No access to this page')).toBeVisible();
    }
    for (const path of expected.noAccess) {
      await open(page, `${tenant}${path}`);
      await expect(h1(page, 'No access to this page'), path || 'the tenant page').toBeVisible();
    }

    expect(refused, 'requests that the Admin API refused with 403').toEqual([]);
  });
}

test('support_agent: a person signs in with the keyboard only, opens the overview of the tenant, and then its identities', async ({ page }) => {
  const key = keys.get('support_agent')!;
  await requireSupportAgentTenants(key.key);
  const refused = recordRefused(page);
  await page.goto(`${env.adminUrl}/#/sign-in`);
  await expect(h1(page, 'Sign in')).toBeVisible();
  await tabTo(page, page.getByLabel('API key'));
  await page.keyboard.type(key.key);
  await page.keyboard.press('Enter');
  await expect(h1(page, 'Tenants')).toBeFocused();
  await expectHeader(page, key);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the start page of a support agent').toEqual([]);

  // The key has the dev tenant only, thus the list has one link: the name of that tenant.
  await tabTo(page, page.getByRole('main').getByRole('table', { name: 'Tenants' }).getByRole('link'));
  await page.keyboard.press('Enter');
  await expect(page.locator('main h1')).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`#/tenants/${tenantId}$`));

  await tabTo(page, page.getByRole('region', { name: 'Manage this tenant' }).getByRole('link', { name: 'Identities' }));
  await page.keyboard.press('Enter');
  await expect(h1(page, 'Identities')).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`#/tenants/${tenantId}/identities$`));
  await expect(page.getByRole('link', { name: 'Create identity' })).toHaveCount(0);

  // The header is before the page. The list of the identities can have many links, thus go back.
  await shiftTabTo(page, page.getByRole('button', { name: 'Sign out' }));
  await page.keyboard.press('Enter');
  await expect(h1(page, 'Sign in')).toBeFocused();
  expect(refused, 'requests that the Admin API refused with 403').toEqual([]);
});
