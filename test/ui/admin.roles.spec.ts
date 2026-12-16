import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  API_KEY,
  mockRolesApi,
  OTHER_TENANT_ID,
  principal,
  problem,
  refused,
  roleScreen,
  ROLES,
  settled,
  signIn,
  STORAGE_KEY,
  TENANT_ID,
  type Role,
} from './admin-roles-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { emulateForcedColors, pressTab } from './browsers';
import { describeScreenGates } from './screen-gates';

// The admin app shows only the actions that the role of the API key can do
// (oathid/sdk-node#16). The tests mock GET /me for each role. The mock refuses each request
// that the role cannot do, from x-oathid-roles of openapi/admin.yaml. Each test makes sure
// that the app sent no such request. The keyboard tests use Tab (pressTab), Enter and
// typed text only, no click().

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const T = `#/tenants/${TENANT_ID}`;

/* The labels of the roles in the header. */
const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  tenant_admin: 'Tenant admin',
  support_agent: 'Support agent',
  auditor: 'Auditor',
};

/* The expected actions of each role, from x-oathid-roles of admin.yaml. */
interface Expected {
  createTenant: boolean;
  /** The columns of the tenant list. A TenantSummary has no times, thus the list has no column "Created" for it. */
  columns: string[];
  /** The names of the values on the tenant page: all the fields of a Tenant, or the fields of a TenantSummary. */
  properties: string[];
  /** The links of the navigation on the start page. */
  startNav: string[];
  /** The links of the navigation on a page of the tenant. */
  nav: string[];
  /** The links of "Manage this tenant" on the tenant page. Each role can open the tenant page (oathid/sdk-node#114). */
  manage: string[];
  /** Null: the role cannot open the clients. */
  createClient: boolean | null;
  createIdentity: boolean;
  /** The schemas and the signing keys: null if the role cannot open them, else the permitted changes. */
  keys: { createSchema: boolean; rotateKeys: boolean } | null;
  /** The list of the API keys: the owner only. */
  apiKeys: boolean;
  /** Themes, risk policy, flow definitions and webhooks: null if the role cannot open them, else if it can change them. */
  config: { change: boolean } | null;
  /** The pages that the role cannot open. */
  noAccess: string[];
}

const CONFIG = ['Themes', 'Risk policy', 'Flow definitions', 'Webhooks'];
// Connections and identity imports (oathid/sdk-node#15). The tests of admin.connections.spec.ts examine the actions of each role on these pages.
const UPSTREAM = ['Connections', 'Identity imports'];
// Module configuration and tenant secrets (oathid/sdk-node#79). The tests of admin.modules.spec.ts examine the actions of each role on these pages.
const MODULES = ['Modules', 'Secrets'];
// The hook migrate_credential (oathid/sdk-node#107). The tests of admin.directory.spec.ts examine the actions of each role on this page.
const HOOKS = ['Password migration'];
const TENANT_NAV = ['Overview', 'Clients', 'Identities', 'Audit events', 'Schemas', 'Signing keys', ...CONFIG, ...UPSTREAM, ...MODULES, ...HOOKS];
const MANAGE = ['Clients', 'Identities', 'Audit events', 'Schemas', 'Signing keys', ...CONFIG, ...UPSTREAM, ...MODULES, ...HOOKS];
const NO_API_KEYS = ['#/api-keys', '#/api-keys/new'];
const COLUMNS = ['Name', 'Slug', 'Issuer', 'ID', 'Created'];
const PROPERTIES = ['ID', 'Name', 'Slug', 'Domain', 'Issuer', 'UI URL', 'Created', 'Updated'];

