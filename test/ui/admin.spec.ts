import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { emulateForcedColors, pressTab } from './browsers';
import { expectAllTextTransformed, expectNoHorizontalOverflow } from './i18n';
import { describeScreenGates, type GateScreen } from './screen-gates';

// The accessibility and behaviour tests of the admin app.
// The tests mock the Admin API with page.route. No server is necessary.

const API_KEY = 'oak_test_4f8a2c1e9b7d6a5f';
const STORAGE_KEY = 'oathid.admin.apiKey';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// The ICU data of each engine gives the English date and time in one of two forms:
// "Dec 13, 2026, 12:00:00 UTC" (Chromium) or "Dec 13, 2026 at 12:00:00 UTC" (WebKit).
const lockedUntil = /^Locked until Dec 13, 2026(,| at) 12:00:00 UTC$/;

// The fixtures follow the schemas of api/openapi/admin.yaml (draft 0.1.0).
// Some fixtures have one field that is not in the schema, to test the "Other fields" view.

const settings = {
  access_token_ttl_seconds: 900,
  refresh_token_ttl_seconds: 2592000,
  session_ttl_seconds: 2592000,
  flow_ttl_seconds: 900,
  code_ttl_seconds: 600,
  email_from: 'Acme <no-reply@acme.example.com>',
  webauthn: { rp_id: 'id.acme.example.com', rp_name: 'Acme', origins: ['https://id.acme.example.com'] },
  hooks: { before_registration: null, after_registration: null, before_token: null },
};

const tenants = [
  {
    id: 'ten_01JACME',
    slug: 'acme',
    name: 'Acme Corp',
    domain: 'id.acme.example.com',
    issuer: 'https://id.acme.example.com',
    ui_url: 'https://login.acme.example.com',
    settings,
    created_at: '2026-11-01T09:00:00Z',
    updated_at: '2026-11-20T09:00:00Z',
    region: 'eu-west-1',
  },
  {
    id: 'ten_01JGLOBEX',
    slug: 'globex',
    name: 'Globex',
    domain: null,
    issuer: 'https://id.example.com/t/globex',
    ui_url: 'https://id.example.com/t/globex',
    settings,
    created_at: '2026-11-15T14:30:00Z',
    updated_at: '2026-11-15T14:30:00Z',
  },
];

const clientDefaults = {
  post_logout_redirect_uris: [] as string[],
  allowed_origins: [] as string[],
  grant_types: ['authorization_code', 'refresh_token'],
  scopes: ['openid', 'profile', 'email', 'offline_access'],
  jwks: null,
  id_token_signed_response_alg: 'RS256',
  theme_id: null,
};

const clients = [
  {
    ...clientDefaults,
    id: 'cli_web01',
    name: 'Acme web shop',
    type: 'confidential',
    token_endpoint_auth_method: 'client_secret_basic',
    first_party: true,
    redirect_uris: ['https://shop.example.com/callback', 'https://shop.example.com/silent'],
    post_logout_redirect_uris: ['https://shop.example.com/signed-out'],
    allowed_origins: ['https://shop.example.com'],
    created_at: '2026-11-02T10:00:00Z',
    updated_at: '2026-11-02T10:00:00Z',
    software_statement: 'future-field',
  },
  {
    ...clientDefaults,
    id: 'cli_spa02',
    name: 'Acme mobile app',
    type: 'public',
    token_endpoint_auth_method: 'none',
    first_party: true,
    redirect_uris: ['com.example.app:/callback'],
    created_at: '2026-11-03T11:00:00Z',
    updated_at: '2026-11-03T11:00:00Z',
  },
  {
    ...clientDefaults,
    id: 'cli_partner03',
    name: 'Partner portal',
    type: 'confidential',
    token_endpoint_auth_method: 'client_secret_basic',
    first_party: false,
    redirect_uris: ['https://partner.example.org/cb'],
    grant_types: ['authorization_code'],
    created_at: '2026-11-04T12:00:00Z',
    updated_at: '2026-11-04T12:00:00Z',
  },
];

// A client of each other method (oathid/sdk-node#119). The list and the read of these
// clients use overrides (clientOverrides), thus the paged list of the other tests stays.
const postClient = {
  ...clientDefaults,
  id: 'cli_post04',
  name: 'Billing service',
  type: 'confidential',
  token_endpoint_auth_method: 'client_secret_post',
  first_party: false,
  redirect_uris: ['https://billing.example.com/cb'],
  created_at: '2026-11-05T12:00:00Z',
  updated_at: '2026-11-05T12:00:00Z',
};

const jwtClient = {
  ...clientDefaults,
  id: 'cli_jwt05',
  name: 'Payroll batch',
  type: 'confidential',
  token_endpoint_auth_method: 'private_key_jwt',
  first_party: false,
  redirect_uris: ['https://payroll.example.com/cb'],
  jwks: {
    keys: [
      {
        kty: 'EC',
        crv: 'P-256',
        kid: 'payroll-1',
        x: 'f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU',
        y: 'x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0',
      },
    ],
  },
  created_at: '2026-11-06T12:00:00Z',
  updated_at: '2026-11-06T12:00:00Z',
};

/* The label of each method in the client list and on the client page. */
const METHOD_LABELS: Record<string, string> = {
  none: 'None (public client with PKCE)',
  client_secret_basic: 'Client secret (HTTP Basic)',
  client_secret_post: 'Client secret (form body)',
  private_key_jwt: 'Private key JWT',
};

const identities = [
  {
    id: 'idn_01JADA',
    schema_id: 'sch_default',
    state: 'active',
    traits: { email: 'ada@example.com', name: 'Ada Lovelace' },
    identifiers: [{ type: 'email', value: 'ada@example.com', verified: true, verified_at: '2026-11-05T08:10:00Z' }],
    lock: null,
    created_at: '2026-11-05T08:00:00Z',
    updated_at: '2026-12-01T08:00:00Z',
    metadata_public: { plan: 'pro' },
  },
  {
    id: 'idn_01JALAN',
    schema_id: 'sch_default',
    state: 'active',
    traits: { email: 'alan@example.com' },
    identifiers: [{ type: 'email', value: 'alan@example.com', verified: false, verified_at: null }],
    lock: { cause: 'code_guessing', until: '2026-12-13T12:00:00Z' },
    created_at: '2026-11-06T08:00:00Z',
    updated_at: '2026-12-13T11:00:00Z',
  },
];

