import { expect, test, type Page } from '@playwright/test';
import { replaceText, tabTo } from './admin-config-fixtures';
import {
  adminScreen,
  connectionFixtures,
  openPage,
  problem,
  requestsOf,
  tenantHash,
  TENANT,
  truncatedJob,
  UUID,
} from './admin-connections-fixtures';
import { expectKeyboardFocusVisible, expectNoAxeViolations } from './axe';
import { browserEngine, grantClipboardRead, pressTab } from './browsers';
import { describeScreenGates } from './screen-gates';

// The pages for connections and identity imports of the admin app (oathid/sdk-node#15).
// The tests mock the Admin API with page.route (admin-connections-fixtures.ts). The keyboard
// tests use pressTab, the arrow keys, Enter, Space and typed text only, no click().

const h1 = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
const CONNECTIONS = `/tenants/${TENANT}/connections`;
const GOOGLE = `${CONNECTIONS}/con_01JGOOGLE`;
const IMPORTS = `/tenants/${TENANT}/identity-imports`;
const CLIENT_SECRET = 'cs-7Hq2-secret-value-Zk9';
const NEW_SECRET = 'cs-rotated-Wm4p-value-8Xa';
const PRIVATE_KEY = '-----BEGIN PRIVATE KEY-----\nMIGTAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBHkwdwIBAQQg\n-----END PRIVATE KEY-----';
const NDJSON_FILE = [
  '{"traits":{"email":"ada@example.com"},"identifiers":[{"type":"email","value":"ada@example.com","verified":true}]}',
  '{"traits":{"email":"bob@example.com"},"identifiers":[{"type":"email","value":"bob@example.com","verified":true}]}',
].join('\n');

/**
 * Make sure that the page does not hold the secret. The check looks at the document, the
 * fields, the storage, the URL and the history state.
 */
