import { expect, test } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireServerFeatures } from '../support/capabilities';
import { env } from '../support/env';

// Gate: the SMS codes (oathid/sdk-node#11, Preview 3). The SMS codes are a server feature
// of Preview 3 (oathid/oathid#33). The gate skips if the server of the stack does not have
// them (support/capabilities.ts).
//
// The server accepts the method sms_code in a flow definition only if the identity schema
// of the definition has a phone identifier trait. The default schema has an email
// identifier only. Thus the test makes a schema with an email identifier and a phone
// identifier, and sets it as the schema_id of the flow definition sign_in. It also lets the
// tenant send an SMS to the region GB, and adds the method sms_code to sign_in. Then the
// identifier field takes an email address or a phone number. A phone number of a different
// region gets the error of the server.
//
// At the end, the test restores the flow definition and the tenant. The Admin API cannot
// delete a schema. Thus each test makes a new schema: the server gives it a new ID, and
// its name has the run ID and the browser. The schema stays in the dev tenant, but no flow
// definition uses it after the test.
//
// The test stack has no SMS receiver. Its server runs in the dev role, thus a tenant
// without an SMS module uses sms.console: the server writes each SMS to its log. The test
// sends no SMS, because the region check of the server occurs before the send. The test
// of the code step waits for a receiver in the stack (oathid/oathid#191).

test.beforeAll(() => requireServerFeatures('sms_code'));

interface Tenant {
  settings?: { sms_countries?: string[] };
}

interface FlowDefinition {
  methods: string[];
  schema_id?: string;
  [member: string]: unknown;
}

/** A flow definition without schema_id uses the default schema of the tenant. */
const DEFAULT_SCHEMA_ID = 'sch_default';

/** The traits of the gate: an email address and a phone number. Each is an identifier. */
const PHONE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  properties: {
    email: { type: 'string', format: 'email', maxLength: 320, 'x-oathid': { identifier: 'email', verifiable: true } },
    phone: { type: 'string', 'x-oathid': { identifier: 'phone', verifiable: true } },
  },
  anyOf: [{ required: ['email'] }, { required: ['phone'] }],
  additionalProperties: false,
};

test('the identifier field takes a phone number, and a phone number of a different region gets an error, with the keyboard only', async ({ page, browserName }) => {
  const tenantPath = `/tenants/${await devTenantId()}`;
  const flowPath = `${tenantPath}/flow-definitions/sign_in`;
  const tenant = await admin<Tenant>(tenantPath);
  expect(tenant.status).toBe(200);
  const countries = tenant.body.settings?.sms_countries ?? [];
  const definition = await admin<FlowDefinition>(flowPath);
  expect(definition.status).toBe(200);
  const { type: _type, updated_at: _updated, ...original } = definition.body;
  const originalSchemaId = original.schema_id ?? DEFAULT_SCHEMA_ID;
  const schema = await admin<{ id: string }>(`${tenantPath}/schemas`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ name: `SMS gate ${env.runId} ${browserName}`, schema: PHONE_SCHEMA }),
  });
  expect(schema.status, `POST a schema with a phone identifier: ${JSON.stringify(schema.body)}`).toBe(201);

  try {
    const patch = await admin(tenantPath, {
      method: 'PATCH',
      headers: { 'If-Match': tenant.headers.get('etag') ?? '' },
      body: JSON.stringify({ settings: { sms_countries: ['GB'] } }),
    });
    expect(patch.status, `PATCH the tenant: ${JSON.stringify(patch.body)}`).toBe(200);
    const put = await admin(flowPath, {
      method: 'PUT',
      headers: { 'If-Match': definition.headers.get('etag') ?? '' },
      body: JSON.stringify({
        ...original,
        methods: [...original.methods.filter((m) => m !== 'sms_code'), 'sms_code'],
        schema_id: schema.body.id,
      }),
    });
    expect(put.status, `PUT sign_in with the method sms_code: ${JSON.stringify(put.body)}`).toBe(200);

    await page.goto(`${env.issuer}/sign-in?client_id=${encodeURIComponent(env.clientId)}`);
    const field = page.getByRole('textbox', { name: 'Email address or phone number' });
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute('type', 'text');
    await expect(field).toHaveAccessibleDescription('Use the international format, for example +44 20 7946 0000.');
    const sms = page.getByRole('button', { name: 'Text me a code' });
    await expect(sms).toBeVisible();
    expect(await axeViolations(page), 'WCAG 2.2 AA violations on the identifier step').toEqual([]);

    // The example number of the United States in the phone metadata. The region US is not in sms_countries.
    await ui.tabTo(page, field);
    await page.keyboard.type('+1 201 555 0123');
    await ui.tabTo(page, sms);
    await page.keyboard.press('Enter');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toBeFocused();
    await expect(page.getByText('You cannot use a phone number from this country.')).toBeVisible();
  } finally {
    // The restore always sends schema_id. Thus sign_in cannot keep the schema of the test.
    const now = await admin(flowPath);
    const restored = await admin<FlowDefinition>(flowPath, {
      method: 'PUT',
      headers: { 'If-Match': now.headers.get('etag') ?? '' },
      body: JSON.stringify({ ...original, schema_id: originalSchemaId }),
    });
    expect(restored.status, `PUT sign_in (restore): ${JSON.stringify(restored.body)}`).toBe(200);
    const current = await admin(tenantPath);
    const reset = await admin(tenantPath, {
      method: 'PATCH',
      headers: { 'If-Match': current.headers.get('etag') ?? '' },
      body: JSON.stringify({ settings: { sms_countries: countries } }),
    });
    expect(reset.status, 'PATCH the tenant (restore)').toBe(200);
    // These checks come after the restore of the tenant. Thus an error of a check does not stop that restore.
    expect(restored.body.methods, 'the methods of sign_in after the restore').toEqual(original.methods);
    expect(restored.body.schema_id, 'the schema of sign_in after the restore').toBe(originalSchemaId);
  }
});
