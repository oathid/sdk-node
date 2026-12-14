import { createHmac } from 'node:crypto';

// A software TOTP generator (RFC 6238) for the end-to-end tests: HMAC-SHA-1, a time
// step of 30 seconds and 6 digits, the defaults of the authenticator apps. The secret
// is in base32 (RFC 4648), as the image node of the TOTP enrollment gives it.

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Decodes a base32 text (RFC 4648). Spaces, hyphens, padding and case are ignored. */
export function base32Decode(text: string): Buffer {
  const clean = text.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error(`The base32 text has a character that is not permitted: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export interface TotpOptions {
  /** The time in milliseconds since the Unix epoch. Default: now. */
  time?: number;
  /** The time step in seconds. Default: 30. */
  step?: number;
  /** The number of digits. Default: 6. */
  digits?: number;
}

/** Gives the counter of the time step of a time (RFC 6238, T). */
export function totpCounter(time = Date.now(), step = 30): number {
  return Math.floor(time / 1000 / step);
}

/** Gives the HOTP value of a key and a counter (RFC 4226). */
export function hotp(key: Buffer, counter: number, digits = 6): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', key).update(message).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/** Gives the TOTP code of a base32 secret (RFC 6238, SHA-1). */
export function totp(secret: string, options: TotpOptions = {}): string {
  return hotp(base32Decode(secret), totpCounter(options.time, options.step), options.digits ?? 6);
}

/**
 * Gives a TOTP code of a time step after `afterCounter`. OathID refuses a code of a time
 * step that it accepted before, thus a second sign-in waits for the next time step.
 */
export async function nextTotp(secret: string, afterCounter: number): Promise<{ code: string; counter: number }> {
  for (;;) {
    const counter = totpCounter();
    if (counter > afterCounter) return { code: totp(secret), counter };
    await new Promise((r) => setTimeout(r, 1_000));
  }
}
