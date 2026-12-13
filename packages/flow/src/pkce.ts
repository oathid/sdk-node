import { bufferToBase64url } from './base64url.js';

export interface PkcePair {
  /** Keep the verifier in the app. Send it to `/oauth2/token` with the code. */
  verifier: string;
  /** Send the challenge when the flow starts. */
  challenge: string;
  method: 'S256';
}

function cryptoApi(): Crypto {
  const c = globalThis.crypto;
  if (!c?.subtle || typeof c.getRandomValues !== 'function') {
    throw new Error('Web Crypto is not available. PKCE needs a secure context.');
  }
  return c;
}

/** Calculate the S256 challenge of a PKCE verifier (RFC 7636, section 4.2). */
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await cryptoApi().subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return bufferToBase64url(digest);
}

/** Make a PKCE verifier with 32 random bytes, and its S256 challenge. */
export async function createPkcePair(): Promise<PkcePair> {
  const bytes = new Uint8Array(32);
  cryptoApi().getRandomValues(bytes);
  const verifier = bufferToBase64url(bytes);
  return { verifier, challenge: await pkceChallenge(verifier), method: 'S256' };
}