const EXPECTED: Record<Role, Expected> = {
  owner: {
    createTenant: true,
    columns: COLUMNS,
    properties: PROPERTIES,
    startNav: ['Tenants', 'API keys'],
    nav: ['Tenants', 'API keys', ...TENANT_NAV],
    manage: MANAGE,
    createClient: true,
    createIdentity: true,
    keys: { createSchema: true, rotateKeys: true },
    apiKeys: true,
    config: { change: true },
    noAccess: [],
  },
  tenant_admin: {
    createTenant: false,
    columns: COLUMNS,
    properties: PROPERTIES,
    startNav: ['Tenants'],
    nav: ['Tenants', ...TENANT_NAV],
    manage: MANAGE,
    createClient: true,
    createIdentity: true,
    keys: { createSchema: true, rotateKeys: true },
    apiKeys: false,
    config: { change: true },
    noAccess: ['#/tenants/new', ...NO_API_KEYS],
  },
  // The role reads a TenantSummary of each tenant of its key (oathid/sdk-node#114). It does not open
  // the pages that use the full tenant: the modules and the hook page.
  support_agent: {
    createTenant: false,
    columns: ['Name', 'Slug', 'Issuer', 'ID'],
    properties: ['ID', 'Name', 'Slug', 'Issuer', 'UI URL'],
    startNav: ['Tenants'],
    nav: ['Tenants', 'Overview', 'Identities', 'Audit events'],
    manage: ['Identities', 'Audit events'],
    createClient: null,
    createIdentity: false,
    keys: null,
    apiKeys: false,
    config: null,
    noAccess: [
      '#/tenants/new',
      `${T}/clients`,
      `${T}/clients/new`,
      `${T}/clients/cli_web01`,
      `${T}/identities/new`,
      `${T}/schemas`,
      `${T}/schemas/new`,
      `${T}/schemas/sch_default`,
      `${T}/keys`,
      `${T}/themes`,
      `${T}/themes/new`,
      `${T}/themes/thm_01JDEFAULT`,
      `${T}/risk-policy`,
      `${T}/flow-definitions`,
      `${T}/flow-definitions/sign_in`,
      `${T}/webhooks`,
      `${T}/webhooks/new`,
      `${T}/webhooks/whk_01JCRM`,
      `${T}/connections`,
      `${T}/connections/new`,
      `${T}/connections/con_01JGOOGLE`,
      `${T}/identity-imports`,
      `${T}/identity-imports/new`,
      `${T}/identity-imports/imp_01JDONE`,
      `${T}/modules`,
      `${T}/secrets`,
      `${T}/hooks/migrate-credential`,
      ...NO_API_KEYS,
    ],
  },
  auditor: {
    createTenant: false,
    columns: COLUMNS,
    properties: PROPERTIES,
    startNav: ['Tenants'],
    nav: ['Tenants', ...TENANT_NAV],
    manage: MANAGE,
    createClient: false,
    createIdentity: false,
    keys: { createSchema: false, rotateKeys: false },
    apiKeys: false,
    config: { change: false },
    noAccess: [
      '#/tenants/new',
      `${T}/clients/new`,
      `${T}/identities/new`,
      `${T}/schemas/new`,
      `${T}/themes/new`,
      `${T}/webhooks/new`,
      `${T}/connections/new`,
      `${T}/identity-imports/new`,
      ...NO_API_KEYS,
    ],
  },
};