async function expectNoSecret(page: Page, secret: string): Promise<void> {
  const found = await page.evaluate((value) => {
    const places: string[] = [document.documentElement.outerHTML, location.href, JSON.stringify(history.state)];
    for (const field of Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'))) places.push(field.value);
    for (const store of [sessionStorage, localStorage]) {
      for (let i = 0; i < store.length; i++) places.push(store.getItem(store.key(i)!) ?? '');
    }
    return places.filter((text) => text.includes(value)).length;
  }, secret);
  expect(found, 'places on the page with the secret').toBe(0);
}

test.describe('connections', () => {
  test('the list shows each connection with its provider, protocol and state', async ({ page }) => {
    await openPage(page, 'connections');
    await expect(h1(page, 'Connections')).toBeVisible();
    await expect(page).toHaveTitle('Connections - OathID Admin');
    const table = page.getByRole('table', { name: 'Connections' });
    await expect(table.getByRole('row')).toHaveText([
      /Name\s*Provider\s*Protocol\s*Enabled\s*Created/,
      /Google\s*Google\s*OpenID Connect\s*Yes/,
      /Apple\s*Apple\s*OpenID Connect\s*No/,
      /Acme staff SSO\s*Other provider\s*SAML 2.0\s*Yes/,
    ]);
    await expect(table.getByRole('link', { name: 'Acme staff SSO' })).toHaveAttribute('href', tenantHash('connections/con_01JSAML'));
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Connections' })).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person creates a connection with the keyboard only: the page shows the callback URL and never the secret', async ({ page }) => {
    await grantClipboardRead(page);
    const api = await openPage(page, 'connections');
    await tabTo(page, page.getByRole('link', { name: 'Create connection' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Create a connection')).toBeFocused();
    await expectKeyboardFocusVisible(page);

    // The provider is a group of radio buttons: the arrow keys select a preset.
    await tabTo(page, page.getByRole('radio', { name: 'Other provider' }));
    await expect(page.getByRole('radio', { name: 'Other provider' })).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Google' })).toBeChecked();
    await expect(page.getByRole('group', { name: 'Protocol' })).toHaveCount(0);
    await expect(page.getByLabel('Name')).toHaveValue('Google');
    await expect(page.getByLabel('Trust the verified email addresses of the provider')).toBeChecked();
    await expect(page.getByLabel('Enabled')).not.toBeChecked();

    await tabTo(page, page.getByLabel('Client ID'));
    await page.keyboard.type('1234-shop.apps.googleusercontent.com');
    await pressTab(page);
    await expect(page.getByLabel('Client secret')).toBeFocused();
    await expect(page.getByLabel('Client secret')).toHaveAttribute('type', 'password');
    await page.keyboard.type(CLIENT_SECRET);
    await tabTo(page, page.getByRole('button', { name: 'Create connection' }));
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: 'The connection is created.' })).toBeFocused();
    const [post] = requestsOf(api, 'POST', CONNECTIONS);
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    expect(post?.body).toEqual({
      type: 'oidc',
      preset: 'google',
      name: 'Google',
      enabled: false,
      button: true,
      trust_email_verified: true,
      client_id: '1234-shop.apps.googleusercontent.com',
      client_secret: CLIENT_SECRET,
    });
    const callback = 'https://id.acme.example.com/v1/connections/con_01JNEW1/callback';
    await expect(page.locator('#callback-url')).toHaveText(callback);
    await expectNoSecret(page, CLIENT_SECRET);
    await expectNoAxeViolations(page);

    await tabTo(page, page.getByRole('button', { name: 'Copy callback URL' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The callback URL is copied.' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(callback);

    await tabTo(page, page.getByRole('link', { name: 'Open the connection' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Google')).toBeFocused();
    await expect(page.locator('.properties').first()).toContainText(/Client secret\s*Set/);
    await expect(page.getByLabel('New client secret')).toHaveValue('');
    await expect(page.getByLabel('New client secret')).toHaveAccessibleDescription(/^A client secret is set\./);
    await expectNoSecret(page, CLIENT_SECRET);
  });

  test('a person updates a connection with the keyboard only: no new secret, then a new secret', async ({ page }) => {
    const api = await openPage(page, 'connections/con_01JGOOGLE');
    await expect(h1(page, 'Google')).toBeVisible();
    await expect(page.locator('#callback-url')).toHaveText('https://id.acme.example.com/v1/connections/con_01JGOOGLE/callback');
    await expect(page.getByLabel('Issuer')).toHaveValue('https://accounts.google.com');
    await expect(page.getByLabel('Trait map')).toHaveValue('email=email\nname=name');
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);

    await tabTo(page, page.getByLabel('Name'));
    await replaceText(page, 'Google Workspace');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    const [first] = requestsOf(api, 'PATCH', GOOGLE);
    expect(first?.headers['if-match']).toBe('"v1"');
    expect(first?.headers['content-type']).toBe('application/merge-patch+json');
    // An update without a new value does not send the member: the server keeps the stored secret.
    expect(first?.body).toEqual({ name: 'Google Workspace' });

    await tabTo(page, page.getByLabel('New client secret'));
    await page.keyboard.type(NEW_SECRET);
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    const second = requestsOf(api, 'PATCH', GOOGLE)[1];
    expect(second?.headers['if-match']).toBe('"v2"');
    expect(second?.body).toEqual({ client_secret: NEW_SECRET });
    // After the save, the field is empty, and the page shows only that a secret is set.
    await expect(page.getByLabel('New client secret')).toHaveValue('');
    await expect(page.locator('.properties').first()).toContainText(/Client secret\s*Set/);
    await expectNoSecret(page, NEW_SECRET);
  });

  test('the page never shows a secret, also if the server sends one by mistake', async ({ page }) => {
    const leaked = 'leaked-secret-9f3c-value';
    await openPage(page, 'connections/con_01JAPPLE', { leakSecret: leaked });
    await expect(h1(page, 'Apple')).toBeVisible();
    await expect(page.locator('.properties').first()).toContainText(/Client secret\s*Not set/);
    await expect(page.locator('.properties').first()).toContainText(/Private key\s*Set/);
    await expect(page.getByLabel('New private key')).toHaveAccessibleDescription(/^A private key is set\./);
    await expect(page.getByLabel('New client secret')).toHaveCount(0);
    await expectNoSecret(page, leaked);

    await page.goto(`/${tenantHash('connections')}`);
    await expect(page.getByRole('table', { name: 'Connections' })).toBeVisible();
    await expectNoSecret(page, leaked);
  });

  test('a new Apple connection sends the private key one time, and the read shows only that it is set', async ({ page }) => {
    const api = await openPage(page, 'connections/new');
    await page.getByRole('radio', { name: 'Apple' }).check();
    await expect(page.getByLabel('Client secret')).toHaveCount(0);
    await page.getByLabel('Client ID').fill('com.shop.web');
    await page.getByLabel('Team ID').fill('SHOP123456');
    await page.getByLabel('Key ID').fill('KEY1112223');
    await page.getByLabel('Private key').fill(PRIVATE_KEY);
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'The connection is created.' })).toBeFocused();
    expect(requestsOf(api, 'POST', CONNECTIONS)[0]?.body).toEqual({
      type: 'oidc',
      preset: 'apple',
      name: 'Apple',
      enabled: false,
      button: true,
      trust_email_verified: true,
      client_id: 'com.shop.web',
      apple: { team_id: 'SHOP123456', key_id: 'KEY1112223', private_key: PRIVATE_KEY },
    });
    await expectNoSecret(page, 'MIGTAgEAMBMGByqGSM49');
    await page.getByRole('link', { name: 'Open the connection' }).press('Enter');
    await expect(page.locator('.properties').first()).toContainText(/Private key\s*Set/);
    await expect(page.getByLabel('New private key')).toHaveValue('');
  });

  test('a SAML connection shows the metadata URL of OathID, and changes its metadata source to XML', async ({ page }) => {
    const api = await openPage(page, 'connections/con_01JSAML');
    await expect(page.locator('#saml-metadata-url')).toHaveText('https://id.acme.example.com/v1/connections/con_01JSAML/saml/metadata');
    await expect(page.getByRole('button', { name: 'Copy metadata URL' })).toBeVisible();
    await expect(page.getByLabel('Client ID')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Metadata URL' })).toHaveValue('https://sso.acme.example.com/metadata');
    // A member that the app does not know shows in "Other fields".
    await expect(page.getByRole('region', { name: 'Other fields' })).toContainText('"sort_order": 3');

    await tabTo(page, page.getByRole('radio', { name: 'Metadata URL' }));
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: 'Metadata XML document' })).toBeChecked();
    await tabTo(page, page.getByRole('textbox', { name: 'Metadata XML document' }));
    await page.keyboard.type('<EntityDescriptor entityID="https://sso.acme.example.com"/>');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    expect(requestsOf(api, 'PATCH', `${CONNECTIONS}/con_01JSAML`)[0]?.body).toEqual({
      saml: { idp_metadata_url: null, idp_metadata_xml: '<EntityDescriptor entityID="https://sso.acme.example.com"/>' },
    });
  });

  test('the create form checks the values, and puts each field error of the API on its field or in the problem', async ({ page }) => {
    const api = await openPage(page, 'connections/new', {
      overrides: [
        {
          method: 'POST',
          path: /connections$/,
          status: 400,
          times: 1,
          body: problem(400, 'The request is not valid.', 'validation_failed', {
            errors: [
              { pointer: '/client_secret', code: 'required' },
              { pointer: '/saml', code: 'not_permitted', detail: 'only a connection of the type saml has this member' },
            ],
          }),
        },
      ],
    });
    await page.getByLabel('Issuer').fill('http://idp.example.com');
    await page.getByLabel('Trait map').fill('email');
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.locator('#name-error')).toHaveText('Error: Type a name.');
    await expect(page.locator('#issuer-error')).toHaveText('Error: Type a full URL that starts with https://.');
    await expect(page.locator('#mapping-error')).toHaveText('Error: Line 1: use the form trait=claim.');
    await expect(page.getByLabel('Issuer')).toHaveAttribute('aria-describedby', 'issuer-hint issuer-error');
    expect(requestsOf(api, 'POST', CONNECTIONS)).toHaveLength(0);
    await expectNoAxeViolations(page);

    await page.getByLabel('Name').fill('Partner IdP');
    await page.getByLabel('Issuer').fill('https://idp.partner.example.com');
    await page.getByLabel('Trait map').fill('email=mail');
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.getByLabel('Client secret')).toBeFocused();
    await expect(page.locator('#client_secret-error')).toHaveText('Error: Type a value.');
    // The form has no SAML field for an OIDC connection: the error shows in the problem.
    await expect(page.locator('#form-error')).toContainText('/saml: only a connection of the type saml has this member (not_permitted)');
    await expectNoAxeViolations(page);
  });

  test('a person adds an email domain with the keyboard only, and a domain of a different connection shows the 409 problem on the field', async ({ page }) => {
    const api = await openPage(page, 'connections/con_01JSAML', {
      overrides: [{ method: 'PATCH', path: /con_01JSAML$/, status: 409, times: 1, body: problem(409, 'The domain belongs to a different connection.', 'conflict') }],
    });
    const domains = page.getByLabel('Email domains');
    await expect(domains).toHaveValue('acme.example.com');
    await expect(page.getByLabel('Show a button on the sign-in screen')).not.toBeChecked();

    await tabTo(page, domains);
    await replaceText(page, 'acme.example.com\nShop.Example.com');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(domains).toBeFocused();
    await expect(page.locator('#domains-error')).toHaveText(
      'Error: A different connection of the tenant has one of these domains. A domain belongs to one connection only.',
    );
    await expect(page.locator('#form-error')).toContainText('409');
    await expect(page.locator('#form-error')).toContainText('conflict');
    await expectNoAxeViolations(page);
    const [refused] = requestsOf(api, 'PATCH', `${CONNECTIONS}/con_01JSAML`);
    expect(refused?.body).toEqual({ domains: ['acme.example.com', 'shop.example.com'] });

    // The person removes the domain of the other connection, and saves again.
    await tabTo(page, domains);
    await replaceText(page, 'acme.example.com');
    await tabTo(page, page.getByRole('button', { name: 'Save changes' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'The changes are saved.' })).toBeVisible();
    expect(requestsOf(api, 'PATCH', `${CONNECTIONS}/con_01JSAML`)[1]?.body).toEqual({});
  });

  test('a connection without a button needs an email domain', async ({ page }) => {
    const api = await openPage(page, 'connections/new');
    await page.getByRole('radio', { name: 'Google' }).check();
    await page.getByLabel('Show a button on the sign-in screen').uncheck();
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.getByLabel('Show a button on the sign-in screen')).toBeFocused();
    await expect(page.locator('#button-error')).toHaveText('Error: Show a button, or type one or more email domains.');
    await page.getByLabel('Email domains').fill('ada@example.com');
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.locator('#domains-error')).toHaveText('Error: Line 1: type a domain without @ and without spaces, for example example.com.');
    expect(requestsOf(api, 'POST', CONNECTIONS)).toHaveLength(0);
    await page.getByLabel('Email domains').fill('Example.com');
    await page.getByRole('button', { name: 'Create connection' }).press('Enter');
    await expect(page.getByRole('heading', { name: 'The connection is created.' })).toBeFocused();
    expect(requestsOf(api, 'POST', CONNECTIONS)[0]?.body).toMatchObject({ button: false, domains: ['example.com'] });
  });

  test('a 412 response keeps the input, and the reload action loads the current version', async ({ page }) => {
    const api = await openPage(page, 'connections/con_01JGOOGLE');
    api.changeBehind('con_01JGOOGLE', { enabled: false });
    await page.getByLabel('Name').fill('Mine');
    await page.getByRole('button', { name: 'Save changes' }).press('Enter');
    await expect(page.getByRole('alert')).toBeFocused();
    await expect(page.getByLabel('Name')).toHaveValue('Mine');
    await page.getByRole('button', { name: 'Reload the current version' }).press('Enter');
    await expect(page.getByLabel('Enabled')).not.toBeChecked();
    await expect(page.getByLabel('Name')).toHaveValue('Google');
  });

  test('a person deletes a connection with the keyboard only', async ({ page }) => {
    const api = await openPage(page, 'connections/con_01JGOOGLE');
    await tabTo(page, page.getByRole('button', { name: 'Delete connection' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Delete the connection Google? You cannot undo the delete.')).toBeFocused();
    await pressTab(page);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'The connection is deleted.' })).toBeFocused();
    expect(requestsOf(api, 'DELETE', GOOGLE)).toHaveLength(1);
    expect(api.connection('con_01JGOOGLE')).toBeUndefined();
  });
});

