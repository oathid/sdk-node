import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { admin, devTenantId } from '../support/admin-api';
import { axeViolations } from '../support/axe';
import { requireAccountLinking, requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import {
  createUpstream,
  removeOldConnections,
  removeUpstream,
  requireUpstreamListener,
  routeUpstreamStart,
  signInAtUpstream,
  type Upstream,
} from '../support/upstream';

// Gate: the linked accounts of the account page (oathid/sdk-node#13). A person links an
// account of a test provider on the account page and removes the link, with the keyboard
// only. The test provider is a second tenant of the same oathid container
// (support/upstream.ts).
//
// The `settings` flow and the connections are server features. The link of a connection
// in the `settings` flow is a server feature of Preview 3 (oathid/oathid#39). The test
// skips if the server does not have a feature (support/capabilities.ts). The project
// "account" runs this file after account.spec.ts. The test removes the connection at the
// end, thus the other gates do not see it. It also removes the connections of earlier
// runs that stopped before their end.

test.describe.configure({ mode: 'serial' });

const NAME_PREFIX = 'E2E linked ';
const ACCOUNT = `${env.issuer}/account?client_id=${encodeURIComponent(env.clientId)}`;

let upstream: Upstream | undefined;

test.beforeAll(async () => {
  await requireServerFeatures('settings', 'connections');
  await requireUpstreamListener();
  await removeOldConnections(NAME_PREFIX);
  upstream = await createUpstream(`${NAME_PREFIX}${env.runId}`, 'E2E linked accounts ');
});

test.afterAll(async () => {
  if (!upstream) return;
  const created = upstream;
  upstream = undefined;
  await removeUpstream(created);
});

/** Signs in on the account page with an email code, and waits for the sections of the `settings` flow. */
async function openAccount(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.goto(ACCOUNT);
  await ui.signInWithEmailCode(page, email, inbox);
  await ui.answerPasskeyOffer(page, false);
  await page.waitForURL(/\/account\?/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your account' })).toBeVisible();
  await expect(page.locator('[data-section="sessions"]').getByText('The sessions load.')).toHaveCount(0);
}

/** The credentials of the type `connection` of the identity with the email address. */
async function linkedConnections(email: string): Promise<string[]> {
  const tenantId = await devTenantId();
  const list = await admin<{ data: Array<{ id: string }> }>(`/tenants/${tenantId}/identities?identifier=${encodeURIComponent(email)}`);
  if (list.status !== 200 || list.body.data.length !== 1) throw new Error(`GET identities: HTTP ${list.status}, ${list.body.data?.length} identities`);
  const credentials = await admin<{ data: Array<{ type: string; connection_id?: string }> }>(
    `/tenants/${tenantId}/identities/${list.body.data[0]!.id}/credentials`,
  );
  if (credentials.status !== 200) throw new Error(`GET credentials: HTTP ${credentials.status}`);
  return credentials.body.data.filter((c) => c.type === 'connection').map((c) => c.connection_id ?? '');
}

test('a person links a test provider on the account page and removes the link, with the keyboard only', async ({ page, browserName }) => {
  const { connection } = upstream!;
  const email = personEmail('linked', browserName);
  const inbox = await Inbox.open(email);
  const upstreamEmail = personEmail('linked-upstream', browserName);
  const upstreamInbox = await Inbox.open(upstreamEmail);

  await openAccount(page, email, inbox);
  await requireAccountLinking(page, connection.id);
  const section = page.locator('[data-section="group:connection"]');
  await expect(section.getByRole('heading', { level: 2, name: 'Linked accounts' })).toBeVisible();
  const link = section.getByRole('link', { name: `Link ${connection.name}` });
  const start = new URL((await link.getAttribute('href'))!);
  expect(start.origin).toBe(new URL(env.issuer).origin);
  expect(start.pathname).toMatch(new RegExp(`^/v1/flows/[^/]+/connections/${connection.id}$`));
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the account page with the linked accounts').toEqual([]);

  // 1. The link opens the provider in the same window. After the sign-in at the provider,
  //    the server sends the browser back to the account page with the flow.
  const upstreamStart = await routeUpstreamStart(page);
  await ui.tabTo(page, link, 80);
  await page.keyboard.press('Enter');
  await signInAtUpstream(page, upstreamStart, upstreamEmail, upstreamInbox);
  await page.waitForURL(/\/account\?flow=/);
  await expect(section.getByRole('status')).toHaveText(`${connection.name} is linked.`);
  await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(section.getByText(`${connection.name}, added on `)).toBeVisible();
  await expect(link).toHaveCount(0);
  expect(await linkedConnections(email)).toEqual([connection.id]);
  expect(await axeViolations(page), 'WCAG 2.2 AA violations on the account page after the link').toEqual([]);

  // 2. The removal of the link. The session is new, thus the server gives no step `step_up`.
  await ui.tabTo(page, section.getByRole('button', { name: 'Remove' }), 80);
  await page.keyboard.press('Enter');
  await expect(section.getByRole('status')).toHaveText('The credential is removed.');
  await expect(section.getByRole('heading', { level: 2 })).toBeFocused();
  await expect(link).toBeVisible();
  expect(await linkedConnections(email)).toEqual([]);
});
