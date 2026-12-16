import { expect, test, type Page } from '@playwright/test';
import {
  adminScreen,
  API_KEY,
  mockKeysApi,
  NEW_KEY,
  problem,
  settled,
  signIn,
  STORAGE_KEY,
  tabTo,
  TENANT_ID,
  UUID,
  type Recorded,
} from './admin-keys-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { grantClipboardRead, pressTab } from './browsers';
import { describeScreenGates } from './screen-gates';

// The pages for schemas, signing keys and API keys of the admin app (oathid/sdk-node#14).
// The tests mock the Admin API with page.route. No server is necessary.
// The keyboard tests use Tab (pressTab), Enter, Escape and typed text only, no click().

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const posts = (requests: Recorded[]) => requests.filter((r) => r.method === 'POST');

async function open(page: Page, hash: string, overrides: Parameters<typeof mockKeysApi>[1] = []): Promise<Recorded[]> {
  await signIn(page);
  const requests = await mockKeysApi(page, overrides);
  await page.goto(`/${hash}`);
  await expect(page.locator('main h1')).toBeVisible();
  await settled(page);
  return requests;
}

test.describe('identity schemas', () => {
  test('the list links each schema, and has the gates of a new screen', async ({ page }) => {
    await open(page, '#/tenants/ten_01JACME/schemas');
    await expect(h1(page, 'Identity schemas')).toBeVisible();
    await expect(page).toHaveTitle('Identity schemas - OathID Admin');
    const table = page.getByRole('table', { name: 'Identity schemas' });
    await expect(table.getByRole('row')).toHaveCount(3);
    await expect(table.getByRole('link', { name: 'Customer' })).toHaveAttribute('href', '#/tenants/ten_01JACME/schemas/sch_customer');
    await expect(table.getByRole('row', { name: /Default/ })).toContainText('email, name');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Schemas' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('region', { name: 'Identity schemas' })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('the read page shows the traits in a table, and the JSON as nested lists for a screen reader', async ({ page }) => {
    await open(page, '#/tenants/ten_01JACME/schemas/sch_customer');
    await expect(h1(page, 'Customer')).toBeVisible();
    await expect(page).toHaveTitle('Schema Customer - OathID Admin');
    await expect(page.getByText('A schema does not change after its creation.')).toBeVisible();

    const traits = page.getByRole('table', { name: 'The traits of this schema' });
    await expect(traits.getByRole('row')).toHaveText([
      /Trait\s*Type\s*Format\s*Required\s*Identifier/,
      /email\s*string\s*email\s*Yes\s*email/,
      /phone\s*string, null\s*—\s*No\s*—/,
      /address\s*object\s*—\s*Yes\s*—/,
      /tags\s*array\s*—\s*No\s*—/,
    ]);

    // The JSON tree: one list for each object and array, with the name of each member.
    const tree = page.getByRole('list', { name: 'JSON Schema' });
    await expect(tree).toBeVisible();
    await expect(tree.locator(':scope > li')).toHaveCount(3);
    await expect(tree.locator(':scope > li').nth(0)).toHaveText('type: "object"');
    const properties = tree.locator(':scope > li').nth(1);
    await expect(properties.locator(':scope > code.json-name')).toHaveText('properties');
    await expect(properties.locator(':scope > ul > li')).toHaveCount(4);
    // The sequence of a JSON array is in an ordered list.
    await expect(tree.locator(':scope > li').nth(2).locator(':scope > ol > li')).toHaveText(['"email"', '"address"']);
    await expect(page.locator('.json-tree')).toHaveAttribute('translate', 'no');
    const roles = await page.locator('.json-tree ul, .json-tree ol').evaluateAll((lists) => lists.map((l) => l.getAttribute('role')));
    expect(new Set(roles)).toEqual(new Set(['list']));

    // The JSON text is in a disclosure. A keyboard user opens it with Enter.
    const summary = page.getByText('JSON text', { exact: true });
    await tabTo(page, summary);
    await page.keyboard.press('Enter');
    await expect(page.locator('.json-text pre')).toContainText('"x-oathid": {');
    await expect(page.getByRole('heading', { name: 'Other fields' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create a new schema' })).toHaveAttribute('href', '#/tenants/ten_01JACME/schemas/new');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person creates a schema with the keyboard only, and opens it', async ({ page }) => {
    const requests = await open(page, '#/tenants/ten_01JACME/schemas');
    await tabTo(page, page.getByRole('link', { name: 'Create schema' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Create a schema')).toBeFocused();
    await expect(page.getByText('You cannot change a schema after you create it.')).toBeVisible();

    await pressTab(page);
    await expect(page.getByLabel('Name')).toBeFocused();
    await page.keyboard.type('Partner');
    await pressTab(page);
    await expect(page.getByLabel('Schema ID')).toBeFocused();
    await page.keyboard.type('sch_partner');
    await pressTab(page);
    // The JSON field has a template. The person keeps it.
    await expect(page.getByLabel('JSON Schema')).toBeFocused();
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Create schema' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The schema is created.' })).toBeFocused();
    const post = posts(requests)[0];
    expect(post?.path).toBe('/tenants/ten_01JACME/schemas');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.headers['authorization']).toBe(`Bearer ${API_KEY}`);
    expect(post?.body).toEqual({
      id: 'sch_partner',
      name: 'Partner',
      schema: {
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        type: 'object',
        properties: { email: { type: 'string', format: 'email', 'x-oathid': { identifier: 'email' } } },
        required: ['email'],
      },
    });
    await expectNoAxeViolations(page);

    await pressTab(page);
    await expect(page.getByRole('link', { name: 'Open the schema' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Partner')).toBeFocused();
    await expect(page.getByRole('table', { name: 'The traits of this schema' }).getByRole('row')).toHaveCount(2);
  });

  test('the create form has the gates of a new screen, and checks the fields before a request', async ({ page }) => {
    const requests = await open(page, '#/tenants/ten_01JACME/schemas/new');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await page.getByLabel('Schema ID').fill('customer');
    await page.getByLabel('JSON Schema').fill('{"type": "object",');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Use sch_ and then letters, digits and underscores only.')).toBeVisible();
    await expect(page.getByLabel('JSON Schema')).toHaveAttribute('aria-describedby', 'schema-hint schema-error');
    await expect(page.getByText('The text is not valid JSON. Correct the syntax.')).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel('Name').fill('List');
    await page.getByLabel('Schema ID').fill('');
    await page.getByLabel('JSON Schema').fill('["email"]');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByLabel('JSON Schema')).toBeFocused();
    await expect(page.getByText('The schema must be a JSON object.')).toBeVisible();

    await page.getByLabel('JSON Schema').fill('');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByText('Type the JSON Schema.')).toBeVisible();
    expect(posts(requests)).toHaveLength(0);

    // Without an ID, the request has no ID: the API makes one.
    await page.getByLabel('JSON Schema').fill('{"type": "object"}');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByRole('heading', { name: 'The schema is created.' })).toBeFocused();
    expect(posts(requests)[0]?.body).toEqual({ name: 'List', schema: { type: 'object' } });
  });

  test('the create form maps a 409 conflict to the ID and an invalid_schema error to the JSON field', async ({ page }) => {
    const requests = await open(page, '#/tenants/ten_01JACME/schemas/new', [
      {
        method: 'POST',
        path: /\/schemas$/,
        status: 409,
        body: problem(409, 'The state of the resource does not let the client do this operation.', 'conflict', {
          detail: 'a resource with the same unique value exists',
        }),
      },
    ]);
    await page.getByLabel('Name').fill('Default again');
    await page.getByLabel('Schema ID').fill('sch_default');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByLabel('Schema ID')).toBeFocused();
    await expect(page.getByText('This tenant has a schema with this ID. Type a different ID.')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('conflict');
    await expectNoAxeViolations(page);

    await page.unroute('**/admin/v1/**');
    await mockKeysApi(page, [
      {
        method: 'POST',
        path: /\/schemas$/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/schema', code: 'invalid_schema', detail: 'the schema is not a valid JSON Schema' }],
        }),
      },
    ]);
    await page.getByLabel('Schema ID').fill('sch_other');
    await page.getByLabel('JSON Schema').fill('{"type": 7}');
    await page.getByRole('button', { name: 'Create schema' }).click();
    await expect(page.getByLabel('JSON Schema')).toBeFocused();
    await expect(page.getByText('the schema is not a valid JSON Schema (invalid_schema)')).toBeVisible();
    expect(posts(requests)).toHaveLength(1);
  });

  test('a schema that does not exist shows the problem', async ({ page }) => {
    await open(page, '#/tenants/ten_01JACME/schemas/sch_missing');
    await expect(h1(page, 'Identity schema')).toBeVisible();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the schema.');
    await expect(alert).toContainText('not_found');
    await expectNoAxeViolations(page);
  });
});

