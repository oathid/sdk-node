import { expect, test, type Browser, type Page } from '@playwright/test';
import { pressTab, tabTo } from '../support/account-ui';
import { admin, auditEvents, createClient, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { env } from '../support/env';

// Gate: the configuration pages of the admin app (oathid/sdk-node#14, part A): themes, the
// risk policy, flow definitions and webhooks, against the Admin API of the stack. Each test
// uses the keyboard only: Tab, Enter, Space and typed text. Each update sends the ETag of the
// read in If-Match. A theme change in the admin app shows in the account app. The resources
// are features of release 0.1, thus the tests do not probe the server.

// The injection of axe-core must not depend on the Content Security Policy of the UIs.
test.use({ bypassCSP: true });

const STORAGE_KEY = 'oathid.admin.apiKey';
const MANY_TABS = 120;

/** Opens a page of the admin app for the dev tenant, signed in with the API key of the stack. */
async function openAdmin(page: Page, path: string): Promise<void> {
  await page.addInitScript(([key, value]) => sessionStorage.setItem(key!, value!), [STORAGE_KEY, env.adminKey]);
  await page.goto(`${env.adminUrl}/#/tenants/${await devTenantId()}/${path}`);
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('main p.status:not(:empty)')).toHaveCount(0);
}

/** Selects the text of the focused field and types a new value. */
async function replaceText(page: Page, text: string): Promise<void> {
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  await page.keyboard.type(text);
}