/** Open a page of the app (a change of the hash) and wait until it has its contents. */
async function go(page: Page, hash: string): Promise<void> {
  await page.goto(`/${hash}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
}

async function expectHeader(page: Page, name: string, role: string): Promise<void> {
  const header = page.getByRole('banner');
  await expect(header.locator('.principal dt')).toHaveText(['API key', 'Role']);
  await expect(header.locator('.principal dd')).toHaveText([name, role]);
}

/** An item page shows its edit form if the role can change the item, else its values without a form. */
async function expectEditable(page: Page, heading: string, change: boolean): Promise<void> {
  const main = page.locator('main');
  await expect(main.getByRole('heading', { name: heading })).toHaveCount(change ? 1 : 0);
  await expect(main.getByRole('button', { name: 'Save changes' })).toHaveCount(change ? 1 : 0);
  await expect(main.getByRole('heading', { name: 'Current values' })).toHaveCount(change ? 0 : 1);
}

/** Push the Tab key until the element has the focus. */
async function tabTo(page: Page, target: Locator, max = 40): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

test.describe('the actions of each role', () => {
  for (const role of ROLES) {
    const expected = EXPECTED[role];

    test(`${role}: the app shows only the permitted actions, and sends no refused request`, async ({ page }) => {
      await signIn(page);
      const requests = await mockRolesApi(page, principal(role));
      const main = page.locator('main');
      const nav = page.getByRole('navigation', { name: 'Main' });

      // The start page.
      await go(page, '#/tenants');
      await expect(h1(page, 'Tenants')).toBeVisible();
      await expectHeader(page, principal(role).name, ROLE_LABELS[role]);
      await expect(nav.getByRole('link')).toHaveText(expected.startNav);
      // Each role lists the tenants (oathid/sdk-node#114).
      const tenants = main.getByRole('table', { name: 'Tenants' });
      await expect(tenants.getByRole('columnheader')).toHaveText(expected.columns);
      await expect(tenants.getByRole('link')).toHaveText(['Acme Corp', 'Globex']);
      await expect(tenants.getByRole('link', { name: 'Acme Corp' })).toHaveAttribute('href', T);
      await expect(main.getByRole('link', { name: 'Create tenant' })).toHaveCount(expected.createTenant ? 1 : 0);
      await expectNoAxeViolations(page);

      // The identities of the tenant: each role can open this page.
      await go(page, `${T}/identities`);
      await expect(h1(page, 'Identities')).toBeVisible();
      await expect(nav.getByRole('link')).toHaveText(expected.nav);
      await expect(main.getByRole('link', { name: 'Create identity' })).toHaveCount(expected.createIdentity ? 1 : 0);
      await expect(main.getByRole('link', { name: 'ada@example.com' })).toBeVisible();

      // The identity: each role can read the credentials and the sessions.
      await go(page, `${T}/identities/idn_01JADA`);
      await expect(page.getByRole('table', { name: 'Credentials' })).toBeVisible();
      await expect(page.getByRole('table', { name: 'Sessions' })).toBeVisible();
      await expect(main.getByRole('button')).toHaveCount(0);

      // The audit events: each role can read them.
      await go(page, `${T}/audit-events`);
      await expect(page.getByRole('table', { name: 'Audit events' })).toBeVisible();

      // The tenant page: each role can open it. It has no action to change or delete the tenant.
      await go(page, T);
      await expect(h1(page, 'Acme Corp')).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
      await expect(main.locator('.properties dt')).toHaveText(expected.properties);
      await expect(main.getByRole('heading', { name: 'Settings' })).toHaveCount(expected.properties === PROPERTIES ? 1 : 0);
      await expect(page.getByRole('region', { name: 'Manage this tenant' }).getByRole('link')).toHaveText(expected.manage);
      await expect(main.getByRole('button')).toHaveCount(0);
      await expect(main.locator('form')).toHaveCount(0);

      // The clients, if the role can open them.
      if (expected.createClient !== null) {
        await go(page, `${T}/clients`);
        await expect(main.getByRole('link', { name: 'Acme web shop' })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Create client' })).toHaveCount(expected.createClient ? 1 : 0);
      }

      // The schemas and the signing keys, if the role can open them.
      if (expected.keys) {
        await go(page, `${T}/schemas`);
        await expect(main.getByRole('link', { name: 'Default' })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Create schema' })).toHaveCount(expected.keys.createSchema ? 1 : 0);
        await go(page, `${T}/schemas/sch_default`);
        await expect(main.getByRole('link', { name: 'Create a new schema' })).toHaveCount(expected.keys.createSchema ? 1 : 0);
        await go(page, `${T}/keys`);
        await expect(page.getByRole('table', { name: 'Signing keys' })).toBeVisible();
        await expect(main.getByRole('button', { name: 'Rotate keys' })).toHaveCount(expected.keys.rotateKeys ? 1 : 0);
        await expect(main.getByRole('heading', { name: 'Key rotation' })).toHaveCount(expected.keys.rotateKeys ? 1 : 0);
      }

      // Themes, risk policy, flow definitions and webhooks, if the role can open them.
      if (expected.config) {
        const change = expected.config.change;
        await go(page, `${T}/themes`);
        await expect(main.getByRole('link', { name: 'Acme default' })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Create theme' })).toHaveCount(change ? 1 : 0);
        await go(page, `${T}/themes/thm_01JDEFAULT`);
        await expectEditable(page, 'Edit the theme', change);
        await expect(main.getByRole('button', { name: 'Delete theme' })).toHaveCount(change ? 1 : 0);
        await go(page, `${T}/risk-policy`);
        await expectEditable(page, 'Edit the risk policy', change);
        await go(page, `${T}/flow-definitions`);
        await expect(main.getByRole('link', { name: 'Sign-in' })).toBeVisible();
        await go(page, `${T}/flow-definitions/sign_in`);
        await expectEditable(page, 'Edit the flow definition', change);
        await go(page, `${T}/webhooks`);
        await expect(main.getByRole('link', { name: 'https://crm.example.com/hooks/oathid' })).toBeVisible();
        await expect(main.getByRole('link', { name: 'Create webhook' })).toHaveCount(change ? 1 : 0);
        await go(page, `${T}/webhooks/whk_01JCRM`);
        await expectEditable(page, 'Edit the webhook', change);
        await expect(main.getByRole('button', { name: 'Send a test event' })).toHaveCount(change ? 1 : 0);
        await expect(main.getByRole('button', { name: 'Delete webhook' })).toHaveCount(change ? 1 : 0);
      }

      // The API keys: the owner only.
      if (expected.apiKeys) {
        await go(page, '#/api-keys');
        await expect(main.getByRole('link', { name: 'Create API key' })).toBeVisible();
        await expect(main.getByRole('button', { name: /^Revoke/ })).toHaveCount(1);
      }

      expect(refused(requests), 'requests that the role cannot do').toEqual([]);
    });

    test(`${role}: each page that the role cannot open shows a page without access, with a link to the start page`, async ({ page }) => {
      test.skip(expected.noAccess.length === 0, 'The owner can open each page.');
      await signIn(page);
      const requests = await mockRolesApi(page, principal(role));
      for (const hash of expected.noAccess) {
        await go(page, hash);
        await expect(h1(page, 'No access to this page'), hash).toBeVisible();
        await expect(page.getByRole('main').getByRole('link', { name: 'Go to the start page' })).toHaveAttribute('href', '#/tenants');
      }
      await expect(page).toHaveTitle('No access to this page - OathID Admin');
      await expectNoAxeViolations(page);
      await expectKeyboardFocusVisible(page);
      expect(refused(requests), 'requests that the role cannot do').toEqual([]);
    });
  }

  test('the mock refuses a request that the role cannot do: the guard of the tests above can fail', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('support_agent'));
    await go(page, '#/tenants');
    const status = await page.evaluate(async ([key, tenantId]) => {
      const res = await fetch(`/admin/v1/tenants/${tenantId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${key}` } });
      return res.status;
    }, [API_KEY, TENANT_ID]);
    expect(status).toBe(403);
    expect(refused(requests)).toEqual([`DELETE /tenants/${TENANT_ID} (deleteTenant)`]);
  });
});

test.describe('a key with assigned tenants', () => {
  test('a support agent lists only the tenants of the key, and the overview shows only the summary, with no action', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('support_agent', [TENANT_ID]));
    const main = page.getByRole('main');
    await go(page, '#/tenants');
    const tenants = main.getByRole('table', { name: 'Tenants' });
    await expect(tenants.getByRole('link')).toHaveText(['Acme Corp']);
    await expect(tenants.getByRole('cell')).toHaveText(['Acme Corp', 'acme', 'https://id.acme.example.com', TENANT_ID]);
    await expect(main.getByText('Globex')).toHaveCount(0);
    await expect(main.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
    await expect(main.getByRole('button')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    // The overview of a TenantSummary: only its five fields. No warnings, no `settings`, no other fields and no action.
    await go(page, T);
    await expect(h1(page, 'Acme Corp')).toBeVisible();
    await expect(main.locator('.properties dd')).toHaveText([TENANT_ID, 'Acme Corp', 'acme', 'https://id.acme.example.com', 'https://id.acme.example.com']);
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Manage this tenant']);
    await expect(main.locator('pre')).toHaveCount(0);
    await expect(main.getByRole('button')).toHaveCount(0);
    await expect(main.locator('form')).toHaveCount(0);
    await expect(main.getByRole('link', { name: /create|edit|change|delete/i })).toHaveCount(0);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    expect(requests.filter((r) => r.path === `/tenants/${TENANT_ID}`)).toHaveLength(1);
    expect(refused(requests)).toEqual([]);
  });

  test('a tenant that the key does not have shows the page "not found", with no actions and no request', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('tenant_admin', [TENANT_ID]));
    const nav = page.getByRole('navigation', { name: 'Main' });
    for (const path of ['', '/clients']) {
      await go(page, `#/tenants/${OTHER_TENANT_ID}${path}`);
      await expect(h1(page, 'Page not found')).toBeVisible();
      await expect(page.getByRole('main').getByRole('link', { name: 'Go to the list of tenants' })).toHaveAttribute('href', '#/tenants');
      await expect(nav.getByRole('link')).toHaveText(['Tenants']);
      await expect(page.locator('.nav-tenant')).toHaveCount(0);
      await expect(nav.getByRole('list')).toHaveCount(1);
    }
    expect(requests.filter((r) => r.path.startsWith(`/tenants/${OTHER_TENANT_ID}`))).toEqual([]);
    await go(page, `${T}/clients`);
    await expect(page.getByRole('link', { name: 'Create client' })).toBeVisible();
    expect(refused(requests)).toEqual([]);
  });
});

