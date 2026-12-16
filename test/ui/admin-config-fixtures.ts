import { expect, type Locator, type Page, type Route } from '@playwright/test';
import { browserEngine, pressTab } from './browsers';

/*
 * The fixtures and the mocked Admin API of the configuration pages of the admin app
 * (oathid/sdk-node#14, part A): themes, the risk policy, flow definitions and webhooks.
 * The fixtures follow the schemas of openapi/admin.yaml. The mock keeps a version of each
 * resource. A read gives the ETag "v<version>". An update must send the current ETag in
 * If-Match: else the mock sends 412 (a different ETag) or 428 (no If-Match), as the server does.
 */

export const API_KEY = 'oak_test_4f8a2c1e9b7d6a5f';
const STORAGE_KEY = 'oathid.admin.apiKey';
export const TENANT = 'ten_01JACME';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LOGO_URL = 'https://cdn.example.com/acme-logo.svg';

/** The hash route of a page of the tenant, for example "themes" or "risk-policy". */
export const tenantHash = (path: string) => `#/tenants/${TENANT}/${path}`;

const LIGHT = {
  'color-primary': '#0f5c4d',
  'color-primary-contrast': '#ffffff',
  'color-text': '#10201c',
  'color-muted': '#3f524d',
  'color-background': '#f4f7f6',
  'color-surface': '#ffffff',
  'color-border': '#5e716c',
};

const DARK = {
  'color-primary': '#7fd8c4',
  'color-primary-contrast': '#04201a',
  'color-text': '#eef6f4',
  'color-muted': '#b9cbc6',
  'color-background': '#0b1513',
  'color-surface': '#13221f',
};

export function themeFixtures() {
  return [
    {
      id: 'thm_01JDEFAULT',
      name: 'Acme default',
      client_id: null,
      tokens: { 'color-primary': '#1e40af', radius: '0.5rem' },
      logo_url: null,
      legal_links: [],
      languages: [],
      texts: {},
      created_at: '2026-11-01T09:00:00Z',
      updated_at: '2026-11-02T09:00:00Z',
    },
    {
      id: 'thm_01JSHOP',
      name: 'Web shop',
      client_id: 'cli_web01',
      tokens: { ...LIGHT, 'font-family': 'Georgia, serif', radius: '10px' },
      tokens_dark: DARK,
      logo_url: LOGO_URL,
      legal_links: [{ key: 'privacy', text: 'Privacy', url: 'https://shop.example.com/privacy' }],
      languages: ['en', 'fr'],
      texts: { en: { 'sign_in.title': 'Welcome to the shop' }, fr: { 'sign_in.title': 'Bienvenue' } },
      created_at: '2026-11-03T09:00:00Z',
      updated_at: '2026-11-04T09:00:00Z',
      preview_url: 'future-field',
    },
  ];
}

export function riskPolicyFixture() {
  return {
    ip_velocity: { window_seconds: 60, delay_threshold: 20, block_threshold: 60 },
    identifier_velocity: { window_seconds: 900, delay_threshold: 6, block_threshold: 12 },
    ip_identifiers: { window_seconds: 600, delay_threshold: 5, block_threshold: 10 },
    code_guessing: { max_failures: 5, lock_seconds: 900, free_codes: 3, max_code_wait_seconds: 7200 },
    delay_ms: 1500,
    updated_at: '2026-12-01T09:00:00Z',
  };
}

export function flowDefinitionFixtures() {
  const updated_at = '2026-11-01T09:00:00Z';
  return {
    sign_in: { type: 'sign_in', enabled: true, methods: ['passkey', 'email_code'], registration_enabled: true, passkey_enrollment: 'offer', updated_at },
    registration: { type: 'registration', enabled: true, methods: ['email_code'], registration_enabled: false, schema_id: 'sch_default', updated_at },
    verification: { type: 'verification', enabled: true, methods: ['email_code'], registration_enabled: false, updated_at },
    recovery: { type: 'recovery', enabled: true, methods: ['email_code', 'recovery_code'], registration_enabled: false, updated_at },
    settings: { type: 'settings', enabled: true, methods: ['passkey', 'totp', 'recovery_code'], registration_enabled: false, updated_at },
  } as Record<string, Record<string, unknown>>;
}

export function webhookFixtures() {
  return [
    {
      id: 'whk_01JCRM',
      url: 'https://crm.example.com/hooks/oathid',
      event_types: ['oathid.identity.created', 'oathid.identity.deleted'],
      enabled: true,
      description: 'Sync identities to the CRM',
      created_at: '2026-11-05T09:00:00Z',
      updated_at: '2026-11-05T09:00:00Z',
    },
    {
      id: 'whk_01JSIEM',
      url: 'https://siem.example.com/ingest',
      event_types: ['oathid.risk.decision'],
      enabled: false,
      description: '',
      created_at: '2026-11-06T09:00:00Z',
      updated_at: '2026-11-06T09:00:00Z',
    },
  ];
}