test.describe('identity imports', () => {
  test('the list shows each job with its state and counts', async ({ page }) => {
    await openPage(page, 'identity-imports');
    await expect(h1(page, 'Identity imports')).toBeVisible();
    const table = page.getByRole('table', { name: 'Identity import jobs' });
    await expect(table.getByRole('row', { name: /imp_01JDONE/ })).toContainText(/Completed\s*1,200\s*1,180\s*2\s*18/);
    await expect(table.getByRole('row', { name: /imp_01JRUNNING/ })).toContainText('Running');
    await expect(table.getByRole('link', { name: 'imp_01JDONE' })).toHaveAttribute('href', tenantHash('identity-imports/imp_01JDONE'));
    await expectNoAxeViolations(page);
    await expectKeyboardFocusVisible(page);
  });

  test('a person uploads a file with the keyboard only: the job page reads the job until it is completed', async ({ page }) => {
    await page.clock.install();
    const api = await openPage(page, 'identity-imports', {
      importSequence: [
        { state: 'queued' },
        { state: 'running', total: 2, passed: 1 },
        {
          state: 'completed',
          total: 2,
          passed: 1,
          failed: 1,
          errors: [{ line: 2, code: 'identifier_taken', field: '/identifiers/0/value' }],
          completed_at: '2026-12-14T10:01:00Z',
        },
      ],
    });
    await tabTo(page, page.getByRole('link', { name: 'Start an import' }));
    await page.keyboard.press('Enter');
    await expect(h1(page, 'Start an identity import')).toBeFocused();
    await expect(page.getByLabel('NDJSON file')).toHaveAccessibleDescription('The maximum size of the file is 100 MiB.');
    await expectKeyboardFocusVisible(page);

    await tabTo(page, page.getByLabel('NDJSON file'));
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press('Space');
    await (await chooser).setFiles({ name: 'people.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from(NDJSON_FILE) });
    await tabTo(page, page.getByRole('button', { name: 'Upload and start' }));
    await page.keyboard.press('Enter');

    await expect(h1(page, 'Identity import imp_01JNEW1')).toBeFocused();
    const [post] = requestsOf(api, 'POST', IMPORTS);
    expect(post?.headers['content-type']).toBe('application/x-ndjson');
    expect(post?.headers['idempotency-key']).toMatch(UUID);
    // The WebKit of Playwright does not give the body of a file upload to page.route. Chromium and Firefox do.
    if (browserEngine(page) !== 'webkit') expect(post?.text).toBe(NDJSON_FILE);
    const state = page.locator('.properties').first();
    await expect(state).toContainText(/State\s*In the queue/);
    await expect(page.getByText('The page reads the job again every 5 seconds until the job is completed.')).toBeVisible();
    // The first read gives no announcement: the page shows the state.
    await expect(page.locator('.job-state')).toHaveText('');
    await expectNoAxeViolations(page);

    await page.clock.fastForward(5000);
    await expect(state).toContainText(/State\s*Running/);
    await expect(page.getByRole('status').filter({ hasText: 'The import is running.' })).toBeVisible();
    await page.clock.fastForward(5000);
    await expect(state).toContainText(/State\s*Completed/);
    await expect(page.getByRole('status').filter({ hasText: 'The import is completed.' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Errors by line' }).getByRole('row')).toHaveText([
      /Line\s*Code\s*Field/,
      /2\s*An identifier of the line belongs to a different identity\.\s*identifier_taken\s*\/identifiers\/0\/value/,
    ]);
    await expect(page.getByText('The page reads the job again')).toHaveCount(0);

    // The polling stops when the job is completed.
    const reads = requestsOf(api, 'GET', `${IMPORTS}/imp_01JNEW1`).length;
    expect(reads).toBe(3);
    await page.clock.fastForward(30_000);
    expect(requestsOf(api, 'GET', `${IMPORTS}/imp_01JNEW1`)).toHaveLength(reads);
    await expectNoAxeViolations(page);
  });

  test('the polling stops when the page closes', async ({ page }) => {
    await page.clock.install();
    const api = await openPage(page, 'identity-imports/imp_01JRUNNING');
    await expect(page.locator('.properties').first()).toContainText(/State\s*Running/);
    await page.clock.fastForward(5000);
    await expect.poll(() => requestsOf(api, 'GET', `${IMPORTS}/imp_01JRUNNING`).length).toBe(2);
    await page.getByRole('link', { name: 'Go to the list of import jobs' }).press('Enter');
    await expect(h1(page, 'Identity imports')).toBeFocused();
    await page.clock.fastForward(30_000);
    expect(requestsOf(api, 'GET', `${IMPORTS}/imp_01JRUNNING`)).toHaveLength(2);
  });

  test('a failed read during the polling shows the problem and an action that reads again', async ({ page }) => {
    await page.clock.install();
    const api = await openPage(page, 'identity-imports/imp_01JRUNNING');
    let fail = true;
    await page.route('**/admin/v1/tenants/*/identity-imports/imp_01JRUNNING', async (route) => {
      if (!fail) return route.fallback();
      fail = false;
      await route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify(problem(503, 'The service is not available.', 'unavailable')) });
    });
    await page.clock.fastForward(5000);
    await expect(page.getByRole('alert')).toContainText('Cannot read the current state of the job.');
    await expect(page.locator('.properties').first()).toContainText(/State\s*Running/);
    await page.clock.fastForward(30_000);
    expect(requestsOf(api, 'GET', `${IMPORTS}/imp_01JRUNNING`)).toHaveLength(1);
    await page.getByRole('button', { name: 'Read the job again' }).press('Enter');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(() => requestsOf(api, 'GET', `${IMPORTS}/imp_01JRUNNING`).length).toBe(2);
  });

  test('a job with more errors than the list shows the notice of errors_truncated, and no values of the file', async ({ page }) => {
    await openPage(page, 'identity-imports/imp_01JMANY', {
      overrides: [{ method: 'GET', path: /imp_01JMANY$/, status: 200, body: truncatedJob('imp_01JMANY') }],
    });
    await expect(page.locator('.properties').first()).toContainText(/Failed\s*150/);
    await expect(page.getByText('The job has more errors than this list. The list shows the first 100.')).toBeVisible();
    const rows = page.getByRole('table', { name: 'Errors by line' }).getByRole('row');
    await expect(rows).toHaveCount(101);
    await expect(rows.nth(1)).toHaveText(/2\s*validation_failed\s*\/traits\/email/);
    await expect(page.getByText('It does not show the values of the file.')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('the upload form checks the file, and shows the 413 problem of the server on the file field', async ({ page }) => {
    const api = await openPage(page, 'identity-imports/new', {
      overrides: [
        { method: 'POST', path: /identity-imports$/, status: 413, body: problem(413, 'The body is too large.', 'payload_too_large') },
      ],
    });
    await page.getByRole('button', { name: 'Upload and start' }).press('Enter');
    await expect(page.getByLabel('NDJSON file')).toBeFocused();
    await expect(page.locator('#file-error')).toHaveText('Error: Select a file.');
    await page.getByLabel('NDJSON file').setInputFiles({ name: 'empty.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from('') });
    await page.getByRole('button', { name: 'Upload and start' }).press('Enter');
    await expect(page.locator('#file-error')).toHaveText('Error: The file is empty. Select a different file.');
    expect(requestsOf(api, 'POST', IMPORTS)).toHaveLength(0);

    await page.getByLabel('NDJSON file').setInputFiles({ name: 'people.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from(NDJSON_FILE) });
    await page.getByRole('button', { name: 'Upload and start' }).press('Enter');
    await expect(page.getByLabel('NDJSON file')).toBeFocused();
    await expect(page.locator('#file-error')).toHaveText(
      'Error: The server refused the file because it is larger than 100 MiB. Split the file, and import each part.',
    );
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('The import did not start.');
    await expect(alert).toContainText('413');
    await expect(alert).toContainText('payload_too_large');
    expect(requestsOf(api, 'POST', IMPORTS)).toHaveLength(1);
    await expectNoAxeViolations(page);
  });
});

test('the tenant overview links to the connections and the identity imports', async ({ page }) => {
  await openPage(page, '');
  const manage = page.getByRole('region', { name: 'Manage this tenant' });
  await expect(manage.getByRole('link', { name: 'Connections' })).toHaveAttribute('href', tenantHash('connections'));
  await expect(manage.getByRole('link', { name: 'Identity imports' })).toHaveAttribute('href', tenantHash('identity-imports'));
});

// The actions of each role (oathid/sdk-node#16): the app shows only the actions that the role
// of the API key can do, from x-oathid-roles of openapi/admin.yaml. The mock refuses each
// request that the role cannot do, and each test makes sure that the app sent none.
test.describe('the actions of each role', () => {
  for (const role of ['owner', 'tenant_admin', 'auditor'] as const) {
    const change = role !== 'auditor';
    test(`${role}: the pages show only the permitted actions, and send no refused request`, async ({ page }) => {
      const leaked = 'leaked-secret-of-a-read-only-view';
      const api = await openPage(page, 'connections', { role, leakSecret: leaked });
      const main = page.locator('main');
      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Connections' })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Identity imports' })).toBeVisible();
      await expect(main.getByRole('link', { name: 'Google' })).toBeVisible();
      await expect(main.getByRole('link', { name: 'Create connection' })).toHaveCount(change ? 1 : 0);

      await page.goto(`/${tenantHash('connections/con_01JAPPLE')}`);
      await expect(h1(page, 'Apple')).toBeVisible();
      await expect(page.locator('#callback-url')).toBeVisible();
      await expect(main.getByRole('heading', { name: 'Edit the connection' })).toHaveCount(change ? 1 : 0);
      await expect(main.getByRole('button', { name: 'Save changes' })).toHaveCount(change ? 1 : 0);
      await expect(main.getByRole('heading', { name: 'Current values' })).toHaveCount(change ? 0 : 1);
      await expect(main.getByRole('button', { name: 'Delete connection' })).toHaveCount(change ? 1 : 0);
      // The view of the current values never shows a secret.
      await expectNoSecret(page, leaked);

      await page.goto(`/${tenantHash('identity-imports')}`);
      await expect(main.getByRole('link', { name: 'imp_01JDONE' })).toBeVisible();
      await expect(main.getByRole('link', { name: 'Start an import' })).toHaveCount(change ? 1 : 0);
      await page.goto(`/${tenantHash('identity-imports/imp_01JDONE')}`);
      await expect(main.getByRole('table', { name: 'Errors by line' })).toBeVisible();
      await expect(main.getByRole('link', { name: 'Start another import' })).toHaveCount(change ? 1 : 0);
      await expectNoAxeViolations(page);
      expect(api.refused, 'requests that the role cannot do').toEqual([]);
    });
  }

  test('auditor: the create and upload pages show a page without access', async ({ page }) => {
    const api = await openPage(page, 'connections/new', { role: 'auditor' });
    await expect(h1(page, 'No access to this page')).toBeVisible();
    await page.goto(`/${tenantHash('identity-imports/new')}`);
    await expect(h1(page, 'No access to this page')).toBeVisible();
    expect(api.refused, 'requests that the role cannot do').toEqual([]);
  });

  test('support_agent: the navigation has no connections and no imports, and each page shows a page without access', async ({ page }) => {
    const api = await openPage(page, 'identities', { role: 'support_agent', overrides: [{ method: 'GET', path: /identities$/, status: 200, body: { data: [], next_cursor: null } }] });
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Identities' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Connections' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Identity imports' })).toHaveCount(0);
    for (const path of ['connections', 'connections/new', 'connections/con_01JGOOGLE', 'identity-imports', 'identity-imports/new', 'identity-imports/imp_01JDONE']) {
      await page.goto(`/${tenantHash(path)}`);
      await expect(h1(page, 'No access to this page'), path).toBeVisible();
    }
    expect(api.refused, 'requests that the role cannot do').toEqual([]);
  });
});

// The gates of each new screen (screen-gates.ts). axe-core runs in the light, dark and
// forced-colors modes and in ar-XB. The layout is right to left without overflow, also at
// 320 px. en-XA transforms each text.
const visible = (selector: string) => async (page: Page) => {
  await expect(page.locator(selector).first()).toBeVisible();
};

describeScreenGates('admin pages for connections and identity imports', [
  adminScreen('connections', 'connections', visible('main table')),
  adminScreen('create connection', 'connections/new', visible('main #preset')),
  adminScreen('create Apple connection', 'connections/new', async (page) => {
    await page.locator('#preset-apple').check();
    await expect(page.locator('#apple_private_key')).toBeVisible();
  }),
  adminScreen('create SAML connection', 'connections/new', async (page) => {
    await page.locator('#type-saml').check();
    await expect(page.locator('#saml_idp_metadata_url')).toBeVisible();
  }),
  adminScreen('create connection with errors', 'connections/new', async (page) => {
    await page.locator('#issuer').fill('http://idp.example.com');
    await page.locator('#issuer').press('Enter');
    await expect(page.locator('#name-error')).toBeVisible();
  }),
  adminScreen('connection created', 'connections/new', async (page) => {
    await page.locator('#preset-google').check();
    await page.locator('#name').press('Enter');
    await expect(page.locator('#callback-url')).toBeVisible();
  }),
  adminScreen('connection', 'connections/con_01JGOOGLE', visible('main #callback-url')),
  adminScreen('Apple connection', 'connections/con_01JAPPLE', visible('main #apple_private_key')),
  adminScreen('SAML connection', 'connections/con_01JSAML', visible('main #saml-metadata-url')),
  adminScreen(
    'connection update conflict',
    'connections/con_01JGOOGLE',
    async (page) => {
      await page.locator('#name').press('Enter');
      await expect(page.locator('#conflict-alert')).toBeVisible();
    },
    { overrides: [{ method: 'PATCH', path: /connections/, status: 412, body: problem(412, 'The resource changed.', 'precondition_failed') }] },
  ),
  adminScreen(
    'connection with a domain of a different connection',
    'connections/con_01JSAML',
    async (page) => {
      await page.locator('#name').press('Enter');
      await expect(page.locator('#domains-error')).toBeVisible();
    },
    { overrides: [{ method: 'PATCH', path: /connections/, status: 409, body: problem(409, 'The domain belongs to a different connection.', 'conflict') }] },
  ),
  adminScreen('connection delete question', 'connections/con_01JGOOGLE', async (page) => {
    await page.locator('#connection-delete-heading ~ button').press('Enter');
    await expect(page.locator('#connection-delete-question')).toBeFocused();
  }),
  adminScreen('identity imports', 'identity-imports', visible('main table')),
  adminScreen('start identity import', 'identity-imports/new', visible('main #file')),
  adminScreen(
    'identity import refused for size',
    'identity-imports/new',
    async (page) => {
      await page.locator('#file').setInputFiles({ name: 'people.ndjson', mimeType: 'application/x-ndjson', buffer: Buffer.from(NDJSON_FILE) });
      await page.locator('main button[type="submit"]').press('Enter');
      await expect(page.locator('#file-error')).toBeVisible();
    },
    { overrides: [{ method: 'POST', path: /identity-imports$/, status: 413, body: problem(413, 'The body is too large.', 'payload_too_large') }] },
  ),
  adminScreen('running identity import', 'identity-imports/imp_01JRUNNING', visible('main .notice')),
  adminScreen('identity import with truncated errors', 'identity-imports/imp_01JMANY', visible('main #import-errors-truncated'), {
    overrides: [{ method: 'GET', path: /imp_01JMANY$/, status: 200, body: truncatedJob('imp_01JMANY') }],
  }),
]);

// The fixtures follow the contract. A change of the fixtures must keep the secrets out.
test('the connection fixtures have no secret', () => {
  for (const connection of connectionFixtures()) {
    expect(connection).not.toHaveProperty('client_secret');
    expect((connection.apple as Record<string, unknown> | undefined) ?? {}).not.toHaveProperty('private_key');
  }
});