test.describe('the access to all tenants (oathid/sdk-node#120)', () => {
  test('a key with ["*"] lists all tenants, and opens each tenant', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('tenant_admin', ['*']));
    const main = page.getByRole('main');
    await go(page, '#/tenants');
    const tenants = main.getByRole('table', { name: 'Tenants' });
    await expect(tenants.getByRole('link')).toHaveText(['Acme Corp', 'Globex']);
    await expect(tenants.getByRole('link', { name: 'Globex' })).toHaveAttribute('href', `#/tenants/${OTHER_TENANT_ID}`);
    await go(page, `#/tenants/${OTHER_TENANT_ID}/clients`);
    await expect(h1(page, 'Clients')).toBeVisible();
    await expect(main.getByRole('link', { name: 'Create client' })).toBeVisible();
    expect(refused(requests)).toEqual([]);
  });

  test('a key that is not an owner key, with an empty list, has no tenant: the list is empty, and a tenant is not found', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('tenant_admin', []));
    const main = page.getByRole('main');
    await go(page, '#/tenants');
    await expect(main.getByText('No tenants found.')).toBeVisible();
    await expect(main.getByRole('table', { name: 'Tenants' })).toHaveCount(0);
    for (const path of ['', '/clients']) {
      await go(page, `${T}${path}`);
      await expect(h1(page, 'Page not found')).toBeVisible();
    }
    expect(requests.filter((r) => r.path.startsWith(`/tenants/${TENANT_ID}`))).toEqual([]);
    await expectNoAxeViolations(page);
    expect(refused(requests)).toEqual([]);
  });
});

