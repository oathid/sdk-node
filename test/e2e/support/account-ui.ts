import { expect, type Locator, type Page } from '@playwright/test';
import { env } from './env';
import type { Inbox } from './mailpit';

// The screens of the account app (ui/apps/account). All selectors of the
// account app are in this file. The selectors use accessible names: the
// labels that the Flow API gives in each node (label.text), or the default
// texts of the components (ui/packages/elements/src/i18n.ts). Playwright
// finds elements in open shadow roots, thus the components need no test IDs.
//
// The steps of the sign_in flow (api/openapi/flow.yaml):
//   identifier      values identifier and method (email_code), or passkey
//   code            values code, or action resend
//   passkey_enroll  values passkey, or action skip
//   consent         values action accept or action deny (third-party clients, Preview 2)
//
// The steps of the recovery flow (Preview 2):
//   identifier      values identifier and method (email_code or recovery_code)
//   code            values code, or action resend
//   recovery_code   values recovery_code and action (submit or back)
//   passkey_enroll  values passkey, or action skip
//
// The step of the logout flow (Preview 2). Only the end session endpoint starts it, if
// the request has no id_token_hint:
//   logout          values action logout or action cancel

export const labels = {
  identifier: 'Email address',
  emailCodeButton: 'Email me a code',
  code: /^(code|verification code|email code|one-time code)$/i,
  submitCode: /^(continue|sign in|verify|submit)$/i,
  /** The modal passkey button of the identifier step. Default text: "Sign in with a passkey". */
  passkeyButton: /passkey/i,
  /** The passkey button of the passkey_enroll step. Default text: "Add a passkey". */
  createPasskey: /(create|add|save) (a )?passkey/i,
  skipPasskey: /^(skip|not now|later|maybe later|skip for now)$/i,
  /**
   * The passkey_enroll step in a browser without the WebAuthn API (sdk-node#54). Default
   * texts: "This browser cannot use passkeys. ..." and the skip button "Continue".
   */
  passkeyUnsupported: /cannot use passkeys/i,
  skipPasskeyUnsupported: /^continue$/i,
  /** The buttons of the consent step. Server texts: "Allow" and "Deny". */
  acceptConsent: /^(allow|accept)$/i,
  denyConsent: /^(deny|cancel)$/i,
  /** The link of the sign-in screen to the recovery. Default text: "Cannot sign in? Recover your account". */
  recoveryLink: /recover your account/i,
  /** The h1 of the recovery screen. Default text: "Account recovery". */
  recoveryTitle: 'Account recovery',
  /** The button for a recovery code: the identifier step of the recovery, and the step second_factor. */
  useRecoveryCode: 'Use a recovery code',
  /** The TOTP field of the steps second_factor, step_up and totp_enroll. */
  totpCode: /code from the authenticator app/i,
  /** The passkey button of the steps second_factor and step_up. */
  secondFactorPasskey: /passkey or a security key/i,
  recoveryCode: /^recovery code$/i,
  /** The buttons of the settings flow. */
  addTotp: /^add an authenticator app$/i,
  newRecoveryCodes: /^make new recovery codes$/i,
  recoveryCodesSaved: /^i saved the codes$/i,
  stepUpTitle: 'Confirm that it is you',
  /** The h1 of the logout screen. Default text: "Sign out". */
  logoutTitle: 'Sign out',
  /** The text node logout_request. Server text: "Do you want to sign out?" */
  logoutRequest: 'Do you want to sign out?',
  /** The buttons of the logout step. Server texts: "Sign out" and "Cancel". */
  confirmLogout: 'Sign out',
  cancelLogout: 'Cancel',
  /** The status texts of the logout screen after the sign-out and after "Cancel". */
  signedOut: 'You are signed out.',
  stillSignedIn: 'You are still signed in.',
};

// The steps of the second factors (Flow API, Preview 2):
//   second_factor   values totp_code and method (totp), or passkey, or method (recovery_code)
//   recovery_code   values recovery_code and action (submit), or action (back)
//   step_up         the values of second_factor, or action (cancel)
//   totp_enroll     values totp_code and action (submit), or action (cancel)
//   recovery_codes  values action (done)

/**
 * Moves the focus to the next control, as a keyboard user does. WebKit on macOS moves the
 * focus with Tab to the text fields only. A Safari user then uses Option+Tab
 * (CONTRIBUTING.md, "Tests in three browsers").
 */
