import { expect, test, type Page } from '@playwright/test';
import * as ui from '../support/account-ui';
import { requireServerFeatures } from '../support/capabilities';
import { env, personEmail } from '../support/env';
import { Inbox } from '../support/mailpit';
import { authorize, discover, type AuthorizationResult } from '../support/oidc';
import { addVirtualAuthenticator } from '../support/webauthn';
import { nextTotp, totp, totpCounter } from '../support/totp';

// Gate: second factors, recovery codes and step-up (oathid/sdk-node#8).
// (a) A person enrolls TOTP with a software generator and signs in with it as a second factor.
// (b) The person signs in with a recovery code.
// (c) A session at urn:oathid:aal1 goes to urn:oathid:aal2 through the step_up flow.
// The new screens use the keyboard only. The flow tests skip if the server of the stack
// does not have the features of Preview 2 that they use (support/capabilities.ts).

const AAL1 = 'urn:oathid:aal1';
const AAL2 = 'urn:oathid:aal2';

interface Claims {
  acr?: string;
  amr?: string[];
  [claim: string]: unknown;
}

const claims = (result: AuthorizationResult) => result.tokens.claims() as Claims;

test('the TOTP generator gives the codes of the RFC 6238 test vectors (SHA-1)', () => {
  // RFC 6238, appendix B: the ASCII key "12345678901234567890", 8 digits.
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  const vectors: Array<[number, string]> = [
    [59, '94287082'],
    [1111111109, '07081804'],
    [1111111111, '14050471'],
    [1234567890, '89005924'],
    [2000000000, '69279037'],
    [20000000000, '65353130'],
  ];
  for (const [seconds, code] of vectors) {
    expect(totp(secret, { time: seconds * 1000, digits: 8 }), `T = ${seconds}`).toBe(code);
    expect(totp(secret, { time: seconds * 1000 }), `T = ${seconds}, 6 digits`).toBe(code.slice(2));
  }
});

/** Signs in with an email code. Then the flow continues, or it leaves for the app. */
async function emailCodeFirst(page: Page, inbox: Inbox): Promise<void> {
  await ui.signInWithEmailCode(page, inbox.email, inbox);
}

