import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { linkClientSkip, requireServerFeatures } from '../support/capabilities';
import { env, uniqueEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { serverLogText, serviceLogText } from '../support/server-log';

// Gate: the magic links (oathid/sdk-node#11, Preview 3).
//
// The first test runs on each server: the access log of the image account-ui has no token
// of a link path. The other test uses the magic links of the server (oathid/oathid#32). It
// skips if the server of the stack does not have them (support/capabilities.ts). That test
// adds the method magic_link to the flow definition sign_in, and restores it at the end. A person asks for a sign-in link on one device, and
// opens the link of the email on a second device. A reload of the link page loses the token,
// and "Sign in" then starts a new sign-in for the client of the link. The person opens the
// link again: the token stays valid. The second device gets the session. When the person
// opens the link again, the sign-in page shows the error. Each step on the second device uses
// the keyboard only. The reload steps skip if the preview of the server has no client.

/**
 * The link of the email: `{issuer}/v1/links/{token}`. The token is the flow ID, a dot and 43
 * characters of base64url.
 */
const LINK_PATTERN = /(https?:\/\/[^\s"'<>]+?\/v1\/links\/flw_[0-9A-Za-z]+\.[A-Za-z0-9_-]{43})/;

/** Gives the status of GET /v1/session with the cookies of a page: 200 with a session, else 401. */
async function sessionStatus(page: Page): Promise<number> {
  const res = await page.request.get(`${env.issuer}/v1/session`, { headers: { Accept: 'application/json' } });
  return res.status();
}

test('the access log of account-ui has no token of a link path', async () => {
  const token = `log-${env.runId}-${Math.random().toString(36).slice(2, 10)}`;
  await fetch(`${env.issuer}/v1/links/${token}`, { redirect: 'manual' });
  await expect
    .poll(() => serviceLogText('account-ui').includes('/v1/links/REDACTED'), { timeout: 15_000, message: 'a log line with the redacted link path' })
    .toBe(true);
  expect(serviceLogText('account-ui').includes(token), 'the access log of account-ui contains the token').toBe(false);
});

test.describe('magic link', () => {
  interface FlowDefinition {
    methods: string[];
    [member: string]: unknown;
  }
  let restore: (() => Promise<void>) | undefined;

  test.beforeAll(async () => {
    await requireServerFeatures('magic_link');
    const path = `/tenants/${await devTenantId()}/flow-definitions/sign_in`;
    const before = await admin<FlowDefinition>(path);
    expect(before.status).toBe(200);
    const { type: _type, updated_at: _updated, ...original } = before.body;
    if (!original.methods.includes('magic_link')) {
      const put = await admin(path, {
        method: 'PUT',
        headers: { 'If-Match': before.headers.get('etag') ?? '' },
        body: JSON.stringify({ ...original, methods: [...original.methods, 'magic_link'] }),
      });
      expect(put.status, `PUT sign_in with the method magic_link: ${JSON.stringify(put.body)}`).toBe(200);
    }
    restore = async () => {
      const now = await admin(path);
      const res = await admin(path, { method: 'PUT', headers: { 'If-Match': now.headers.get('etag') ?? '' }, body: JSON.stringify(original) });
      expect(res.status, 'PUT sign_in (restore)').toBe(200);
    };
  });

  test.afterAll(async () => {
    await restore?.();
  });

  test('a person opens the sign-in link on a second device, and continues the sign-in there with the keyboard only', async ({ page, browser }) => {
    const email = uniqueEmail('magic-link');
    const inbox = await Inbox.open(email);

    // 1. The first device asks for a sign-in link.
    await page.goto(`${env.issuer}/sign-in?client_id=${encodeURIComponent(env.clientId)}`);
    const field = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
    await expect(field).toBeVisible();
    await ui.tabTo(page, field);
    await page.keyboard.type(email);
    await ui.tabTo(page, page.getByRole('button', { name: 'Email me a sign-in link' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText(/^We sent a sign-in link and a code to /)).toBeVisible();
    const link = await inbox.nextMatch(LINK_PATTERN, 'sign-in link');
    const token = link.split('/').pop()!;

    // 2. The second device opens the link. The page removes the token from the address bar.
    const second = await browser.newContext();
    try {
      const other = await second.newPage();
      const previewResponse = other.waitForResponse((res) => res.request().method() === 'POST' && new URL(res.url()).pathname.endsWith('/v1/links'));
      await other.goto(link);
      const confirm = other.getByText(/on this device\?$/);
      await expect(confirm).toBeVisible();
      await expect(confirm).toContainText('Sign in as ');
      await expect(confirm).not.toContainText(email);
      expect(new URL(other.url()).pathname).toBe('/link');
      expect(other.url()).not.toContain(token);

      // 3. A reload of the link page: the page kept the token in memory only. The address bar
      // has the client of the preview, thus "Sign in" starts a new sign-in for that client.
      const reloadSkip = linkClientSkip(await (await previewResponse).json());
      if (reloadSkip) {
        test.info().annotations.push({ type: 'skip', description: reloadSkip });
      } else {
        expect(new URL(other.url()).searchParams.get('client_id')).toBe(env.clientId);
        await other.reload();
        await other.waitForURL(/\/sign-in\?link_error=expired/);
        expect(new URL(other.url()).searchParams.get('client_id')).toBe(env.clientId);
        await expect(other.getByRole('alert')).toHaveText('The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.');
        await expect(other.getByRole('heading', { level: 1 })).toBeFocused();
        await ui.pressTab(other);
        await expect(other.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
        await other.keyboard.press('Enter');
        await expect(other.getByRole('textbox', { name: ui.labels.identifier, exact: true })).toBeVisible();
        expect(new URL(other.url()).searchParams.get('client_id')).toBe(env.clientId);
        // The preview and the reload did not use the token: the link opens again.
        await other.goto(link);
        await expect(confirm).toBeVisible();
      }
      expect(other.url()).not.toContain(token);
      await expect(other.getByRole('heading', { level: 1 })).toBeFocused();
      expect(await axeViolations(other), 'WCAG 2.2 AA violations on the link page').toEqual([]);
      await ui.pressTab(other);
      await expect(other.getByRole('button', { name: 'Continue the sign-in' })).toBeFocused();
      await other.keyboard.press('Enter');

      // The flow continues after the step code on the second device. A registration can show the passkey offer first.
      await other.waitForURL(/\/sign-in\?flow=/);
      const signedIn = other.getByText('You are signed in.');
      const skip = other
        .getByRole('button', { name: ui.labels.skipPasskey })
        .or(other.locator('form').filter({ hasText: ui.labels.passkeyUnsupported }).getByRole('button', { name: ui.labels.skipPasskeyUnsupported }));
      await expect(skip.or(signedIn).first()).toBeVisible({ timeout: 30_000 });
      if (await skip.first().isVisible()) {
        await ui.tabTo(other, skip.first());
        await other.keyboard.press('Enter');
      }
      await expect(signedIn).toBeVisible();
      expect(await sessionStatus(other), 'the second device has the session').toBe(200);
      expect(await sessionStatus(page), 'the first device has no session').toBe(401);

      // 4. The link opens again: the sign-in page shows the error and "Sign in".
      await other.goto(link);
      await other.waitForURL(/\/sign-in\?link_error=expired/);
      expect(new URL(other.url()).searchParams.get('client_id')).toBe(env.clientId);
      await expect(other.getByRole('alert')).toHaveText('The sign-in link is not valid. It expired, or someone used it. Start the sign-in again.');
      await expect(other.getByRole('heading', { level: 1 })).toBeFocused();
      await ui.pressTab(other);
      await expect(other.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
      await other.keyboard.press('Enter');
      await expect(other.getByRole('textbox', { name: ui.labels.identifier, exact: true })).toBeVisible();
    } finally {
      await second.close();
    }

    // No log has the token.
    expect(serverLogText().includes(token), 'the server log contains the token').toBe(false);
    expect(serviceLogText('account-ui').includes(token), 'the access log of account-ui contains the token').toBe(false);
  });
});