export function problem(status: number, title: string, code: string, extra: Record<string, unknown> = {}) {
  return { type: `https://docs.oathid.dev/errors/${code}`, title, status, code, trace_id: `trc_${code}_7f3a`, ...extra };
}

/** The refusal of a theme with too little contrast (record 0023): one field error for each pair. */
export const contrastRefusal = problem(400, 'The request is not valid.', 'validation_failed', {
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
  ],
});

export interface Recorded {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

export interface Override {
  method?: string;
  path: RegExp;
  status: number;
  body?: unknown;
  /** Use the override for this count of requests only. */
  times?: number;
}

interface Versioned {
  version: number;
  data: Record<string, unknown>;
}

/** The mocked Admin API of one test. */
export interface ConfigApi {
  requests: Recorded[];
  /** Change a resource, as a different person does: its version goes up. */
  changeBehind: (key: string, change: Record<string, unknown>) => void;
  /** The current data of a resource, for example "theme:thm_01JSHOP" or "risk-policy". */
  current: (key: string) => Record<string, unknown> | undefined;
}

const now = '2026-12-14T10:00:00Z';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON Merge Patch (RFC 7396), as the server applies it. */
function merge(target: unknown, patch: unknown): unknown {
  if (!isObject(patch)) return patch;
  const out: Record<string, unknown> = isObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = merge(out[key], value);
  }
  return out;
}

async function fulfill(route: Route, status: number, body: unknown, etag?: number): Promise<void> {
  await route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    headers: etag === undefined ? {} : { ETag: `"v${etag}"` },
    body: body === undefined ? '' : JSON.stringify(body),
  });
}

/** Sign in: the app reads the API key from sessionStorage. */
export async function signIn(page: Page): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, API_KEY]);
}

