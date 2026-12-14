import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { test, type CDPSession, type Page } from '@playwright/test';
import { browserEngine } from './browsers';

/*
 * The passkey tests use the virtual WebAuthn authenticator of Chromium, through the
 * WebAuthn domain of the Chrome DevTools Protocol (CDP). Firefox and WebKit do not have
 * it. Thus the passkey tests run in Chromium only (record 0023).
 *
 * This file is the one place of that rule. Each test that does a WebAuthn ceremony calls
 * one of these helpers first. The helpers skip the test in Firefox and WebKit, with the
 * cause in the skip text. Do not open a CDP session in a spec file.
 *
 * A browser without the WebAuthn API shows no passkey button (isPasskeySupported() of the
 * flow SDK). The WebKit of Playwright on Linux is such a browser. Thus a test of a passkey
 * button uses hasWebAuthnApi() first. It expects the button only if the browser has the
 * API, and it expects no button if not.
 */

export const CHROMIUM_ONLY = 'Only Chromium has a virtual WebAuthn authenticator (record 0023).';

/** Return true if the page has the WebAuthn API. Call it after page.goto(): only a secure page has the API. */
export async function hasWebAuthnApi(page: Page): Promise<boolean> {
  return page.evaluate(() => typeof window.PublicKeyCredential === 'function' && typeof navigator.credentials?.get === 'function');
}

/**
 * Remove the WebAuthn API from each page of the test, before the scripts of the page run.
 * The page then is as a browser without WebAuthn, for example the WebKit of Playwright on
 * Linux. Thus a test of that state also runs in Chromium and on macOS. Call it before
 * page.goto().
 */
export async function removeWebAuthnApi(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true, writable: true });
  });
}

/** Skip the test in Firefox and WebKit. */
export function passkeyTestInChromiumOnly(page: Page): void {
  test.skip(browserEngine(page) !== 'chromium', CHROMIUM_ONLY);
}

/**
 * Enable the virtual WebAuthn environment of Chromium, with no authenticator. A WebAuthn
 * request then cannot complete, and it stops at its timeout.
 */
export async function enableVirtualWebAuthn(page: Page): Promise<CDPSession> {
  passkeyTestInChromiumOnly(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  return cdp;
}

export interface VirtualAuthenticator {
  /** The count of the credentials in the authenticator. */
  credentialCount(): Promise<number>;
}

/**
 * Add a virtual platform authenticator with user verification and discoverable
 * credentials (passkeys). It answers each WebAuthn request immediately, without a person.
 */
export async function addVirtualAuthenticator(page: Page): Promise<VirtualAuthenticator> {
  const cdp = await enableVirtualWebAuthn(page);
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
  };
}

/**
 * Add a virtual authenticator with one discoverable credential (a passkey) for an RP ID.
 * The test then does a WebAuthn get ceremony without a create ceremony first. Return the
 * credential ID in base64url.
 */
export async function addPasskeyCredential(page: Page, rpId = 'localhost'): Promise<string> {
  const cdp = await enableVirtualWebAuthn(page);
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
  const credentialId = randomBytes(16);
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  await cdp.send('WebAuthn.addCredential', {
    authenticatorId,
    credential: {
      credentialId: credentialId.toString('base64'),
      isResidentCredential: true,
      rpId,
      privateKey: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'),
      userHandle: Buffer.from('user-ada').toString('base64'),
      signCount: 0,
    },
  });
  return credentialId.toString('base64url');
}