test.describe('signing keys', () => {
  test('the list shows the current, next and previous keys, and has the gates of a new screen', async ({ page }) => {
    await open(page, '#/tenants/ten_01JACME/keys');
    await expect(h1(page, 'Signing keys')).toBeVisible();
    await expect(page).toHaveTitle('Signing keys - OathID Admin');
    const rows = page.getByRole('table', { name: 'Signing keys' }).getByRole('row');
    await expect(rows).toHaveText([
      /Key ID\s*Algorithm\s*State\s*Created\s*Activated/,
      /kid_es_current\s*ES256\s*Current/,
      /kid_rs_current\s*RS256\s*Current/,
      /kid_es_next\s*ES256\s*Next.*—$/,
      /kid_rs_next\s*RS256\s*Next.*—$/,
      /kid_rs_previous\s*RS256\s*Previous/,
    ]);
    // The private keys are never in the page.
    await expect(page.getByText('public_jwk')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person rotates the keys with the keyboard only, after a confirmation that tells the effect', async ({ page }) => {
    const requests = await open(page, '#/tenants/ten_01JACME/keys');
    const rotate = page.getByRole('button', { name: 'Rotate keys' });
    await tabTo(page, rotate);
    await page.keyboard.press('Enter');

    const confirm = page.getByRole('group', { name: 'Rotate the signing keys of this tenant?' });
    await expect(confirm.getByText('Rotate the signing keys of this tenant?')).toBeFocused();
    await expect(confirm.getByRole('listitem')).toHaveText([
      'The next key becomes the current key. OathID signs new tokens with it.',
      'The current key becomes the previous key. Clients can verify the tokens that it signed until the next rotation.',
      'The previous key is retired. The JWKS does not publish it, thus clients cannot verify the tokens that it signed.',
      'OathID makes a new next key.',
    ]);
    expect(posts(requests)).toHaveLength(0);
    await expectNoAxeViolations(page);

    await pressTab(page);
    const confirmButton = confirm.getByRole('button', { name: 'Rotate the keys' });
    await expect(confirmButton).toBeFocused();
    await expect(confirmButton).toHaveAccessibleDescription(/The next key becomes the current key/);
    await page.keyboard.press('Enter');

    await expect(page.getByRole('status').filter({ hasText: 'The signing keys are rotated.' })).toBeVisible();
    await expect(rotate).toBeFocused();
    await expect(confirm).toHaveCount(0);
    const rows = page.getByRole('table', { name: 'Signing keys' }).getByRole('row');
    await expect(rows).toHaveText([
      /Key ID/,
      /kid_es_next\s*ES256\s*Current/,
      /kid_rs_next\s*RS256\s*Current/,
      /kid_es_rotated\s*ES256\s*Next/,
      /kid_rs_rotated\s*RS256\s*Next/,
      /kid_es_current\s*ES256\s*Previous/,
      /kid_rs_current\s*RS256\s*Previous/,
    ]);
    const post = posts(requests);
    expect(post).toHaveLength(1);
    expect(post[0]?.path).toBe('/tenants/ten_01JACME/keys/rotate');
    expect(post[0]?.headers['idempotency-key']).toMatch(UUID);
    expect(post[0]?.body).toBeUndefined();
    await expectNoAxeViolations(page);
  });

  test('Escape and "Cancel" close the confirmation with no request, and the focus goes back', async ({ page }) => {
    const requests = await open(page, '#/tenants/ten_01JACME/keys');
    const rotate = page.getByRole('button', { name: 'Rotate keys' });
    await tabTo(page, rotate);
    await page.keyboard.press('Enter');
    await expect(page.getByText('Rotate the signing keys of this tenant?')).toBeFocused();
    await expectKeyboardFocusVisible(page);
    await page.getByText('Rotate the signing keys of this tenant?').focus();
    await page.keyboard.press('Escape');
    await expect(rotate).toBeFocused();

    await page.keyboard.press('Enter');
    await pressTab(page);
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(rotate).toBeFocused();
    expect(posts(requests)).toHaveLength(0);
  });

  test('a refused rotation shows the problem in the confirmation, and the keys stay', async ({ page }) => {
    await open(page, '#/tenants/ten_01JACME/keys', [
      { method: 'POST', path: /\/keys\/rotate$/, status: 403, body: problem(403, 'The role of the API key does not permit this operation.', 'forbidden') },
    ]);
    await page.getByRole('button', { name: 'Rotate keys' }).click();
    const confirmButton = page.getByRole('button', { name: 'Rotate the keys' });
    await confirmButton.click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The keys are not rotated.');
    await expect(alert).toContainText('forbidden');
    await expect(alert).toContainText('trc_forbidden_7f3a');
    await expect(confirmButton).toBeVisible();
    await expect(confirmButton).not.toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('table', { name: 'Signing keys' }).getByRole('row')).toHaveCount(6);
    await expectNoAxeViolations(page);
  });
  test('without crypto.randomUUID (an insecure origin), the rotation shows an error and the confirmation stays usable', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(crypto, 'randomUUID', { value: undefined }));
    const requests = await open(page, '#/tenants/ten_01JACME/keys');
    await page.getByRole('button', { name: 'Rotate keys' }).click();
    const confirmButton = page.getByRole('button', { name: 'Rotate the keys' });
    await confirmButton.click();
    await expect(page.getByRole('alert')).toContainText('The keys are not rotated.');
    await expect(confirmButton).not.toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('button', { name: 'Cancel' })).not.toHaveAttribute('aria-disabled', 'true');
    expect(posts(requests)).toHaveLength(0);
  });
});

