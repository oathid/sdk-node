import { test, type Page } from '@playwright/test';

// A virtual authenticator in Chromium, through the Chrome DevTools Protocol
// (CDP) WebAuthn domain. It acts as a platform authenticator with user
// verification and resident keys (passkeys). It answers each WebAuthn request
// immediately, without a person.
//
// Firefox and WebKit do not have a virtual authenticator. Thus the passkey
// gates run in Chromium only (record 0023). This file is the one place of
// that rule: addVirtualAuthenticator() skips the test in Firefox and WebKit,
// with the cause in the skip text. Each test with a WebAuthn ceremony calls
// it first. Do not open a CDP session in a spec file.

export const CHROMIUM_ONLY = 'Only Chromium has a virtual WebAuthn authenticator (record 0023).';

export interface VirtualAuthenticator {
  credentialCount(): Promise<number>;
  /**
   * Turns the automatic user presence on (the default) or off. Off: the authenticator
   * does not answer a request, as a device without a person. Thus the autofill request
   * of the identifier step does not sign in with the passkey, and the test can use the
   * email code.
   */
  setUserPresence(present: boolean): Promise<void>;
  remove(): Promise<void>;
}

export async function addVirtualAuthenticator(page: Page): Promise<VirtualAuthenticator> {
  test.skip(page.context().browser()?.browserType().name() !== 'chromium', CHROMIUM_ONLY);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable', { enableUI: false });
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return {
    async credentialCount() {
      const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
      return credentials.length;
    },
    async setUserPresence(present: boolean) {
      await cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId, enabled: present });
    },
    async remove() {
      await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
    },
  };
}