export async function pressTab(page: Page): Promise<void> {
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  await page.keyboard.press(process.platform === 'darwin' && webkit ? 'Alt+Tab' : 'Tab');
}

/** Presses Tab until the locator has the focus. The tests of the new flows use the keyboard only. */
export async function tabTo(page: Page, target: Locator, maxTabs = 25): Promise<void> {
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await pressTab(page);
  }
  await expect(target).toBeFocused();
}

/** Gives the TOTP secret of the image node of the totp_enroll step: the text of its code element. */
export async function readTotpSecret(page: Page): Promise<string> {
  const code = page.locator('.oathid-image code');
  await expect(code).toBeVisible();
  return ((await code.textContent()) ?? '').trim();
}

/** Gives the recovery codes of the recovery_codes step: the values of the text node. */
export async function readRecoveryCodes(page: Page): Promise<string[]> {
  const items = page.locator('ul.oathid-values li');
  await expect(items.first()).toBeVisible();
  return (await items.allTextContents()).map((c) => c.trim());
}

/** Moves the focus to the TOTP field with the Tab key, types the code and presses Enter. */
export async function enterTotpCode(page: Page, code: string): Promise<void> {
  await tabTo(page, page.getByLabel(labels.totpCode));
  await page.keyboard.type(code);
  await page.keyboard.press('Enter');
}

/**
 * Waits for the consent step of a third-party client, and accepts or denies it. If the
 * account app first offers a passkey, the test skips the offer.
 */
export async function answerConsent(page: Page, accept: boolean): Promise<void> {
  const acceptButton = page.getByRole('button', { name: labels.acceptConsent });
  const skipButton = passkeySkipButton(page);
  await expect(acceptButton.or(skipButton)).toBeVisible({ timeout: 30_000 });
  if (await skipButton.isVisible()) {
    await skipButton.click();
  }
  await expect(acceptButton).toBeVisible();
  await page.getByRole('button', { name: accept ? labels.acceptConsent : labels.denyConsent }).click();
}

/**
 * The skip button of the passkey_enroll step. In a browser without the WebAuthn API, the
 * step tells that the browser cannot use passkeys, and its skip button is "Continue". The
 * form of the code step also has a "Continue" button. Thus that name applies only in the
 * form with the text about the browser.
 */
function passkeySkipButton(page: Page): Locator {
  return page
    .getByRole('button', { name: labels.skipPasskey })
    .or(page.locator('form').filter({ hasText: labels.passkeyUnsupported }).getByRole('button', { name: labels.skipPasskeyUnsupported }));
}

/** Waits for the first step of the sign_in flow. */
export async function expectSignInScreen(page: Page): Promise<void> {
  await expect(page.getByLabel(labels.identifier)).toBeVisible();
}

/** Signs in or registers with an email code. */
export async function signInWithEmailCode(page: Page, email: string, inbox: Inbox): Promise<void> {
  await expectSignInScreen(page);
  await page.getByLabel(labels.identifier).fill(email);
  await page.getByRole('button', { name: labels.emailCodeButton }).click();
  const code = await inbox.nextCode();
  const codeField = page.getByLabel(labels.code);
  await expect(codeField).toBeVisible();
  await codeField.fill(code);
  const submit = page.getByRole('button', { name: labels.submitCode });
  if (await submit.count()) await submit.first().click();
  else await codeField.press('Enter');
}

/**
 * A form of the steps settings and overview (SETTINGS_STEPS of the account element). It
 * is visible only after a sign-in to the account page. A form with only hidden inputs has
 * no size. Thus find a form that a person can see.
 */
function accountScreen(page: Page): Locator {
  return page
    .locator('oathid-account form[data-step="settings"], oathid-account form[data-step="overview"]')
    .filter({ visible: true })
    .first();
}

/**
 * After a sign-in with an email code, the account app offers to add a
 * passkey. With `create` true, the test adds the passkey. The virtual
 * authenticator answers the WebAuthn request.
 *
 * A browser without the WebAuthn API (the WebKit of Playwright on Linux)
 * shows no create button. Thus the test finds the step by its skip button
 * (see passkeySkipButton).
 */