const credentials = [
  {
    id: 'crd_01JPK1',
    type: 'passkey',
    name: 'MacBook Touch ID',
    aaguid: 'adce0002-35bc-c60a-648b-0b25f1f05503',
    transports: ['internal', 'hybrid'],
    backed_up: true,
    created_at: '2026-11-05T08:00:00Z',
    last_used_at: '2026-12-01T08:00:00Z',
  },
  {
    id: 'crd_01JPK2',
    type: 'passkey',
    name: null,
    aaguid: null,
    transports: ['usb'],
    backed_up: false,
    created_at: '2026-11-20T08:00:00Z',
    last_used_at: null,
  },
];

const sessions = [
  {
    id: 'ses_01JS1',
    identity_id: 'idn_01JADA',
    amr: ['webauthn'],
    acr: 'aal2',
    authenticated_at: '2026-12-01T08:00:00Z',
    expires_at: '2099-12-31T08:00:00Z',
    revoked_at: null,
    revoke_cause: null,
    ip_address: '203.0.113.7',
    user_agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Safari/605.1.15',
    created_at: '2026-12-01T08:00:00Z',
  },
  {
    id: 'ses_01JS2',
    identity_id: 'idn_01JADA',
    amr: ['otp'],
    acr: 'aal1',
    authenticated_at: '2026-11-20T08:00:00Z',
    expires_at: '2099-12-20T08:00:00Z',
    revoked_at: '2026-11-21T08:00:00Z',
    revoke_cause: 'refresh_token_reuse',
    ip_address: null,
    user_agent: null,
    created_at: '2026-11-20T08:00:00Z',
  },
];

const auditEvents = [
  {
    id: 'aud_01JE1',
    time: '2026-12-01T09:00:00Z',
    action: 'client.created',
    actor: { type: 'api_key', id: 'key_01JF6Y' },
    target: { type: 'client', id: 'cli_web01' },
    cause_codes: [],
    details: { name: 'Acme web shop' },
    ip_address: '198.51.100.4',
    trace_id: 'trc_01JE1',
  },
  {
    id: 'aud_01JE2',
    time: '2026-12-01T09:05:00Z',
    action: 'identity.created',
    actor: { type: 'system', id: null },
    target: { type: 'identity', id: 'idn_01JADA' },
    cause_codes: [],
    details: {},
    ip_address: null,
    trace_id: null,
  },
  {
    id: 'aud_01JE3',
    time: '2026-12-01T09:06:00Z',
    action: 'risk.decision',
    actor: { type: 'anonymous', id: null },
    target: { type: 'identity', id: 'idn_01JALAN' },
    cause_codes: ['code_guessing', 'velocity_ip'],
    details: { decision: 'lock' },
    ip_address: '203.0.113.99',
    trace_id: 'trc_01JE3',
  },
];

function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_7f3a`, ...extra };
}

interface Recorded {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  body: unknown;
}

interface Override {
  method?: string;
  path: RegExp;
  status: number;
  body: unknown;
}

async function fulfill(route: Route, status: number, body: unknown): Promise<void> {
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    body: JSON.stringify(body),
  });
}

function page2<T extends { id: string }>(items: T[], query: URLSearchParams, size: number) {
  const start = query.get('cursor') ? Number(query.get('cursor')) : 0;
  const slice = items.slice(start, start + size);
  const next = start + size < items.length ? String(start + size) : null;
  return { data: slice, next_cursor: next };
}

/** Mock the Admin API. Return the list of requests that the app sent. */
async function mockApi(page: Page, overrides: Override[] = []): Promise<Recorded[]> {
  const requests: Recorded[] = [];
  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const raw = request.postData();
    requests.push({
      method,
      path,
      query: url.searchParams,
      headers: request.headers(),
      body: raw ? (JSON.parse(raw) as unknown) : undefined,
    });

    const override = overrides.find((o) => (o.method ?? 'GET') === method && o.path.test(path));
    if (override) return fulfill(route, override.status, override.body);

    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return fulfill(route, 401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }

    const parts = path.split('/').filter(Boolean);
    const [, tenantId, collection, itemId, sub] = parts;
    const tenant = tenants.find((t) => t.id === tenantId);

    if (method === 'POST') {
      const body = (raw ? JSON.parse(raw) : {}) as Record<string, unknown>;
      const now = '2026-12-13T10:00:00Z';
      if (parts.length === 1) {
        const domain = typeof body.domain === 'string' ? body.domain : null;
        const issuer = typeof body.issuer === 'string' ? body.issuer : `https://${domain}`;
        return fulfill(route, 201, {
          id: 'ten_01JNEW',
          domain,
          issuer,
          ui_url: typeof body.ui_url === 'string' ? body.ui_url : issuer,
          settings,
          created_at: now,
          updated_at: now,
          ...body,
        });
      }
      if (collection === 'clients') {
        const secret = body.token_endpoint_auth_method === 'client_secret_basic' || body.token_endpoint_auth_method === 'client_secret_post';
        return fulfill(route, 201, {
          ...clientDefaults,
          id: 'cli_new04',
          type: secret ? 'confidential' : 'public',
          first_party: false,
          redirect_uris: [],
          created_at: now,
          updated_at: now,
          ...body,
          ...(secret ? { client_secret: 'ocs_s3cr3t_9d8c7b6a5f4e3d2c' } : {}),
        });
      }
      if (collection === 'identities') {
        const traits = (body.traits ?? {}) as Record<string, unknown>;
        return fulfill(route, 201, {
          id: 'idn_01JNEW',
          schema_id: 'sch_default',
          state: 'active',
          traits,
          identifiers: [{ type: 'email', value: String(traits.email), verified: false, verified_at: null }],
          lock: null,
          created_at: now,
          updated_at: now,
        });
      }
    }

    if (method === 'GET') {
      // GET /me (oathid/sdk-node#16): an owner key. The tests of the other roles are in test/ui/admin.roles.spec.ts.
      if (path === '/me') return fulfill(route, 200, { type: 'api_key', id: 'key_01JF6Y', name: 'Test owner', role: 'owner', tenant_ids: [] });
      if (parts.length === 1) return fulfill(route, 200, page2(tenants, url.searchParams, Number(url.searchParams.get('limit') ?? 50)));
      if (!tenant) return fulfill(route, 404, problem(404, 'The tenant does not exist.', 'not_found'));
      if (parts.length === 2) return fulfill(route, 200, tenant);
      if (collection === 'clients' && !itemId) return fulfill(route, 200, page2(clients, url.searchParams, 2));
      if (collection === 'clients' && parts.length === 4) {
        const client = clients.find((c) => c.id === itemId);
        return client ? fulfill(route, 200, client) : fulfill(route, 404, problem(404, 'The client does not exist.', 'not_found'));
      }
      if (collection === 'identities' && !itemId) {
        const identifier = url.searchParams.get('identifier');
        const found = identifier ? identities.filter((i) => i.traits.email === identifier) : identities;
        return fulfill(route, 200, { data: found, next_cursor: null });
      }
      if (collection === 'identities' && parts.length === 4) {
        const identity = identities.find((i) => i.id === itemId);
        return identity ? fulfill(route, 200, identity) : fulfill(route, 404, problem(404, 'The identity does not exist.', 'not_found'));
      }
      if (collection === 'identities' && sub === 'credentials') return fulfill(route, 200, { data: credentials, next_cursor: null });
      if (collection === 'identities' && sub === 'sessions') return fulfill(route, 200, { data: sessions, next_cursor: null });
      if (collection === 'audit-events') {
        const action = url.searchParams.get('action');
        const found = action ? auditEvents.filter((e) => e.action === action) : auditEvents;
        return fulfill(route, 200, { data: found, next_cursor: null });
      }
    }
    return fulfill(route, 404, problem(404, 'Not found.', 'not_found'));
  });
  return requests;
}

