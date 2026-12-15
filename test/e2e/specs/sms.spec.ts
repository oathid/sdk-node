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
// The test lets the tenant send an SMS to the region GB, and adds the method sms_code to the
// flow definition sign_in. Then the identifier field takes an email address or a phone
// number. A phone number of a different region gets the error of the server. The test
// restores the flow definition and the tenant at the end.
//
// The test stack has no SMS receiver. Thus the test sends no SMS. The test of the code step
// waits for a receiver in the stack (oathid/oathid#191).

test.beforeAll(() => requireServerFeatures('sms_code'));

interface Tenant {
  settings?: { sms_countries?: string[] };
}

test('the identifier field takes a phone number, and a phone number of a different region gets an error, with the keyboard only', async ({ page }) => {
  const tenantPath = `/tenants/${await devTenantId()}`;
  const flowPath = `${tenantPath}/flow-definitions/sign_in`;
  const tenant = await admin<Tenant>(tenantPath);
  expect(tenant.status).toBe(200);
  const countries = tenant.body.settings?.sms_countries ?? [];
  const definition = await admin<{ methods: string[] } & Record<string, unknown>>(flowPath);
  expect(definition.status).toBe(200);
  const { type: _type, updated_at: _updated, ...original } = definition.body;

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
      body: JSON.stringify({ ...original, methods: [...original.methods.filter((m) => m !== 'sms_code'), 'sms_code'] }),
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
    const now = await admin(flowPath);
    const restored = await admin(flowPath, { method: 'PUT', headers: { 'If-Match': now.headers.get('etag') ?? '' }, body: JSON.stringify(original) });
    expect(restored.status, 'PUT sign_in (restore)').toBe(200);
    const current = await admin(tenantPath);
    const reset = await admin(tenantPath, {
      method: 'PATCH',
      headers: { 'If-Match': current.headers.get('etag') ?? '' },
      body: JSON.stringify({ settings: { sms_countries: countries } }),
    });
    expect(reset.status, 'PATCH the tenant (restore)').toBe(200);
  }
});