test.describe('API keys', () => {
  test('the list shows the role, the tenants and the status, with a revoke button for each active key', async ({ page }) => {
    await open(page, '#/api-keys');
    await expect(h1(page, 'API keys')).toBeVisible();
    await expect(page).toHaveTitle('API keys - OathID Admin');
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'API keys' })).toHaveAttribute('aria-current', 'page');
    const table = page.getByRole('table', { name: 'API keys' });
    // An owner key and a key with ["*"] show "All tenants", never "*" (oathid/sdk-node#120).
    // A key of a different role with an empty list has no tenant.
    await expect(table.getByRole('row')).toHaveText([
      /Name\s*ID\s*Role\s*Tenants\s*Created\s*Last used\s*Status\s*Actions/,
      /Bootstrap owner\s*key_01JOWNER\s*Owner\s*All tenants.*Active\s*Revoke$/,
      /Tenant admins\s*key_01JADMINS\s*Tenant admin\s*All tenants.*Active\s*Revoke$/,
      /Support desk\s*key_01JSUPPORT\s*Support agent\s*ten_01JACME\s*ten_01JGLOBEX.*Active\s*Revoke$/,
      /Old auditor\s*key_01JAUDIT\s*Auditor\s*No tenants.*Revoked on Nov 2, 2026/,
    ]);
    await expect(table).not.toContainText('*');
    await expect(table.getByRole('button')).toHaveCount(3);
    await expect(table.getByRole('button', { name: 'Revoke Support desk' })).toBeVisible();
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person creates a key for all tenants with the keyboard only: the key shows one time, and the app does not keep it', async ({ page }) => {
    await grantClipboardRead(page);
    const logs: string[] = [];
    page.on('console', (message) => logs.push(message.text()));
    const requests = await open(page, '#/api-keys');
    await tabTo(page, page.getByRole('link', { name: 'Create API key' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Create an API key')).toBeFocused();

    await pressTab(page);
    await expect(page.getByLabel('Name')).toBeFocused();
    await page.keyboard.type('Nightly export');
    // The default role is the role with the least access, and the default access is all tenants.
    await pressTab(page);
    await expect(page.getByLabel('Role')).toBeFocused();
    await expect(page.getByLabel('Role')).toHaveValue('auditor');
    await expect(page.getByLabel('Role')).toHaveAccessibleDescription('Auditor: read only.');
    await pressTab(page);
    await expect(page.getByLabel('Tenant access')).toHaveValue('all');
    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Create API key' })).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
    await expect(page.locator('#api-key-value')).toHaveText(NEW_KEY);
    await expect(page.getByText('Copy the API key now. The app does not show it again, and OathID keeps only a hash of it.')).toBeVisible();
    const post = posts(requests)[0];
    expect(post?.path).toBe('/api-keys');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    // All tenants: the value ["*"] of the contract (oathid/sdk-node#120). The new key shows "All tenants".
    expect(post?.body).toEqual({ name: 'Nightly export', role: 'auditor', tenant_ids: ['*'] });
    await expect(page.getByRole('definition').filter({ hasText: 'All tenants' })).toHaveCount(1);
    await expect(page.locator('main .properties')).not.toContainText('*');
    await expectNoAxeViolations(page);

    await pressTab(page);
    await expect(page.getByRole('button', { name: 'Copy key' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The key is copied.' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(NEW_KEY);

    // The key is not in the storage, the URL, the history state or a log.
    const kept = await page.evaluate(() => {
      const values: string[] = [location.href, JSON.stringify(history.state)];
      for (const store of [sessionStorage, localStorage]) {
        for (let i = 0; i < store.length; i++) values.push(`${store.key(i)}=${store.getItem(store.key(i)!)}`);
      }
      return values;
    });
    expect(kept.filter((v) => v.includes(NEW_KEY))).toEqual([]);
    expect(kept).toContain(`${STORAGE_KEY}=${API_KEY}`);
    expect(logs.filter((l) => l.includes(NEW_KEY))).toEqual([]);

    await pressTab(page);
    await expect(page.getByRole('link', { name: 'Go to the API keys' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(h1(page, 'API keys')).toBeFocused();
    await expect(page.getByRole('row', { name: /Nightly export/ })).toContainText('Auditor');
    await expect(page.getByText(NEW_KEY)).toHaveCount(0);

    // Back in the history: the form is empty, and the key does not show again.
    await page.goBack();
    await expect(h1(page, 'Create an API key')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveValue('');
    await expect(page.getByText(NEW_KEY)).toHaveCount(0);
  });

  test('a person creates a key for selected tenants with the keyboard only, and the body has the tenant IDs', async ({ page }) => {
    const requests = await open(page, '#/api-keys/new');
    await tabTo(page, page.getByLabel('Name'));
    await page.keyboard.type('Acme support');
    await pressTab(page);
    await expect(page.getByLabel('Role')).toBeFocused();
    await page.keyboard.type('Support');
    await expect(page.getByLabel('Role')).toHaveValue('support_agent');
    await pressTab(page);
    await expect(page.getByLabel('Tenant access')).toBeFocused();
    await page.keyboard.type('Selected');
    await expect(page.getByLabel('Tenant access')).toHaveValue('selected');

    const tenantsGroup = page.getByRole('group', { name: 'Tenants (required)' });
    for (const name of ['Acme Corp ten_01JACME', 'Globex ten_01JGLOBEX']) {
      const checkbox = tenantsGroup.getByRole('checkbox', { name });
      await tabTo(page, checkbox);
      await page.keyboard.press('Space');
      await expect(checkbox).toBeChecked();
    }
    await expectKeyboardFocusVisible(page);
    await tabTo(page, page.getByRole('button', { name: 'Create API key' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
    expect(posts(requests)).toHaveLength(1);
    expect(posts(requests)[0]?.body).toEqual({ name: 'Acme support', role: 'support_agent', tenant_ids: [TENANT_ID, 'ten_01JGLOBEX'] });
    await expect(page.getByRole('definition').filter({ hasText: TENANT_ID })).toContainText('ten_01JGLOBEX');
    await expectNoAxeViolations(page);
  });

  // The field errors of the API on tenant_ids (admin.yaml, ApiKeyCreate, server release 0.33.1). Each
  // error shows on a field that the form shows: the tenant access for all tenants, else the checkboxes.
  const tenantErrors = [
    {
      code: 'required',
      detail: 'give at least one tenant, or ["*"] for all tenants',
      access: 'all',
      field: '#access',
      text: 'Select one or more tenants, or select all tenants.',
    },
    {
      code: 'not_permitted',
      detail: '"*" gives all tenants: it must be the only item',
      access: 'selected',
      field: '#tenant_ids',
      text: 'All tenants cannot be together with a tenant ID. Select all tenants, or select one or more tenants.',
    },
  ];
  for (const error of tenantErrors) {
    test(`the create form shows the field error ${error.code} of the API on tenant_ids`, async ({ page }) => {
      const requests = await open(page, '#/api-keys/new', [
        {
          method: 'POST',
          path: /^\/api-keys$/,
          status: 400,
          body: problem(400, 'The request is not valid.', 'validation_failed', {
            errors: [{ pointer: '/tenant_ids', code: error.code, detail: error.detail }],
          }),
        },
      ]);
      await page.getByLabel('Name').fill('Refused key');
      await page.getByLabel('Role').selectOption('tenant_admin');
      await page.getByLabel('Tenant access').selectOption(error.access);
      if (error.access === 'selected') await page.getByRole('checkbox', { name: /Acme Corp/ }).check();
      await page.getByRole('button', { name: 'Create API key' }).click();

      const field = page.locator(error.field);
      await expect(field).toBeFocused();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator(`${error.field}-error`)).toHaveText(`Error: ${error.text}`);
      await expect(page.getByRole('alert')).toContainText('validation_failed');
      await expect(page.getByRole('heading', { name: 'The API key is created.' })).toHaveCount(0);
      expect(posts(requests)).toHaveLength(1);
      await expectNoAxeViolations(page);
    });
  }

  test('a key for selected tenants sends the tenant IDs, and an owner key sends no tenants', async ({ page }) => {
    const requests = await open(page, '#/api-keys/new');
    await page.getByLabel('Name').fill('Acme support');
    await page.getByLabel('Role').selectOption('support_agent');
    await expect(page.getByLabel('Role')).toHaveAccessibleDescription(/^Support agent: read identities/);
    await page.getByLabel('Tenant access').selectOption('selected');
    const tenantsGroup = page.getByRole('group', { name: 'Tenants (required)' });
    await expect(tenantsGroup.getByRole('checkbox')).toHaveCount(2);
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await page.getByRole('button', { name: 'Create API key' }).click();
    const first = tenantsGroup.getByRole('checkbox', { name: 'Acme Corp ten_01JACME' });
    await expect(first).toBeFocused();
    await expect(first).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Select one or more tenants, or select all tenants.')).toBeVisible();
    expect(posts(requests)).toHaveLength(0);
    await expectNoAxeViolations(page);

    await first.check();
    await page.getByRole('button', { name: 'Create API key' }).click();
    await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
    expect(posts(requests)[0]?.body).toEqual({ name: 'Acme support', role: 'support_agent', tenant_ids: [TENANT_ID] });
    await expect(page.getByRole('definition').filter({ hasText: 'ten_01JACME' })).toBeVisible();

    await page.getByRole('button', { name: 'Create another API key' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveValue('');
    await expect(page.locator('#api-key-value')).toHaveCount(0);
    await page.getByLabel('Name').fill('Second owner');
    await page.getByLabel('Role').selectOption('owner');
    await expect(page.getByLabel('Tenant access')).toHaveCount(0);
    await page.getByRole('button', { name: 'Create API key' }).click();
    await expect(page.getByRole('heading', { name: 'The API key is created.' })).toBeFocused();
    expect(posts(requests)[1]?.body).toEqual({ name: 'Second owner', role: 'owner' });
    expect(posts(requests)[1]?.headers['idempotency-key']).not.toBe(posts(requests)[0]?.headers['idempotency-key']);
  });

  test('the create form maps a tenant that does not exist to the tenants field', async ({ page }) => {
    await open(page, '#/api-keys/new', [
      {
        method: 'POST',
        path: /^\/api-keys$/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/tenant_ids/0', code: 'not_found', detail: 'the tenant does not exist' }],
        }),
      },
    ]);
    await page.getByLabel('Name').fill('Deleted tenant');
    await page.getByLabel('Tenant access').selectOption('selected');
    await page.getByRole('checkbox', { name: /Globex/ }).check();
    await page.getByRole('button', { name: 'Create API key' }).click();
    await expect(page.getByText('the tenant does not exist (not_found)')).toBeVisible();
    await expect(page.locator('#tenant_ids')).toBeFocused();
    await expect(page.getByRole('alert')).toContainText('validation_failed');
    await expectNoAxeViolations(page);
  });

  test('a person revokes a key with the keyboard only, after a confirmation that names the key', async ({ page }) => {
    const requests = await open(page, '#/api-keys');
    await tabTo(page, page.getByRole('button', { name: 'Revoke Support desk' }));
    await page.keyboard.press('Enter');

    const confirm = page.getByRole('group', { name: 'Revoke this API key?' });
    await expect(confirm.getByText('Revoke this API key?')).toBeFocused();
    await expect(confirm.getByRole('definition')).toHaveText(['Support desk', 'key_01JSUPPORT', 'Support agent']);
    await expect(confirm).toContainText('cannot use the Admin API after the revocation. You cannot undo a revocation.');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
    await confirm.getByText('Revoke this API key?').focus();

    await pressTab(page);
    await expect(confirm.getByRole('button', { name: 'Revoke the key' })).toBeFocused();
    await page.keyboard.press('Enter');

    const message = page.getByRole('status').filter({ hasText: 'The API key Support desk is revoked.' });
    await expect(message).toBeFocused();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Support desk/ })).toContainText('Revoked on');
    await expect(page.getByRole('button', { name: 'Revoke Support desk' })).toHaveCount(0);
    const deletes = requests.filter((r) => r.method === 'DELETE');
    expect(deletes.map((r) => r.path)).toEqual(['/api-keys/key_01JSUPPORT']);
    expect(deletes[0]?.headers['authorization']).toBe(`Bearer ${API_KEY}`);
    await expectNoAxeViolations(page);
  });

  test('a refused revocation shows the problem, and Escape gives the focus back to the revoke button', async ({ page }) => {
    await open(page, '#/api-keys', [
      {
        method: 'DELETE',
        path: /^\/api-keys\/key_01JOWNER$/,
        status: 409,
        body: problem(409, 'The state of the resource does not let the client do this operation.', 'conflict', {
          detail: 'an API key cannot revoke itself',
        }),
      },
    ]);
    const revoke = page.getByRole('button', { name: 'Revoke Bootstrap owner' });
    await tabTo(page, revoke);
    await page.keyboard.press('Enter');
    await pressTab(page);
    const confirmButton = page.getByRole('button', { name: 'Revoke the key' });
    await expect(confirmButton).toBeFocused();
    await page.keyboard.press('Enter');
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The API key is not revoked.');
    await expect(alert).toContainText('an API key cannot revoke itself');
    await expect(alert).toContainText('conflict');
    // The button keeps the focus during the request, thus Escape cancels the confirmation.
    await expect(confirmButton).toBeFocused();
    await expectNoAxeViolations(page);

    await page.keyboard.press('Escape');
    await expect(revoke).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('a key without the owner role gets the problem of the API on the list', async ({ page }) => {
    await open(page, '#/api-keys', [
      { path: /^\/api-keys$/, status: 403, body: problem(403, 'The role of the API key does not permit this operation.', 'forbidden') },
    ]);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Cannot load the API keys.');
    await expect(alert).toContainText('forbidden');
    await expectNoAxeViolations(page);
  });
});

test('the tenant overview links to the schemas and the signing keys', async ({ page }) => {
  await signIn(page);
  await mockKeysApi(page);
  await page.goto('/#/tenants/ten_01JACME');
  const links = page.getByRole('region', { name: 'Manage this tenant' }).getByRole('link');
  await expect(links.filter({ hasText: 'Schemas' })).toHaveAttribute('href', '#/tenants/ten_01JACME/schemas');
  await expect(links.filter({ hasText: 'Signing keys' })).toHaveAttribute('href', '#/tenants/ten_01JACME/keys');
});

// The gates of each new screen: axe-core in the light, dark and forced-colors modes and
// in ar-XB, en-XA, and ar-XB at 320 px. The selectors do not use texts, because the
// pseudo-locales change the texts.
const table = (page: Page) => expect(page.locator('main table').first()).toBeVisible();
describeScreenGates('admin key pages', [
  adminScreen('schemas list', '#/tenants/ten_01JACME/schemas', table),
  adminScreen('schema read page', '#/tenants/ten_01JACME/schemas/sch_customer', async (page) => {
    await expect(page.locator('main .json-tree')).toBeVisible();
    await page.locator('main .json-text summary').click();
  }),
  adminScreen('create schema form', '#/tenants/ten_01JACME/schemas/new', async (page) => {
    await expect(page.locator('main form')).toBeVisible();
  }),
  adminScreen('create schema form with errors', '#/tenants/ten_01JACME/schemas/new', async (page) => {
    await page.locator('#schema').fill('{');
    await page.locator('main form button[type="submit"]').click();
    await expect(page.locator('#schema-error')).toBeVisible();
  }),
  adminScreen('signing keys', '#/tenants/ten_01JACME/keys', table),
  adminScreen('rotation confirmation', '#/tenants/ten_01JACME/keys', async (page) => {
    await page.locator('section[aria-labelledby="rotate-heading"] button').click();
    await expect(page.locator('.confirm')).toBeVisible();
  }),
  adminScreen('API keys', '#/api-keys', table),
  adminScreen('revocation confirmation', '#/api-keys', async (page) => {
    await page.locator('#revoke-key_01JSUPPORT').click();
    await expect(page.locator('.confirm')).toBeVisible();
  }),
  adminScreen('create API key form', '#/api-keys/new', async (page) => {
    await page.locator('#role').selectOption('tenant_admin');
    await page.locator('#access').selectOption('selected');
    await expect(page.locator('#tenant_ids')).toBeVisible();
  }),
  adminScreen(
    'create API key form with a tenant error',
    '#/api-keys/new',
    async (page) => {
      await page.locator('#name').fill('Gate key');
      await page.locator('#role').selectOption('support_agent');
      await page.locator('main form button[type="submit"]').click();
      await expect(page.locator('#access-error')).toBeVisible();
    },
    [
      {
        method: 'POST',
        path: /^\/api-keys$/,
        status: 400,
        body: problem(400, 'The request is not valid.', 'validation_failed', {
          errors: [{ pointer: '/tenant_ids', code: 'required', detail: 'give at least one tenant' }],
        }),
      },
    ],
  ),
  adminScreen('new API key', '#/api-keys/new', async (page) => {
    await page.locator('#name').fill('Gate key');
    await page.locator('main form button[type="submit"]').click();
    await expect(page.locator('#api-key-value')).toBeVisible();
  }),
]);
