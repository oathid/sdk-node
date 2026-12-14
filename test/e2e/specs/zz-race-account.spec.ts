import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { requireServerFeatures } from '../support/capabilities';
import { env, uniqueEmail } from '../support/env';
import { Inbox } from '../support/mailpit';

// Temporary proof for oathid/sdk-node#78. A revert commit removes this file. The
// settings flow gives 401 after a delay. Thus the account page shows its h1 for a
// long time before it goes to the sign-in page. The test with the helper of main
// must stop with an error, and the test with the new helper must pass.

const ACCOUNT = `${env.issuer}/account?client_id=${encodeURIComponent(env.clientId)}`;
const DELAY = Number(process.env.RACE_DELAY_MS ?? '1500');

async function openAccountOld(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.goto(ACCOUNT);
  const heading = page.getByRole('heading', { level: 1, name: 'Your account' });
  const signIn = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
  await expect(heading.or(signIn)).toBeVisible();
  if (await signIn.isVisible()) {
    await ui.signInWithEmailCode(page, email, inbox);
    await ui.answerPasskeyOffer(page, false);
  }
  await page.waitForURL(/\/account\?/);
  await expect(heading).toBeVisible();
  await expect(page.locator('[data-section="sessions"]').getByText('The sessions load.')).toHaveCount(0);
}

async function openAccountNew(page: Page, email: string, inbox: Inbox): Promise<void> {
  await page.goto(ACCOUNT);
  const heading = page.getByRole('heading', { level: 1, name: 'Your account' });
  const settings = page.locator('oathid-account form[data-step]').filter({ visible: true }).first();
  const signIn = page.getByRole('textbox', { name: ui.labels.identifier, exact: true });
  await expect(settings.or(signIn)).toBeVisible();
  if (await signIn.isVisible()) {
    await ui.signInWithEmailCode(page, email, inbox);
    await ui.answerPasskeyOffer(page, false);
    await page.waitForURL(/\/account\?/);
  }
  await expect(heading).toBeVisible();
  await expect(settings).toBeVisible();
  await expect(page.locator('[data-section="sessions"]').getByText('The sessions load.')).toHaveCount(0);
}

async function sessionStatus(context: BrowserContext): Promise<number> {
  const res = await context.request.get(`${env.issuer}/v1/session`, { headers: { Accept: 'application/json' } });
  return res.status();
}

async function slowSettings(page: Page): Promise<void> {
  await page.route('**/v1/flows', async (route) => {
    const req = route.request();
    if (req.method() === 'POST' && (req.postDataJSON() as { type?: string } | null)?.type === 'settings') {
      await new Promise((r) => setTimeout(r, DELAY));
    }
    await route.continue();
  });
}

for (const [name, open] of [
  ['old', openAccountOld],
  ['new', openAccountNew],
] as const) {
  test(`race ${name}: the settings flow answers after ${DELAY} ms`, async ({ page, context }) => {
    await requireServerFeatures('settings');
    await slowSettings(page);
    const email = uniqueEmail('race');
    const inbox = await Inbox.open(email);
    await open(page, email, inbox);
    expect(await sessionStatus(context)).toBe(200);
  });
}