/** Expects a light value of a token on the sign-in screen of the account app, in a new browser context. */
async function expectAccountToken(browser: Browser, clientId: string, token: string, expected: string): Promise<void> {
  // A new context has an empty HTTP cache: the theme response has Cache-Control max-age=300.
  const context = await browser.newContext({ colorScheme: 'light' });
  try {
    const page = await context.newPage();
    await page.goto(`${env.issuer}/sign-in?client_id=${clientId}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const element = page.locator('oathid-sign-in');
    await expect.poll(() => element.evaluate((el, name) => (el as HTMLElement).style.getPropertyValue(`--oathid-${name}`), token)).toBe(expected);
  } finally {
    await context.close();
  }
}

async function themedClient(tag: string, browserName: string): Promise<string> {
  const client = await createClient({
    name: `Admin theme ${tag} ${browserName} ${env.runId}`,
    redirectUri: env.redirectUri,
    scopes: ['openid', 'email'],
    firstParty: true,
  });
  return client.id;
}

test('a theme that a person creates and changes in the admin app shows in the account app', async ({ page, browser, browserName }) => {
  const clientId = await themedClient('change', browserName);
  const tenantId = await devTenantId();
  await openAdmin(page, 'themes/new');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the create page').toEqual([]);

  await tabTo(page, page.getByLabel('Name'), MANY_TABS);
  await page.keyboard.type(`Admin e2e ${browserName} ${env.runId}`);
  await pressTab(page);
  await expect(page.getByLabel('Client ID')).toBeFocused();
  await page.keyboard.type(clientId);
  await pressTab(page);
  await expect(page.locator('#light-color-primary')).toBeFocused();
  await page.keyboard.type('#0f5c4d');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'The theme is created.' })).toBeFocused();
  const themeId = (await page.locator('.properties code').first().textContent())?.trim() ?? '';
  expect(themeId).toMatch(/^thm_/);

  await expectAccountToken(browser, clientId, 'color-primary', '#0f5c4d');

  await tabTo(page, page.getByRole('link', { name: 'Open the theme' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(`Admin e2e ${browserName} ${env.runId}`);
  await expect(page.locator('#light-color-primary')).toHaveValue('#0f5c4d');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the theme page').toEqual([]);

  await tabTo(page, page.locator('#light-color-primary'), MANY_TABS);
  await replaceText(page, '#115e59');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();

  await expectAccountToken(browser, clientId, 'color-primary', '#115e59');

  // The delete of the theme, with the keyboard only.
  await tabTo(page, page.getByRole('button', { name: 'Delete theme' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await pressTab(page);
  await expect(page.getByRole('button', { name: 'Delete theme' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'The theme is deleted.' })).toBeFocused();
  expect((await admin(`/tenants/${tenantId}/themes/${themeId}`)).status).toBe(404);
});

test('the Admin API refuses colors with too little contrast, and the theme page shows each pair with its ratio', async ({ page, browserName }) => {
  const clientId = await themedClient('contrast', browserName);
  await openAdmin(page, 'themes/new');
  await tabTo(page, page.getByLabel('Name'), MANY_TABS);
  await page.keyboard.type(`Admin contrast ${browserName} ${env.runId}`);
  await pressTab(page);
  await page.keyboard.type(clientId);
  await tabTo(page, page.locator('#light-color-muted'), MANY_TABS);
  await page.keyboard.type('#999999');
  await page.keyboard.press('Enter');
  const alert = page.locator('#form-error');
  await expect(alert).toContainText('validation_failed');
  const pairs = alert.getByRole('list', { name: 'These color pairs do not have the contrast of WCAG 2.2 level AA:' });
  await expect(pairs.getByRole('listitem')).toContainText([
    'Light colors: color-muted on color-background has a contrast of 2.58:1. The minimum is 4.5:1.',
    'Light colors: color-muted on color-surface has a contrast of 2.84:1. The minimum is 4.5:1.',
  ]);
  await expect(page.locator('#light-color-muted')).toBeFocused();
  expect(await axeViolations(page), 'WCAG 2.2 AA violations with the refusal').toEqual([]);
});

test('a change by a different person gives 412: the page keeps the input and reloads the current version', async ({ page, browserName }) => {
  const clientId = await themedClient('conflict', browserName);
  const tenantId = await devTenantId();
  const created = await admin<{ id: string }>(`/tenants/${tenantId}/themes`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: `Conflict ${browserName} ${env.runId}`, client_id: clientId, tokens: {} }),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const path = `/tenants/${tenantId}/themes/${created.body.id}`;
  try {
    await openAdmin(page, `themes/${created.body.id}`);
    // A different person renames the theme after the read of the page.
    const read = await admin(path);
    const renamed = await admin(path, {
      method: 'PATCH',
      headers: { 'If-Match': read.headers.get('etag') ?? '' },
      body: JSON.stringify({ name: `Renamed ${browserName} ${env.runId}` }),
    });
    expect(renamed.status).toBe(200);

    await tabTo(page, page.getByLabel('Name'), MANY_TABS);
    await replaceText(page, `Mine ${browserName} ${env.runId}`);
    await page.keyboard.press('Enter');
    const alert = page.getByRole('alert');
    await expect(alert).toBeFocused();
    await expect(alert).toContainText('Another person or process changed this item after you opened it.');
    await expect(page.getByLabel('Name')).toHaveValue(`Mine ${browserName} ${env.runId}`);
    expect(await axeViolations(page), 'WCAG 2.2 AA violations with the alert').toEqual([]);

    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Reload the current version' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Name')).toHaveValue(`Renamed ${browserName} ${env.runId}`);
    await expect(page.getByLabel('Name')).toBeFocused();
    await replaceText(page, `Mine ${browserName} ${env.runId}`);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    expect((await admin<{ name: string }>(path)).body.name).toBe(`Mine ${browserName} ${env.runId}`);
  } finally {
    await admin(path, { method: 'DELETE' });
  }
});

test('a person changes the risk policy with the keyboard only', async ({ page }) => {
  const path = `/tenants/${await devTenantId()}/risk-policy`;
  const before = await admin<{ delay_ms: number; updated_at?: string } & Record<string, unknown>>(path);
  expect(before.status).toBe(200);
  const { updated_at: _readOnly, ...original } = before.body;
  try {
    await openAdmin(page, 'risk-policy');
    expect(await axeViolations(page), 'WCAG 2.2 AA violations on the risk policy page').toEqual([]);
    await tabTo(page, page.getByLabel('Delay (milliseconds)'), MANY_TABS);
    await replaceText(page, String(original.delay_ms + 1));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    const after = await admin<{ delay_ms: number }>(path);
    expect(after.body.delay_ms).toBe(original.delay_ms + 1);
    expect(after.headers.get('etag')).not.toBe(before.headers.get('etag'));
  } finally {
    const now = await admin(path);
    const restore = await admin(path, { method: 'PUT', headers: { 'If-Match': now.headers.get('etag') ?? '' }, body: JSON.stringify(original) });
    expect(restore.status).toBe(200);
  }
});

test('a person changes the sequence of the sign-in methods with the keyboard only', async ({ page }) => {
  const path = `/tenants/${await devTenantId()}/flow-definitions/sign_in`;
  const before = await admin<{ methods: string[] } & Record<string, unknown>>(path);
  expect(before.status).toBe(200);
  const { type: _type, updated_at: _updated, ...original } = before.body;
  test.skip(original.methods.length < 2, `The sign-in flow of the stack has one method only: ${original.methods.join(', ')}.`);
  const names: Record<string, string> = { passkey: 'Passkey', email_code: 'Email code' };
  const second = original.methods[1]!;
  try {
    await openAdmin(page, 'flow-definitions');
    await expect(page.getByRole('table', { name: 'Flow definitions' }).getByRole('row')).toHaveCount(6);
    await tabTo(page, page.getByRole('link', { name: 'Sign-in' }), MANY_TABS);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: 'Flow definition: Sign-in' })).toBeFocused();
    expect(await axeViolations(page), 'WCAG 2.2 AA violations on the flow definition page').toEqual([]);

    await tabTo(page, page.getByRole('button', { name: `Move ${names[second] ?? second} up` }), MANY_TABS);
    await page.keyboard.press('Enter');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }), MANY_TABS);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    const after = await admin<{ methods: string[] }>(path);
    expect(after.body.methods).toEqual([second, original.methods[0], ...original.methods.slice(2)]);
  } finally {
    const now = await admin(path);
    const restore = await admin(path, { method: 'PUT', headers: { 'If-Match': now.headers.get('etag') ?? '' }, body: JSON.stringify(original) });
    expect(restore.status).toBe(200);
  }
});

test('a person creates a webhook, changes it, sends a test event and deletes it with the keyboard only', async ({ page, browserName }) => {
  const tenantId = await devTenantId();
  // The domain .invalid never resolves (RFC 2606). The outbox cannot deliver the events, and that is harmless.
  const url = `https://hooks.invalid/oathid/${browserName}-${env.runId}`;
  await openAdmin(page, 'webhooks/new');
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the create page').toEqual([]);
  await tabTo(page, page.getByLabel('URL'), MANY_TABS);
  await page.keyboard.type(url);
  await tabTo(page, page.getByLabel(/An identity is created/), MANY_TABS);
  await page.keyboard.press('Space');
  await tabTo(page, page.getByRole('button', { name: 'Create webhook' }), MANY_TABS);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'The webhook is created.' })).toBeFocused();
  await expect(page.locator('#webhook-secret')).toHaveText(/^whsec_/);
  const webhookId = (await page.locator('.properties code').first().textContent())?.trim() ?? '';
  const path = `/tenants/${tenantId}/webhooks/${webhookId}`;

  try {
    await tabTo(page, page.getByRole('link', { name: 'Open the webhook' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { level: 1, name: url })).toBeFocused();
    expect(await axeViolations(page), 'WCAG 2.2 AA violations on the webhook page').toEqual([]);

    await tabTo(page, page.getByLabel('Description'), MANY_TABS);
    await page.keyboard.type('Admin e2e');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    expect((await admin<{ description: string }>(path)).body.description).toBe('Admin e2e');

    await tabTo(page, page.getByRole('button', { name: 'Send a test event' }));
    await page.keyboard.press('Enter');
    const status = page.getByRole('status').filter({ hasText: 'is in the outbox.' });
    await expect(status).toBeVisible();
    const eventId = /The test event (\S+) is in the outbox\./.exec((await status.textContent()) ?? '')?.[1];
    expect(eventId).toMatch(/^evt_/);
    const tested = await auditEvents('webhook.tested');
    expect(tested.some((e) => e.target.id === webhookId && e.details?.event_id === eventId)).toBe(true);

    await tabTo(page, page.getByRole('button', { name: 'Delete webhook' }), MANY_TABS);
    await page.keyboard.press('Enter');
    await pressTab(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The webhook is deleted.' })).toBeFocused();
    expect((await admin(path)).status).toBe(404);
  } finally {
    await admin(path, { method: 'DELETE' });
  }
});