/** Mock the Admin API of the configuration resources. Return the requests and the controls of the mock. */
export async function mockConfigApi(page: Page, overrides: Override[] = []): Promise<ConfigApi> {
  const requests: Recorded[] = [];
  const store = new Map<string, Versioned>();
  for (const theme of themeFixtures()) store.set(`theme:${theme.id}`, { version: 1, data: theme });
  for (const hook of webhookFixtures()) store.set(`webhook:${hook.id}`, { version: 1, data: hook });
  for (const [type, definition] of Object.entries(flowDefinitionFixtures())) store.set(`flow:${type}`, { version: 1, data: definition });
  store.set('risk-policy', { version: 1, data: riskPolicyFixture() });
  const remaining = overrides.map((o) => o.times ?? Number.POSITIVE_INFINITY);
  let created = 0;

  await page.route(LOGO_URL, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="32"><rect width="120" height="32" fill="#0f5c4d"/></svg>',
    }),
  );

  await page.route('**/admin/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/admin\/v1/, '');
    const method = request.method();
    const raw = request.postData();
    const body = raw ? (JSON.parse(raw) as unknown) : undefined;
    requests.push({ method, path, headers: request.headers(), body });

    const index = overrides.findIndex((o, i) => (o.method ?? 'GET') === method && o.path.test(path) && remaining[i]! > 0);
    if (index >= 0) {
      remaining[index]! -= 1;
      return fulfill(route, overrides[index]!.status, overrides[index]!.body);
    }
    if (request.headers()['authorization'] !== `Bearer ${API_KEY}`) {
      return fulfill(route, 401, problem(401, 'The API key is not valid.', 'unauthenticated'));
    }
    // GET /me: an owner key. The role can do each operation.
    if (path === '/me') return fulfill(route, 200, { type: 'api_key', id: 'key_01JOWNER', name: 'owner desk', role: 'owner', tenant_ids: [] });

    const [, tenantId, collection, itemId, sub] = path.split('/').filter(Boolean);
    if (tenantId !== TENANT) return fulfill(route, 404, problem(404, 'The tenant does not exist.', 'not_found'));
    const key =
      collection === 'risk-policy'
        ? 'risk-policy'
        : collection === 'themes' && itemId
          ? `theme:${itemId}`
          : collection === 'webhooks' && itemId
            ? `webhook:${itemId}`
            : collection === 'flow-definitions' && itemId
              ? `flow:${itemId}`
              : '';
    const item = key ? store.get(key) : undefined;
    const list = (prefix: string) => ({
      data: [...store.entries()].filter(([k]) => k.startsWith(prefix)).map(([, v]) => v.data),
      next_cursor: null,
    });

    if (method === 'GET') {
      if (collection === 'themes' && !itemId) return fulfill(route, 200, list('theme:'));
      if (collection === 'webhooks' && !itemId) return fulfill(route, 200, list('webhook:'));
      if (item && !sub) return fulfill(route, 200, item.data, item.version);
      return fulfill(route, 404, problem(404, 'The resource does not exist.', 'not_found'));
    }

    if (method === 'POST' && !itemId && (collection === 'themes' || collection === 'webhooks')) {
      created += 1;
      const input = body as Record<string, unknown>;
      if (collection === 'themes') {
        const theme = { id: `thm_01JNEW${created}`, client_id: null, tokens: {}, legal_links: [], languages: [], texts: {}, ...input, created_at: now, updated_at: now };
        store.set(`theme:${theme.id}`, { version: 1, data: theme });
        return fulfill(route, 201, theme, 1);
      }
      const hook = { id: `whk_01JNEW${created}`, enabled: true, description: '', ...input, created_at: now, updated_at: now };
      store.set(`webhook:${hook.id}`, { version: 1, data: hook });
      return fulfill(route, 201, { ...hook, secret: 'whsec_dGVzdC1zZWNyZXQtNGY4YTJjMWU5YjdkNmE1Zg==' }, 1);
    }

    if (method === 'POST' && collection === 'webhooks' && item && sub === 'test') {
      return fulfill(route, 202, { event_id: `evt_01JTEST${requests.filter((r) => r.path.endsWith('/test')).length}` });
    }

    if (!item || sub) return fulfill(route, 404, problem(404, 'The resource does not exist.', 'not_found'));

    if (method === 'DELETE') {
      store.delete(key);
      return fulfill(route, 204, undefined);
    }

    if (method === 'PATCH' || method === 'PUT') {
      const match = request.headers()['if-match'];
      if (!match) return fulfill(route, 428, problem(428, 'The request must send the If-Match header.', 'precondition_required'));
      if (match !== `"v${item.version}"`) {
        return fulfill(route, 412, problem(412, 'The resource changed.', 'precondition_failed', { detail: 'the resource changed: read it again' }));
      }
      const next = method === 'PATCH' ? (merge(item.data, body) as Record<string, unknown>) : { ...item.data, ...(body as Record<string, unknown>) };
      item.version += 1;
      item.data = { ...next, updated_at: now };
      return fulfill(route, 200, item.data, item.version);
    }
    return fulfill(route, 405, problem(405, 'The method is not allowed.', 'method_not_allowed'));
  });

  return {
    requests,
    changeBehind: (key, change) => {
      const item = store.get(key);
      if (!item) throw new Error(`No resource ${key}`);
      item.version += 1;
      item.data = { ...(merge(item.data, change) as Record<string, unknown>), updated_at: now };
    },
    current: (key) => store.get(key)?.data,
  };
}

/** Sign in, mock the API and open a page of the tenant. Wait until the page has no loading status. */
export async function openConfigPage(page: Page, path: string, overrides: Override[] = [], query = ''): Promise<ConfigApi> {
  await signIn(page);
  const api = await mockConfigApi(page, overrides);
  await page.goto(`/${query}${tenantHash(path)}`);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
  return api;
}

/** Move the focus to the previous control, as a keyboard user does (Shift+Tab). */
async function pressShiftTab(page: Page): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' && browserEngine(page) === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
}

/**
 * Push Tab until the locator has the focus, as a keyboard user does. For a control before the
 * focus, push Shift+Tab. If no control of the page has the focus, start at the top of the page.
 * After the last control, Firefox moves the focus to the browser, and Tab does not come back.
 */
export async function tabTo(page: Page, target: Locator, maxTabs = 80): Promise<void> {
  const position = await target.evaluate((el) => {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) return 'none';
    return active.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING ? 'before' : 'after';
  });
  if (position === 'none') {
    await page.evaluate(() => {
      const start = document.createElement('span');
      start.id = 'oathid-test-tab-start';
      start.tabIndex = -1;
      document.body.prepend(start);
      start.focus();
    });
  }
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) break;
    await (position === 'before' ? pressShiftTab(page) : pressTab(page));
  }
  await page.evaluate(() => document.getElementById('oathid-test-tab-start')?.remove());
  await expect(target).toBeFocused();
}

/** Select all text of the focused field and type a new value, with the keyboard only. */
export async function replaceText(page: Page, text: string): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  if (text) await page.keyboard.type(text);
  else await page.keyboard.press('Backspace');
}

/** The requests of one method to one path. */
export function requestsOf(api: ConfigApi, method: string, path: RegExp | string): Recorded[] {
  return api.requests.filter((r) => r.method === method && (typeof path === 'string' ? r.path === path : path.test(r.path)));
}