test.describe('keyboard only', () => {
  test('a support agent signs in, opens the overview of a tenant, and then its identities', async ({ page }) => {
    const requests = await mockRolesApi(page, principal('support_agent', [TENANT_ID]));
    await page.goto('/#/sign-in');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await tabTo(page, page.getByLabel('API key'));
    await page.keyboard.type(API_KEY);
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Tenants')).toBeFocused();
    await expectHeader(page, 'support agent desk', 'Support agent');

    await tabTo(page, page.getByRole('main').getByRole('link', { name: 'Acme Corp' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Acme Corp')).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${T}$`));

    await tabTo(page, page.getByRole('region', { name: 'Manage this tenant' }).getByRole('link', { name: 'Identities' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Identities')).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`${T}/identities$`));
    await expect(page.getByRole('link', { name: 'Create identity' })).toHaveCount(0);
    expect(refused(requests)).toEqual([]);
  });
});

test.describe('the credential of the session', () => {
  test('the app keeps the credential in memory only, and reads it again after a reload', async ({ page }) => {
    const requests = await mockRolesApi(page, principal('auditor'));
    await page.goto('/#/sign-in');
    await page.getByLabel('API key').fill(API_KEY);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expectHeader(page, 'auditor desk', 'Auditor');
    const storage = await page.evaluate(() => ({
      session: Object.keys(sessionStorage),
      local: localStorage.length,
      text: JSON.stringify({ ...sessionStorage }),
    }));
    expect(storage.session).toEqual([STORAGE_KEY]);
    expect(storage.local).toBe(0);
    expect(storage.text).not.toContain('auditor');
    expect(requests.filter((r) => r.path === '/me')).toHaveLength(1);

    await page.reload();
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expectHeader(page, 'auditor desk', 'Auditor');
    expect(requests.filter((r) => r.path === '/me')).toHaveLength(2);
    await expect(page.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
  });

  test('if the app cannot read the credential, it shows no action, and the person can try again', async ({ page }) => {
    await signIn(page);
    const error = { status: 503, body: problem(503, 'The server is not available.', 'unavailable') };
    const requests = await mockRolesApi(page, [error, principal('tenant_admin')]);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Signing in')).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the role of the API key.');
    await expect(alert).toContainText('unavailable');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
    expect(requests.filter((r) => r.path === '/tenants')).toHaveLength(0);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await tabTo(page, page.getByRole('button', { name: 'Try again' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Tenants')).toBeFocused();
    await expectHeader(page, 'tenant admin desk', 'Tenant admin');
  });

  test('when the credential loads, the focus stays on its control, and the title becomes the title of the page', async ({ page }) => {
    await signIn(page);
    await mockRolesApi(page, principal('owner'));
    // Hold GET /me until the skip link has the focus. Then the mock above answers.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/admin/v1/me', async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/#/tenants');
    await expect(h1(page, 'Signing in')).toBeVisible();
    await expect(page).toHaveTitle('Signing in - OathID Admin');
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await tabTo(page, skip);
    release();
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expect(page).toHaveTitle('Tenants - OathID Admin');
    await expect(skip).toBeFocused();
  });

  test('the person can sign out while the app reads the credential', async ({ page }) => {
    await signIn(page);
    await mockRolesApi(page, principal('owner'));
    // GET /me gets no response: the app stays on the status page.
    await page.route('**/admin/v1/me', () => undefined);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Signing in')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Loading the role of the API key.');
    await expect(page.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
    await tabTo(page, page.getByRole('main').getByRole('button', { name: 'Sign out' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Sign in')).toBeFocused();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
  });

  test('the person can sign out when the app cannot read the credential', async ({ page }) => {
    await signIn(page);
    await mockRolesApi(page, { status: 500, body: problem(500, 'The server has a problem.', 'internal') });
    await page.goto('/#/tenants');
    await expect(page.getByRole('alert')).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Sign in')).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
  });

  test('a key that is not valid now goes back to the sign-in page', async ({ page }) => {
    await signIn(page);
    await mockRolesApi(page, { status: 401, body: problem(401, 'The API key is revoked.', 'unauthenticated') });
    await page.goto('/#/tenants');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Sign in again.');
  });

  test('a 404 of GET /me stops the sign-in with an error, and the app sends no other request', async ({ page }) => {
    const requests = await mockRolesApi(page, { status: 404, body: problem(404, 'Not found.', 'not_found') });
    await page.goto('/#/sign-in');
    await page.getByLabel('API key').fill(API_KEY);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The sign-in failed.');
    await expect(alert).toContainText('not_found');
    await expect(h1(page, 'Sign in')).toBeVisible();
    expect(requests.map((r) => r.path)).toEqual(['/me']);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
  });

  test('after a reload, a 404 of GET /me shows the error, and no action', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, { status: 404, body: problem(404, 'Not found.', 'not_found') });
    await page.goto('/#/tenants');
    await expect(h1(page, 'Signing in')).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the role of the API key.');
    await expect(alert).toContainText('not_found');
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Create tenant' })).toHaveCount(0);
    expect(requests.map((r) => r.path)).toEqual(['/me']);
  });

  test('a hovered button keeps its contrast in the forced-colors mode', async ({ page }) => {
    await emulateForcedColors(page);
    await signIn(page);
    await mockRolesApi(page, principal('owner'));
    await go(page, '#/tenants');
    await page.getByRole('link', { name: 'Create tenant' }).hover();
    await expectNoAxeViolations(page);
    await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).hover();
    await expectNoAxeViolations(page);
  });

  test('a response of GET /me without a role stops the sign-in with an error', async ({ page }) => {
    await mockRolesApi(page, { status: 200, body: undefined });
    await page.goto('/#/sign-in');
    await page.getByLabel('API key').fill(API_KEY);
    await page.getByRole('button', { name: 'Sign in' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The sign-in failed.');
    await expect(alert).toContainText('The response of the server does not give the role of the API key.');
    await expect(h1(page, 'Sign in')).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
  });

  test('an unknown role shows its value, gets no action, and can sign out', async ({ page }) => {
    await signIn(page);
    const requests = await mockRolesApi(page, principal('staff'));
    await go(page, '#/tenants');
    await expectHeader(page, 'staff desk', 'staff');
    // The role cannot list the tenants: the start page is the page without access, with no link to itself.
    await expect(h1(page, 'No access to this page')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(0);
    expect(requests.filter((r) => r.path !== '/me')).toEqual([]);
    await page.getByRole('banner').getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Sign in')).toBeVisible();
  });

  test('an unknown role gets the page "not found" for a tenant outside the key, with no link to a page without access', async ({ page }) => {
    await signIn(page);
    await mockRolesApi(page, principal('staff', [TENANT_ID]));
    await go(page, `#/tenants/${OTHER_TENANT_ID}`);
    await expect(h1(page, 'Page not found')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  });
});

describeScreenGates('admin roles', [
  // The tenants of the key and the summary of a tenant for a support agent, and a tenant outside the key (oathid/sdk-node#114).
  roleScreen('tenant list of a support agent', '#/tenants', principal('support_agent', [TENANT_ID]), async (page) => {
    await expect(page.locator('main table a')).toHaveCount(1);
  }),
  roleScreen('tenant summary of a support agent', T, principal('support_agent', [TENANT_ID]), async (page) => {
    await expect(page.locator('main .properties dt')).toHaveCount(5);
    await expect(page.locator('main .link-list a').first()).toBeVisible();
  }),
  roleScreen('tenant outside the key of a support agent', `#/tenants/${OTHER_TENANT_ID}`, principal('support_agent', [TENANT_ID]), async (page) => {
    await expect(page.locator('main p a')).toBeVisible();
  }),
  // The header with the role, the navigation without the hidden pages, and the page without access.
  roleScreen('page without access of a support agent', `${T}/clients`, principal('support_agent'), async (page) => {
    await expect(page.locator('main p a')).toBeVisible();
    await expect(page.locator('header .principal')).toBeVisible();
    await expect(page.locator('nav a')).toHaveCount(4);
  }),
  // The problem has no title: the server text is not a text of the app, thus en-XA cannot transform it.
  // The values of an item without the edit form, for a role that cannot change the item.
  roleScreen('read-only values of an auditor', `${T}/risk-policy`, principal('auditor'), async (page) => {
    await expect(page.locator('main pre.json')).toBeVisible();
  }),
  roleScreen('error of the role check', '#/tenants', { status: 503, body: { status: 503, code: 'unavailable' } }, async (page) => {
    await expect(page.locator('main [role="alert"]')).toBeVisible();
  }),
]);