test.describe.serial('TOTP and recovery codes', () => {
  // The TOTP enrollment is in the settings flow. The sign-in asks for urn:oathid:aal2 with acr_values.
  test.beforeAll(() => requireServerFeatures('settings', 'step_up'));

  const email = personEmail('mfa-totp');
  let secret = '';
  let usedCounter = 0;
  let recoveryCodes: string[] = [];

  test('(a) a person enrolls TOTP with a software generator and signs in with it as a second factor', async ({ page, context }) => {
    const config = await discover();
    const inbox = await Inbox.open(email);

    // 1. Sign in with an email code. The account settings need a session.
    await authorize(page, config, async (p) => {
      await emailCodeFirst(p, inbox);
      await ui.answerPasskeyOffer(p, false);
    });

    // 2. Enroll TOTP in the settings flow, with the keyboard only.
    await page.goto(`${env.issuer}/account?client_id=${encodeURIComponent(env.clientId)}`);
    await ui.tabTo(page, page.getByRole('button', { name: ui.labels.addTotp }));
    await page.keyboard.press('Enter');
    secret = await ui.readTotpSecret(page);
    expect(secret).toMatch(/^[A-Z2-7]+=*$/);
    await ui.tabTo(page, page.getByLabel(ui.labels.totpCode));
    const now = Date.now();
    usedCounter = totpCounter(now);
    await page.keyboard.type(totp(secret, { time: now }));
    await page.keyboard.press('Enter');

    // 3. The first second factor gives the recovery codes. The UI shows them one time.
    recoveryCodes = await ui.readRecoveryCodes(page);
    expect(recoveryCodes).toHaveLength(10);
    for (const code of recoveryCodes) expect(code).toMatch(/^[a-z0-9]{4}(-[a-z0-9]{4}){3}$/i);
    await ui.tabTo(page, page.getByRole('button', { name: ui.labels.recoveryCodesSaved }));
    await page.keyboard.press('Enter');
    await expect(page.locator('ul.oathid-values')).toHaveCount(0);
    const kept = await page.evaluate(() => location.href + JSON.stringify({ ...localStorage, ...sessionStorage }));
    for (const code of recoveryCodes) expect(kept).not.toContain(code);

    // 4. Sign in again without the session: the email code, then the TOTP code.
    await context.clearCookies();
    const result = await authorize(
      page,
      config,
      async (p) => {
        await emailCodeFirst(p, inbox);
        const next = await nextTotp(secret, usedCounter);
        usedCounter = next.counter;
        await ui.enterTotpCode(p, next.code);
      },
      undefined,
      { acr_values: AAL2 },
    );
    const idToken = claims(result);
    expect(idToken.acr).toBe(AAL2);
    expect(idToken.amr ?? []).toEqual(expect.arrayContaining(['otp', 'mfa']));
  });

  test('(b) the person signs in with a recovery code', async ({ page }) => {
    expect(recoveryCodes.length, 'test (a) gives the recovery codes').toBeGreaterThan(0);
    const config = await discover();
    const inbox = await Inbox.open(email);
    const result = await authorize(
      page,
      config,
      async (p) => {
        await emailCodeFirst(p, inbox);
        await ui.tabTo(p, p.getByRole('button', { name: ui.labels.useRecoveryCode }));
        await p.keyboard.press('Enter');
        await ui.tabTo(p, p.getByLabel(ui.labels.recoveryCode));
        await p.keyboard.type(recoveryCodes[0]!);
        await p.keyboard.press('Enter');
      },
      undefined,
      { acr_values: AAL2 },
    );
    const idToken = claims(result);
    expect(idToken.acr).toBe(AAL2);
    expect(idToken.amr ?? []).toEqual(expect.arrayContaining(['otp', 'mfa']));
  });
});

test.describe('step-up', () => {
  test.beforeAll(() => requireServerFeatures('step_up'));

  test('(c) a session at urn:oathid:aal1 goes to urn:oathid:aal2 through the step_up flow', async ({ page, context }) => {
    const authenticator = await addVirtualAuthenticator(page);
    const config = await discover();
    const email = personEmail('mfa-step-up');
    const inbox = await Inbox.open(email);

    // 1. Register with an email code, and add a passkey.
    await authorize(page, config, async (p) => {
      await emailCodeFirst(p, inbox);
      expect(await ui.answerPasskeyOffer(p, true), 'the account app offers a passkey').toBe(true);
    });
    expect(await authenticator.credentialCount()).toBe(1);

    // 2. A new session with the email code only: urn:oathid:aal1. In Chrome, the
    // virtual authenticator answers the autofill request of the identifier step
    // immediately, and signs in with the passkey. Thus it does not answer in this step.
    await context.clearCookies();
    await authenticator.setUserPresence(false);
    const first = await authorize(page, config, async (p) => {
      await emailCodeFirst(p, inbox);
      await ui.answerPasskeyOffer(p, false);
    });
    expect(claims(first).acr).toBe(AAL1);
    await authenticator.setUserPresence(true);

    // 3. The app asks for urn:oathid:aal2. The session exists, thus OathID starts a step_up flow.
    const second = await authorize(
      page,
      config,
      async (p) => {
        await expect(p.getByRole('heading', { level: 1, name: ui.labels.stepUpTitle })).toBeVisible();
        await ui.tabTo(p, p.getByRole('button', { name: ui.labels.secondFactorPasskey }));
        await p.keyboard.press('Enter');
      },
      undefined,
      { acr_values: AAL2 },
    );
    const idToken = claims(second);
    expect(idToken.sub).toBe(claims(first).sub);
    expect(idToken.acr).toBe(AAL2);
    // RFC 8176: a passkey is a proof of possession of a hardware-secured key.
    expect(idToken.amr ?? []).toEqual(expect.arrayContaining(['hwk']));
  });
});