export async function answerPasskeyOffer(page: Page, create: boolean): Promise<boolean> {
  // After the code step, the page shows the offer, it shows the account page
  // (a sign-in on the account page gives no offer), or it leaves the account
  // app for the redirect URI. Wait for the first of the three.
  const createButton = page.getByRole('button', { name: labels.createPasskey });
  const skipButton = passkeySkipButton(page);
  const accountOrigin = new URL(env.issuer).origin;
  const offer = skipButton.waitFor({ state: 'visible', timeout: 30_000 }).then(
    () => true,
    () => false,
  );
  const left = page.waitForURL((url) => url.origin !== accountOrigin, { timeout: 30_000 }).then(
    () => false,
    () => false,
  );
  const account = accountScreen(page)
    .waitFor({ state: 'visible', timeout: 30_000 })
    .then(
      () => false,
      () => false,
    );
  const offered = await Promise.race([offer, left, account]);
  if (!offered) return false;
  if (!create) {
    await skipButton.click();
    return true;
  }
  // Without the WebAuthn API, the offer has no create button.
  if (!(await createButton.isVisible())) return false;
  await createButton.click();
  return true;
}

/**
 * Signs in with a passkey. The identifier step has a passkey node with
 * conditional mediation. The account app starts the autofill request of the
 * field, and also shows a modal button. In Chrome, the virtual authenticator
 * can answer the autofill request immediately. Then the page goes out of the
 * account app before the button is enabled. Thus the test accepts the two
 * paths: the autofill request completes, or the test clicks the enabled
 * button.
 */
export async function signInWithPasskey(page: Page): Promise<void> {
  // The autofill request can complete before the test sees the field. Then the
  // browser is back in the app before expectSignInScreen() looks. Thus wait
  // for the sign-in screen or for the signed-in page of the app (#signed-in).
  const signedIn = page.locator('#signed-in');
  await expect(page.getByLabel(labels.identifier).or(signedIn)).toBeVisible({ timeout: 15_000 });
  if (await signedIn.isVisible()) return;
  const accountOrigin = new URL(env.issuer).origin;
  const leftAccount = page.waitForURL((url) => url.origin !== accountOrigin, { timeout: 45_000 });
  const enabledButton = page
    .getByRole('button', { name: labels.passkeyButton })
    .and(page.locator(':not([aria-disabled="true"])'))
    .first();
  const click = enabledButton.click({ timeout: 45_000 }).catch(() => undefined);
  await Promise.race([leftAccount, click]);
  await leftAccount;
}

/** Opens the recovery from the link of the sign-in screen. */
export async function startRecovery(page: Page): Promise<void> {
  await expectSignInScreen(page);
  await page.getByRole('link', { name: labels.recoveryLink }).click();
  await expect(page.getByRole('heading', { level: 1, name: labels.recoveryTitle })).toBeVisible();
}

/** Does the identifier step and the code step of the recovery with an email code. */
export async function recoverWithEmailCode(page: Page, email: string, inbox: Inbox): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name: labels.recoveryTitle })).toBeVisible();
  await page.getByLabel(labels.identifier).fill(email);
  await page.getByRole('button', { name: labels.emailCodeButton }).click();
  const code = await inbox.nextCode();
  const codeField = page.getByLabel(labels.code);
  await expect(codeField).toBeVisible();
  await codeField.fill(code);
  await codeField.press('Enter');
}

/** Adds a passkey in the passkey_enroll step of the recovery. The virtual authenticator answers. */
export async function addPasskeyAfterRecovery(page: Page): Promise<void> {
  const createButton = page.getByRole('button', { name: labels.createPasskey });
  await expect(createButton).toBeVisible({ timeout: 30_000 });
  await createButton.click();
}

/** Waits for the logout screen: the h1 has the focus, and the step shows the request. */
export async function expectLogoutScreen(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/logout\?flow=/);
  await expect(page.getByRole('heading', { level: 1, name: labels.logoutTitle })).toBeFocused();
  await expect(page.getByText(labels.logoutRequest)).toBeVisible();
}

/**
 * Answers the logout step with the keyboard only. From the h1, Tab goes to "Sign out",
 * and a second Tab goes to "Cancel". Enter sends the button that has the focus.
 */
export async function answerLogoutWithKeyboard(page: Page, confirm: boolean): Promise<void> {
  await expectLogoutScreen(page);
  await pressTab(page);
  if (!confirm) await pressTab(page);
  await expect(page.getByRole('button', { name: confirm ? labels.confirmLogout : labels.cancelLogout })).toBeFocused();
  await page.keyboard.press('Enter');
}
