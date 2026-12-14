import { expect, test, type Page } from '@playwright/test';
import { expectKeyboardFocusVisible } from './axe';
import { defaultState, mockAccountApi, type AccountMockOptions } from './account-fixtures';
import { describeScreenGates, openScreen, type GateScreen } from './screen-gates';
import { hasWebAuthnApi, removeWebAuthnApi } from './webauthn';

/*
 * The security keys section of the account page in a browser without WebAuthn
 * (oathid/sdk-node#70). Without WebAuthn the renderer shows no button "Add a security key",
 * thus the section must tell that this browser cannot use security keys.
 */

const OVERVIEW = '/account?client_id=cli_sample';
const SECURITY_KEY_NOTICE = 'This browser cannot use security keys. You can add a security key on a different device.';

/* Wait until the sections show. The selectors use no texts, because the gates also run in the pseudo-locales. */
async function sectionsReady(page: Page): Promise<void> {
  await expect(page.locator('[data-section="group:security_key"]')).toBeVisible();
  await expect(page.locator('[data-section="devices"]')).toHaveAttribute('data-state', /^(ready|error)$/);
}

function securityKeyState(keys: number) {
  const state = { ...defaultState(), securityKeys: true };
  state.credentials = [
    ...state.credentials.filter((c) => c.type !== 'security_key'),
    ...Array.from({ length: keys }, (_, i) => ({
      id: `crd_key${i + 1}`,
      type: 'security_key' as const,
      name: `Security key ${i + 1}`,
      created_at: '2026-12-10T09:00:00Z',
    })),
  ];
  return state;
}

function overview(name: string, options: AccountMockOptions, before?: (page: Page) => Promise<void>): GateScreen {
  return {
    name,
    path: OVERVIEW,
    mock: async (page) => {
      await before?.(page);
      await mockAccountApi(page, options);
    },
    ready: sectionsReady,
  };
}

const noWebAuthn = overview(
  'security keys section without WebAuthn and without a security key',
  { state: securityKeyState(0) },
  removeWebAuthnApi,
);

describeScreenGates('security keys without WebAuthn', [noWebAuthn]);

test('security keys section without WebAuthn: each control has a visible focus indicator', async ({ page }) => {
  await openScreen(page, noWebAuthn);
  await expectKeyboardFocusVisible(page);
});

for (const removeApi of [false, true]) {
  test.describe(removeApi ? 'security keys section, WebAuthn API removed' : 'security keys section, browser', () => {
    for (const keys of [0, 1]) {
      test(`with ${keys} security keys: the section offers "Add a security key" only with WebAuthn, else it tells that this browser cannot use security keys`, async ({
        page,
      }) => {
        if (removeApi) {
          await removeWebAuthnApi(page);
        }
        await mockAccountApi(page, { state: securityKeyState(keys) });
        await openScreen(page, { name: 'overview', path: OVERVIEW, mock: async () => undefined, ready: sectionsReady });
        const webAuthn = await hasWebAuthnApi(page);
        if (removeApi) {
          expect(webAuthn, 'removeWebAuthnApi() removes the API').toBe(false);
        }
        const section = page.locator('[data-section="group:security_key"]');
        await expect(section.getByRole('heading', { level: 2 })).toHaveText('Security keys');
        await expect(section.getByRole('button', { name: 'Remove' })).toHaveCount(keys);
        if (webAuthn) {
          await expect(section.getByRole('button', { name: 'Add a security key' })).toBeVisible();
          await expect(section.getByText(SECURITY_KEY_NOTICE)).toHaveCount(0);
        } else {
          await expect(section.getByText(SECURITY_KEY_NOTICE)).toBeVisible();
          await expect(section.getByRole('button', { name: 'Add a security key' })).toHaveCount(0);
          /* The passkeys section keeps its own notice. */
          await expect(page.locator('[data-section="group:passkey"]').getByText(/cannot use passkeys/)).toBeVisible();
        }
      });
    }
  });
}