async function signIn(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, API_KEY]);
}

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });

/** Push the Tab key until the element has the focus. */
async function tabTo(page: Page, target: Locator, max = 40): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/** Overrides that give all the clients on one page of the list, and the read of each client. */
function clientOverrides(items: Array<{ id: string }>): Override[] {
  return [
    { path: /^\/tenants\/ten_01JACME\/clients$/, status: 200, body: { data: items, next_cursor: null } },
    ...items.map((item) => ({ path: new RegExp(`^/tenants/ten_01JACME/clients/${item.id}$`), status: 200, body: item })),
  ];
}

test.describe('signed out', () => {
  test('sign-in page has no accessibility violations', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/sign-in');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expect(page).toHaveTitle('Sign in - OathID Admin');
    const input = page.getByLabel('API key');
    await expect(input).toHaveAttribute('type', 'password');
    await expect(input).toHaveAttribute('autocomplete', 'off');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a signed-out user goes to the sign-in page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expect(page).toHaveURL(/#\/sign-in$/);
  });

  test('sign-in keeps the key in sessionStorage and sends a bearer token', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/sign-in');
    await page.getByLabel('API key').fill(API_KEY);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expect(h1(page, 'Tenants')).toBeFocused();
    await expect(page).toHaveURL(/#\/tenants$/);

    const validate = requests.find((r) => r.path === '/me');
    expect(validate?.headers['authorization']).toBe(`Bearer ${API_KEY}`);
    const list = requests.filter((r) => r.path === '/tenants' && r.query.get('limit') === '50');
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((r) => r.headers['authorization'] === `Bearer ${API_KEY}`)).toBe(true);

    const storage = await page.evaluate((key) => ({ session: sessionStorage.getItem(key), local: localStorage.length }), STORAGE_KEY);
    expect(storage.session).toBe(API_KEY);
    expect(storage.local).toBe(0);
  });

  test('sign-in shows an error for a wrong key', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/sign-in');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Type the API key.')).toBeVisible();

    await page.getByLabel('API key').fill('oak_wrong_key');
    await page.getByRole('button', { name: 'Sign in' }).click();
    const input = page.getByLabel('API key');
    await expect(page.getByText('The key is not correct.')).toBeVisible();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', /api-key-error/);
    await expect(input).toBeFocused();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The API key is not valid.');
    await expect(alert).toContainText('unauthenticated');
    await expect(alert).toContainText('trc_unauthenticated_7f3a');
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
    await expectNoAxeViolations(page);
  });

  test('sign-in shows an error for a 403 key', async ({ page }) => {
    await mockApi(page, [{ path: /^\/me$/, status: 403, body: problem(403, 'The key has no admin scope.', 'forbidden') }]);
    await page.goto('/#/sign-in');
    await page.getByLabel('API key').fill(API_KEY);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('The key does not give access to the Admin API.')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('forbidden');
    await expectNoAxeViolations(page);
  });
});

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test('tenants list', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Acme Corp' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Globex' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Tenants' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Tenants', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle('Tenants - OathID Admin');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('route change moves the focus to the heading', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants');
    await page.getByRole('link', { name: 'Acme Corp' }).click();
    await expect(h1(page, 'Acme Corp')).toBeVisible();
    await expect(page.locator('main h1')).toBeFocused();
    await expect(page).toHaveTitle('Tenant Acme Corp - OathID Admin');
  });

  test('skip link moves the focus to main', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Tenants')).toBeVisible();
    await pressTab(page);
    const skip = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('main')).toBeFocused();
    await expect(page).toHaveURL(/#\/tenants$/);
  });

  test('tenant read page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME');
    await expect(h1(page, 'Acme Corp')).toBeVisible();
    await expect(page.getByText('https://id.acme.example.com', { exact: true })).toBeVisible();
    await expect(page.getByText('https://login.acme.example.com')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
    await expect(page.locator('pre.json').first()).toContainText('access_token_ttl_seconds');
    await expect(page.getByRole('heading', { name: 'Other fields' })).toBeVisible();
    await expect(page.locator('pre.json').last()).toContainText('eu-west-1');
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Clients' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('clients list with load more', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients');
    await expect(h1(page, 'Clients')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Acme web shop' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Partner portal' })).toHaveCount(0);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Clients' })).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Load more clients' }).click();
    await expect(page.getByRole('link', { name: 'Partner portal' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Load more clients' })).toHaveCount(0);
    expect(requests.some((r) => r.path === '/tenants/ten_01JACME/clients' && r.query.get('cursor') === '2')).toBe(true);
    await expectNoAxeViolations(page);
  });

  test('client read page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/cli_web01');
    await expect(h1(page, 'Acme web shop')).toBeVisible();
    await expect(page.getByText('https://shop.example.com/callback')).toBeVisible();
    await expect(page.getByText('Client secret (HTTP Basic)')).toBeVisible();
    await expect(page.getByText('https://shop.example.com/signed-out')).toBeVisible();
    await expect(page.getByText('https://shop.example.com', { exact: true })).toBeVisible();
    await expect(page.getByText('offline_access')).toBeVisible();
    await expect(page.getByText('refresh_token', { exact: true })).toBeVisible();
    await expect(page.locator('pre.json')).toContainText('software_statement');
    await expectNoAxeViolations(page);
  });

  test('the client list and the client page show the label of each authentication method', async ({ page }) => {
    const all = [...clients, postClient, jwtClient];
    await mockApi(page, clientOverrides(all));
    await page.goto('/#/tenants/ten_01JACME/clients');
    const table = page.getByRole('table', { name: 'Clients' });
    await expect(table.getByRole('columnheader')).toHaveText(['Name', 'Type', 'Authentication', 'First party', 'ID', 'Created']);
    for (const client of all) {
      const row = table.getByRole('row').filter({ has: page.getByRole('link', { name: client.name, exact: true }) });
      await expect(row.getByRole('cell').nth(2)).toHaveText(METHOD_LABELS[client.token_endpoint_auth_method]!);
    }
    await expectNoAxeViolations(page);

    // One client of each method.
    for (const client of [clients[1]!, clients[0]!, postClient, jwtClient]) {
      await page.goto(`/#/tenants/ten_01JACME/clients/${client.id}`);
      await expect(h1(page, client.name)).toBeVisible();
      const method = page.locator('.properties > div').filter({ has: page.locator('dt').getByText('Client authentication', { exact: true }) });
      await expect(method.locator('dd')).toHaveText(METHOD_LABELS[client.token_endpoint_auth_method]!);
    }
  });

  test('identities list with search', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/identities');
    await expect(h1(page, 'Identities')).toBeVisible();
    await expect(page.getByRole('link', { name: 'ada@example.com' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'alan@example.com' })).toBeVisible();
    await expect(page.getByRole('cell', { name: lockedUntil })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel('Identifier').fill('alan@example.com');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByRole('link', { name: 'ada@example.com' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'alan@example.com' })).toBeVisible();
    expect(requests.some((r) => r.query.get('identifier') === 'alan@example.com')).toBe(true);
    await expectNoAxeViolations(page);
  });

  test('identity read page', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/identities/idn_01JADA');
    await expect(h1(page, 'ada@example.com')).toBeVisible();
    await expect(page.getByText('Not locked')).toBeVisible();
    await expect(page.getByText('sch_default')).toBeVisible();
    const identifiersTable = page.getByRole('table', { name: 'Identifiers' });
    await expect(identifiersTable.getByRole('cell', { name: 'ada@example.com' })).toBeVisible();
    await expect(identifiersTable.getByRole('cell', { name: 'Yes' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Credentials' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'MacBook Touch ID' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'internal, hybrid' })).toBeVisible();
    const sessionsTable = page.getByRole('table', { name: 'Sessions' });
    await expect(sessionsTable.getByRole('cell', { name: 'Active' })).toBeVisible();
    await expect(sessionsTable.getByRole('cell', { name: 'Revoked (refresh_token_reuse)' })).toBeVisible();
    await expect(sessionsTable.getByRole('cell', { name: '203.0.113.7' })).toBeVisible();
    const sessionsRequest = requests.find((r) => r.path.endsWith('/sessions'));
    expect(sessionsRequest?.query.get('active')).toBe('false');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.locator('pre.json').first()).toContainText('Ada Lovelace');
    await expect(page.getByRole('heading', { name: 'Other fields' })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('identity read page shows a lock, and a 404 of the sessions list as an error of its section', async ({ page }) => {
    await mockApi(page, [{ path: /\/sessions$/, status: 404, body: problem(404, 'Not found.', 'not_found') }]);
    await page.goto('/#/tenants/ten_01JACME/identities/idn_01JALAN');
    await expect(h1(page, 'alan@example.com')).toBeVisible();
    await expect(page.getByText(/^Locked until Dec 13, 2026(,| at) 12:00:00 UTC\. Cause: code_guessing\.$/)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Credentials' })).toBeVisible();
    const sessions = page.getByRole('region', { name: 'Sessions' });
    await expect(sessions.getByRole('alert')).toContainText('Cannot load the sessions.');
    await expect(sessions.getByRole('alert')).toContainText('not_found');
    await expect(page.getByRole('alert')).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test('audit events list with filters', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/audit-events');
    await expect(h1(page, 'Audit events')).toBeVisible();
    await expect(page.getByRole('table', { name: 'Audit events' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'risk.decision' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'code_guessing velocity_ip' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'api_key key_01JF6Y' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'system', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'aud_01JE3' })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel('Action').fill('client.created');
    await page.getByLabel('Since (UTC)').fill('2026-12-01T08:00');
    await page.getByRole('button', { name: 'Apply filters' }).click();
    await expect(page.getByRole('cell', { name: 'risk.decision' })).toHaveCount(0);
    await expect(page.getByRole('cell', { name: 'client.created' })).toBeVisible();
    const filtered = requests.find((r) => r.query.get('action') === 'client.created');
    expect(filtered?.query.get('since')).toBe('2026-12-01T08:00:00.000Z');
    await expectNoAxeViolations(page);
  });

  test('a 403 problem shows title, code and trace ID', async ({ page }) => {
    await mockApi(page, [
      {
        path: /^\/tenants$/,
        status: 403,
        body: problem(403, 'The API key does not have the tenants:read scope.', 'insufficient_scope'),
      },
    ]);
    await page.goto('/#/tenants');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the tenants.');
    await expect(alert).toContainText('The API key does not have the tenants:read scope.');
    await expect(alert).toContainText('insufficient_scope');
    await expect(alert).toContainText('trc_insufficient_scope_7f3a');
    await expectNoAxeViolations(page);
  });

  test('a 404 read page shows an error', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/cli_missing');
    await expect(page.getByRole('alert')).toContainText('The client does not exist.');
    await expectNoAxeViolations(page);
  });

  test('a 401 on a list sends the user back to sign-in', async ({ page }) => {
    await mockApi(page, [
      { path: /\/clients$/, status: 401, body: problem(401, 'The API key is revoked.', 'unauthenticated') },
    ]);
    await page.goto('/#/tenants/ten_01JACME/clients');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expect(page).toHaveURL(/#\/sign-in$/);
    await expect(page.getByRole('status')).toContainText('Sign in again.');
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
    await expectNoAxeViolations(page);
  });

  test('sign-out clears the key', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/tenants');
    await expect(h1(page, 'Tenants')).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expect(page.getByText('You are signed out.')).toBeVisible();
    expect(await page.evaluate((key) => sessionStorage.getItem(key), STORAGE_KEY)).toBeNull();
  });

  test('not-found page', async ({ page }) => {
    await mockApi(page);
    await page.goto('/#/no/such/page');
    await expect(h1(page, 'Page not found')).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('create forms', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
  });

  test('create tenant form: validation and keyboard', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/new');
    await expect(h1(page, 'Create a tenant')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await page.getByRole('button', { name: 'Create tenant' }).click();
    const slug = page.getByLabel('Slug');
    await expect(slug).toHaveAttribute('aria-invalid', 'true');
    await expect(slug).toHaveAttribute('aria-describedby', /slug-error/);
    await expect(slug).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    // The document requires an issuer when the tenant has no domain.
    await expect(page.getByLabel('Issuer URL')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Domain')).not.toHaveAttribute('aria-invalid', 'true');
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
    await expectNoAxeViolations(page);

    await page.getByLabel('Slug').fill('Not_A_Slug');
    await page.getByLabel('UI URL').fill('login.example.com');
    await page.getByRole('button', { name: 'Create tenant' }).click();
    await expect(page.getByText('Use 2 to 63 lowercase letters, digits and hyphens. Start with a letter or a digit.')).toBeVisible();
    await expect(page.getByLabel('UI URL')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
  });

  test('create tenant sends an Idempotency-Key and shows the result', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/new');
    await page.getByLabel('Slug').fill('initech');
    await page.getByLabel('Name').fill('Initech');
    await page.getByLabel('Domain').fill('id.initech.example.com');
    await page.getByRole('button', { name: 'Create tenant' }).click();
    await expect(page.getByRole('heading', { name: 'The tenant is created.' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Open the tenant' })).toHaveAttribute('href', '#/tenants/ten_01JNEW');
    await expect(page.getByText('https://id.initech.example.com')).toBeVisible();

    const post = requests.find((r) => r.method === 'POST');
    expect(post?.path).toBe('/tenants');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.headers['authorization']).toBe(`Bearer ${API_KEY}`);
    expect(post?.body).toEqual({ slug: 'initech', name: 'Initech', domain: 'id.initech.example.com' });
    await expectNoAxeViolations(page);
  });

  test('create tenant without a domain sends the issuer and the UI URL', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/new');
    await page.getByLabel('Slug').fill('hooli');
    await page.getByLabel('Name').fill('Hooli');
    await page.getByLabel('Issuer URL').fill('https://id.example.com/t/hooli');
    await page.getByLabel('UI URL').fill('https://login.example.com/hooli');
    await page.getByRole('button', { name: 'Create tenant' }).click();
    await expect(page.getByRole('heading', { name: 'The tenant is created.' })).toBeFocused();
    const post = requests.find((r) => r.method === 'POST');
    expect(post?.body).toEqual({
      slug: 'hooli',
      name: 'Hooli',
      issuer: 'https://id.example.com/t/hooli',
      ui_url: 'https://login.example.com/hooli',
    });
  });

  test('create tenant maps problem pointers to fields, with one key per attempt', async ({ page }) => {
    const requests = await mockApi(page, [
      {
        method: 'POST',
        path: /^\/tenants$/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/slug', code: 'reserved', detail: 'This slug is reserved.' }],
        }),
      },
    ]);
    await page.goto('/#/tenants/new');
    await page.getByLabel('Slug').fill('admin');
    await page.getByLabel('Name').fill('Admin');
    await page.getByLabel('Domain').fill('admin.example.com');
    await page.getByRole('button', { name: 'Create tenant' }).click();
    const slug = page.getByLabel('Slug');
    await expect(slug).toHaveAttribute('aria-invalid', 'true');
    await expect(slug).toBeFocused();
    await expect(page.getByText('This slug is reserved. (reserved)')).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The request is not valid.');
    await expect(alert).toContainText('validation_failed');
    await expect(alert).toContainText('trc_validation_failed_7f3a');
    await expect(page.getByLabel('Name')).not.toHaveAttribute('aria-invalid', 'true');
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Create tenant' }).click();
    await expect.poll(() => requests.filter((r) => r.method === 'POST').length).toBe(2);
    const keys = requests.filter((r) => r.method === 'POST').map((r) => r.headers['idempotency-key']);
    expect(keys[0]).toMatch(UUID);
    expect(keys[1]).toMatch(UUID);
    expect(keys[0]).not.toBe(keys[1]);
  });

  test('create client with a client secret shows the secret one time', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await expect(h1(page, 'Create a client')).toBeVisible();
    await expect(page.getByLabel('Type')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await page.getByLabel('Name').fill('Billing service');
    await expect(page.getByRole('radio', { name: 'Client secret (HTTP Basic)' })).toBeChecked();
    await page.getByLabel('Redirect URIs').fill('https://billing.example.com/cb\n\nhttps://billing.example.com/cb2\n');
    await page.getByLabel('Allowed origins').fill('https://billing.example.com\nhttp://localhost:3000\n');
    await page.getByLabel('First-party client').check();
    await page.getByRole('button', { name: 'Create client' }).click();
    await expect(page.getByRole('heading', { name: 'The client is created.' })).toBeFocused();
    await expect(page.getByText('ocs_s3cr3t_9d8c7b6a5f4e3d2c')).toBeVisible();
    await expect(page.getByText('Copy the client secret now.')).toBeVisible();

    const post = requests.find((r) => r.method === 'POST');
    expect(post?.path).toBe('/tenants/ten_01JACME/clients');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({
      name: 'Billing service',
      token_endpoint_auth_method: 'client_secret_basic',
      redirect_uris: ['https://billing.example.com/cb', 'https://billing.example.com/cb2'],
      allowed_origins: ['https://billing.example.com', 'http://localhost:3000'],
      first_party: true,
    });
    expect(post?.body).not.toHaveProperty('type');
    await expectNoAxeViolations(page);
  });

  test('create public client sends the method none and gets no secret', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await page.getByLabel('Name').fill('Single-page app');
    await page.getByRole('radio', { name: 'None (public client with PKCE)' }).check();
    await page.getByLabel('Redirect URIs').fill('https://spa.example.com/cb');
    await page.getByRole('button', { name: 'Create client' }).click();
    await expect(page.getByRole('heading', { name: 'The client is created.' })).toBeFocused();
    await expect(page.getByText('Copy the client secret now.')).toHaveCount(0);
    await expect(page.getByText('None (public client with PKCE)')).toBeVisible();
    const post = requests.find((r) => r.method === 'POST');
    expect(post?.body).toEqual({
      name: 'Single-page app',
      token_endpoint_auth_method: 'none',
      redirect_uris: ['https://spa.example.com/cb'],
      first_party: false,
    });
    await expectNoAxeViolations(page);
  });

  test('create a client_secret_post client with the keyboard only: the request body and the secret one time', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await expect(h1(page, 'Create a client')).toBeVisible();
    const methods = page.getByRole('group', { name: 'Client authentication' });
    await expect(methods.getByRole('radio')).toHaveCount(3);
    await expect(page.getByRole('radio', { name: 'Client secret (HTTP Basic)' })).toHaveAccessibleDescription(
      'The client sends its client ID and secret in the HTTP Basic authorization header.',
    );
    await expect(page.getByRole('radio', { name: 'Client secret (form body)' })).toHaveAccessibleDescription(
      'The client sends its client ID and secret in the form body.',
    );
    await expect(page.getByRole('radio', { name: 'None (public client with PKCE)' })).toHaveAccessibleDescription(
      'The client sends no secret. It sends its client ID and a PKCE code verifier.',
    );

    await tabTo(page, page.getByLabel('Name'));
    await page.keyboard.type('Billing service');
    // Tab moves the focus to the selected radio button. An arrow key selects the next method.
    await pressTab(page);
    await expect(page.getByRole('radio', { name: 'Client secret (HTTP Basic)' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Client secret (form body)' })).toBeChecked();
    await expect(page.getByRole('radio', { name: 'Client secret (form body)' })).toBeFocused();
    await pressTab(page);
    await expect(page.getByLabel('Redirect URIs')).toBeFocused();
    await page.keyboard.type('https://billing.example.com/cb');
    await tabTo(page, page.getByRole('button', { name: 'Create client' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The client is created.' })).toBeFocused();
    const post = requests.find((r) => r.method === 'POST');
    expect(post?.path).toBe('/tenants/ten_01JACME/clients');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({
      name: 'Billing service',
      token_endpoint_auth_method: 'client_secret_post',
      redirect_uris: ['https://billing.example.com/cb'],
      first_party: false,
    });
    await expect(page.locator('#client-secret')).toHaveText('ocs_s3cr3t_9d8c7b6a5f4e3d2c');
    await expect(page.getByText('Copy the client secret now.')).toBeVisible();
    const method = page.locator('.properties > div').filter({ has: page.locator('dt').getByText('Client authentication', { exact: true }) });
    await expect(method.locator('dd')).toHaveText('Client secret (form body)');
    await expectNoAxeViolations(page);

    // The page shows the secret one time only: a new form has no secret.
    await tabTo(page, page.getByRole('button', { name: 'Create another client' }));
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByRole('radio', { name: 'Client secret (HTTP Basic)' })).toBeChecked();
    await expect(page.getByText('ocs_s3cr3t_9d8c7b6a5f4e3d2c')).toHaveCount(0);
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(1);
  });

  test('create client validates the redirect URIs and the origins', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await page.getByLabel('Name').fill('Bad client');
    await page.getByLabel('Redirect URIs').fill('not a uri');
    await page.getByLabel('Allowed origins').fill('https://app.example.com/path');
    await page.getByRole('button', { name: 'Create client' }).click();
    const uris = page.getByLabel('Redirect URIs');
    await expect(uris).toHaveAttribute('aria-invalid', 'true');
    await expect(uris).toBeFocused();
    await expect(page.getByLabel('Allowed origins')).toHaveAttribute('aria-invalid', 'true');
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(0);
    await expectNoAxeViolations(page);
  });

  test('create identity sends the email as a trait', async ({ page }) => {
    const requests = await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/identities/new');
    await expect(h1(page, 'Create an identity')).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel('Email address').fill('grace@example.com');
    await page.getByRole('button', { name: 'Create identity' }).click();
    await expect(page.getByRole('heading', { name: 'The identity is created.' })).toBeFocused();
    await expect(page.getByRole('link', { name: 'Open the identity' })).toHaveAttribute(
      'href',
      '#/tenants/ten_01JACME/identities/idn_01JNEW',
    );
    const post = requests.find((r) => r.method === 'POST');
    expect(post?.path).toBe('/tenants/ten_01JACME/identities');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({ traits: { email: 'grace@example.com' } });
    await expectNoAxeViolations(page);
  });

  test('create identity maps 409 identifier_taken to the email field', async ({ page }) => {
    await mockApi(page, [
      {
        method: 'POST',
        path: /\/identities$/,
        status: 409,
        body: problem(409, 'The identifier is taken.', 'identifier_taken'),
      },
    ]);
    await page.goto('/#/tenants/ten_01JACME/identities/new');
    await page.getByLabel('Email address').fill('ada@example.com');
    await page.getByRole('button', { name: 'Create identity' }).click();
    const email = page.getByLabel('Email address');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();
    await expect(page.getByText('Another identity has this email address.')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('identifier_taken');
    await expectNoAxeViolations(page);
  });

  test('create identity maps a traits pointer to the email field', async ({ page }) => {
    await mockApi(page, [
      {
        method: 'POST',
        path: /\/identities$/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/traits/email', code: 'format', detail: 'The value is not an email address.' }],
        }),
      },
    ]);
    await page.goto('/#/tenants/ten_01JACME/identities/new');
    await page.getByLabel('Email address').fill('ada@example');
    await page.getByRole('button', { name: 'Create identity' }).click();
    const email = page.getByLabel('Email address');
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('The value is not an email address. (format)')).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

// Forced colors (Windows high contrast): the pages must stay accessible.
test.describe('forced colors', () => {
  test('sign-in page in forced colors', async ({ page }) => {
    await emulateForcedColors(page);
    await mockApi(page);
    await page.goto('/#/sign-in');
    await expect(h1(page, 'Sign in')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('tenants list in forced colors', async ({ page }) => {
    await signIn(page);
    await emulateForcedColors(page);
    await mockApi(page);
    await page.goto('/#/tenants');
    await expect(page.getByRole('link', { name: 'Acme Corp' })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('create client form in forced colors', async ({ page }) => {
    await signIn(page);
    await emulateForcedColors(page);
    await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await expect(h1(page, 'Create a client')).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });
});

// The pseudo-locales of record 0020. en-XA finds texts that are not translation keys.
// ar-XB finds layouts that break from right to left.
interface PseudoPage {
  name: string;
  hash: string;
  signedIn: boolean;
  /** A locator that shows that the page has its content. */
  ready: string;
}

const PSEUDO_PAGES: PseudoPage[] = [
  { name: 'sign-in', hash: '#/sign-in', signedIn: false, ready: 'main form' },
  { name: 'tenants', hash: '#/tenants', signedIn: true, ready: 'main table' },
  { name: 'tenant', hash: '#/tenants/ten_01JACME', signedIn: true, ready: 'main .properties' },
  { name: 'clients', hash: '#/tenants/ten_01JACME/clients', signedIn: true, ready: 'main table' },
  { name: 'client', hash: '#/tenants/ten_01JACME/clients/cli_web01', signedIn: true, ready: 'main .properties' },
  { name: 'identities', hash: '#/tenants/ten_01JACME/identities', signedIn: true, ready: 'main table' },
  { name: 'identity', hash: '#/tenants/ten_01JACME/identities/idn_01JADA', signedIn: true, ready: 'main #sessions-heading' },
  { name: 'audit events', hash: '#/tenants/ten_01JACME/audit-events', signedIn: true, ready: 'main table' },
  { name: 'create tenant', hash: '#/tenants/new', signedIn: true, ready: 'main form' },
  { name: 'create client', hash: '#/tenants/ten_01JACME/clients/new', signedIn: true, ready: 'main form' },
  { name: 'create identity', hash: '#/tenants/ten_01JACME/identities/new', signedIn: true, ready: 'main form' },
  { name: 'not found', hash: '#/no/such/page', signedIn: true, ready: 'main h1' },
];

async function visitPseudo(page: Page, target: PseudoPage, locale: string): Promise<void> {
  if (target.signedIn) await signIn(page);
  await mockApi(page);
  await page.goto(`/?locale=${locale}${target.hash}`);
  await expect(page.locator(target.ready).first()).toBeVisible();
  await expect(page.locator('main h1')).toBeVisible();
  // Wait until no list or item is loading.
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

test.describe('pseudo-locales', () => {
  for (const target of PSEUDO_PAGES) {
    test(`${target.name} page: en-XA transforms each text`, async ({ page }) => {
      await visitPseudo(page, target, 'en-XA');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
      await expectAllTextTransformed(page);
      expect(await page.title()).toContain('［');
    });

    test(`${target.name} page: ar-XB is right-to-left without overflow`, async ({ page }) => {
      await visitPseudo(page, target, 'ar-XB');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar-XB');
      await expectNoHorizontalOverflow(page);
      await expectNoAxeViolations(page);
    });
  }

  test('en-XA keeps the placeholder values unchanged', async ({ page }) => {
    await visitPseudo(page, PSEUDO_PAGES.find((p) => p.name === 'tenant')!, 'en-XA');
    await expect(page).toHaveTitle(/^［.*Acme Corp.* ~+］$/);
    await expect(page.locator('.version')).toContainText('［');
    await expect(h1(page, 'Acme Corp')).toBeVisible();
  });

  test('the default locale stays English', async ({ page }) => {
    await signIn(page);
    await mockApi(page);
    await page.goto('/?locale=fr#/tenants');
    await expect(h1(page, 'Tenants')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.getByText('［')).toHaveCount(0);
  });

  test('the text gate fails on a page with plain English text', async ({ page }) => {
    await page.setContent('<!DOCTYPE html><html lang="en"><body><main><h1>［Ţéšţ ~~~］</h1><p>Plain English text</p></main></body></html>');
    await expect(expectAllTextTransformed(page)).rejects.toThrow(/Plain English text/);
  });

  test('the text gate passes on transformed texts and skipped data values', async ({ page }) => {
    await page.setContent(
      '<!DOCTYPE html><html lang="en"><body><main><h1>［Ţéšţ ~~~］</h1><p translate="no">Acme Corp</p><code>ten_01JACME</code><p>2026</p></main></body></html>',
    );
    await expectAllTextTransformed(page);
  });

  test('the overflow gate fails on a page that is too wide', async ({ page }) => {
    await page.setContent('<!DOCTYPE html><html lang="en"><body><div style="width: 5000px">Wide</div></body></html>');
    await expect(expectNoHorizontalOverflow(page)).rejects.toThrow();
  });
});

test('the admin header shows the OathID lockup, and the page has the favicons', async ({ page }) => {
  await page.goto('/#/sign-in');
  const logo = page.getByRole('img', { name: 'OathID' });
  await expect(logo).toBeVisible();
  expect(await logo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', '/favicon.svg');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');
  expect((await page.request.get('/favicon-32.png')).status()).toBe(200);
});

// The dark mode (oathid/sdk-node#3): the admin app follows the color scheme of the system.
// The gates of the pseudo-locales above examine each page in the light mode.
test.describe('dark mode', () => {
  test.use({ colorScheme: 'dark' });

  for (const target of PSEUDO_PAGES) {
    test(`${target.name} page has no axe violations in the dark mode`, async ({ page }) => {
      await visitPseudo(page, target, 'en');
      const background = await page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
      expect(background).toBe('rgb(31, 41, 55)');
      await expectNoAxeViolations(page);
    });
  }

  test('the header shows the reverse lockup in the dark mode', async ({ page }) => {
    await page.goto('/#/sign-in');
    const logo = page.getByRole('img', { name: 'OathID' });
    await expect(logo).toBeVisible();
    await expect.poll(() => logo.evaluate((img) => (img as HTMLImageElement).currentSrc)).toMatch(/\/oathid-lockup-reverse\.svg$/);
    expect(await logo.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test('the create client form has a visible focus on each control in the dark mode', async ({ page }) => {
    await signIn(page);
    await mockApi(page);
    await page.goto('/#/tenants/ten_01JACME/clients/new');
    await expect(h1(page, 'Create a client')).toBeVisible();
    await expectKeyboardFocusVisible(page);
  });

  test('a disabled button keeps its text readable in the dark mode', async ({ page }) => {
    await signIn(page);
    await mockApi(page);
    await page.goto('/#/tenants/new');
    await expect(h1(page, 'Create a tenant')).toBeVisible();
    const colors = await page.getByRole('button', { name: 'Create tenant' }).evaluate((button) => {
      (button as HTMLButtonElement).disabled = true;
      const style = getComputedStyle(button);
      return { color: style.color, background: style.backgroundColor };
    });
    expect(colors).toEqual({ color: 'rgb(209, 213, 219)', background: 'rgb(55, 65, 81)' });
  });
});

// A theme with too little contrast (record 0023). The Admin API refuses it with one field
// error for each color pair with too little contrast. At this time, the admin app has no
// theme page (oathid/sdk-node#14 adds it). Thus the form error of each form shows these
// errors. The test uses the create tenant form with a mocked 400 response.
const contrastRefusal = problem(400, 'The request is not valid.', 'validation_failed', {
  errors: [
    {
      pointer: '/tokens_dark/color-muted',
      code: 'contrast_too_low',
      detail: 'the contrast of color-muted on color-surface is 3.20:1, and it must be 4.5:1 or more',
      scheme: 'dark',
      pair: ['color-muted', 'color-surface'],
      ratio: 3.2,
      required: 4.5,
    },
    {
      pointer: '/tokens/color-border',
      code: 'contrast_too_low',
      detail: 'the contrast of color-border on color-surface is 2.41:1, and it must be 3:1 or more',
      scheme: 'light',
      pair: ['color-border', 'color-surface'],
      ratio: 2.41,
      required: 3,
    },
    { pointer: '/tokens/color-text', code: 'color_format', detail: 'the value must be a color in the form #rgb or #rrggbb' },
  ],
});

/** Send the create tenant form with the keyboard only, and get the contrast refusal. */
async function submitRefusedForm(page: Page, query = ''): Promise<Recorded[]> {
  await signIn(page);
  const requests = await mockApi(page, [{ method: 'POST', path: /^\/tenants$/, status: 400, body: contrastRefusal }]);
  await page.goto(`/${query}#/tenants/new`);
  await expect(page.locator('main form')).toBeVisible();
  await page.locator('#slug').focus();
  await page.keyboard.type('acme-dark');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Acme dark');
  await page.keyboard.press('Tab');
  await page.keyboard.type('id.acme-dark.example.com');
  await page.keyboard.press('Enter');
  await expect(page.locator('#form-error')).toBeVisible();
  return requests;
}

test.describe('theme contrast refusal', () => {
  test('the form error lists each color pair with too little contrast, with its ratio, and gets the focus', async ({ page }) => {
    const requests = await submitRefusedForm(page);
    expect(requests.filter((r) => r.method === 'POST')).toHaveLength(1);
    const alert = page.getByRole('alert');
    await expect(alert).toBeFocused();
    const pairs = alert.getByRole('list', { name: 'These color pairs do not have the contrast of WCAG 2.2 level AA:' });
    await expect(pairs.getByRole('listitem')).toHaveText([
      'Dark colors: color-muted on color-surface has a contrast of 3.2:1. The minimum is 4.5:1.',
      'Light colors: color-border on color-surface has a contrast of 2.41:1. The minimum is 3:1.',
    ]);
    // The other field error stays in the list of errors without a field.
    await expect(alert).toContainText('/tokens/color-text: the value must be a color in the form #rgb or #rrggbb (color_format)');
    await expect(alert.getByText('/tokens_dark/color-muted')).toHaveCount(0);
    await expect(alert).toContainText('validation_failed');
    await expectNoAxeViolations(page);
  });

  test('the ratios use the number format of the locale', async ({ page }) => {
    await submitRefusedForm(page, '?locale=de');
    const items = page.locator('#form-error .contrast-list li');
    await expect(items.first()).toHaveText('Dark colors: color-muted on color-surface has a contrast of 3,2:1. The minimum is 4,5:1.');
  });

  test('the refusal has no axe violations in the dark mode', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await submitRefusedForm(page);
    await expectNoAxeViolations(page);
  });

  test('the refusal has no axe violations in the forced-colors mode', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await submitRefusedForm(page);
    await expectNoAxeViolations(page);
  });

  test('the refusal in en-XA transforms each text', async ({ page }) => {
    await submitRefusedForm(page, '?locale=en-XA');
    await expectAllTextTransformed(page);
  });

  test('the refusal in ar-XB is right to left, with no overflow and no axe violations, also at 320 px', async ({ page }) => {
    await submitRefusedForm(page, '?locale=ar-XB');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expectNoHorizontalOverflow(page);
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoHorizontalOverflow(page);
  });
});

/**
 * A screen of the admin app for describeScreenGates. The gates add "?locale=" to the path,
 * and the admin app reads the locale from the query, not from the hash. Thus the path is
 * "/" and an init script adds the hash of the route before the app starts.
 */
function adminScreen(name: string, hash: string, ready: (page: Page) => Promise<void>, overrides: Override[] = []): GateScreen {
  return {
    name,
    path: '/',
    mock: async (page) => {
      await signIn(page);
      await page.addInitScript((target) => {
        if (location.hash === '') history.replaceState(history.state, '', `${location.pathname}${location.search}${target}`);
      }, hash);
      await mockApi(page, overrides);
    },
    ready: async (page) => {
      await ready(page);
      await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
    },
  };
}

// The gates of the client screens that show the method client_secret_post (oathid/sdk-node#119).
// The gates are axe-core in the light, dark and forced-colors modes and in ar-XB, en-XA, and
// ar-XB at 320 px. The selectors do not use texts, because the pseudo-locales change the texts.
const allClients = [...clients, postClient, jwtClient];
describeScreenGates('admin client pages', [
  adminScreen('create client form with client_secret_post', '#/tenants/ten_01JACME/clients/new', async (page) => {
    await page.locator('#token_endpoint_auth_method-client_secret_post').check();
  }),
  adminScreen('new client with client_secret_post and its secret', '#/tenants/ten_01JACME/clients/new', async (page) => {
    await page.locator('#name').fill('Billing service');
    await page.locator('#token_endpoint_auth_method-client_secret_post').check();
    await page.locator('main form button[type="submit"]').click();
    await expect(page.locator('#client-secret')).toBeVisible();
  }),
  adminScreen(
    'clients list with each method',
    '#/tenants/ten_01JACME/clients',
    async (page) => {
      await expect(page.locator('main table tbody tr')).toHaveCount(allClients.length);
    },
    clientOverrides(allClients),
  ),
  adminScreen(
    'client with client_secret_post',
    `#/tenants/ten_01JACME/clients/${postClient.id}`,
    async (page) => {
      await expect(page.locator('main .properties')).toBeVisible();
    },
    clientOverrides(allClients),
  ),
]);
