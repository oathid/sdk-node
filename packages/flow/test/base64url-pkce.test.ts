import { describe, expect, it } from 'vitest';
import { base64urlToBuffer, bufferToBase64url, createPkcePair, pkceChallenge } from '../src/index.js';

describe('base64url', () => {
  it('encodes without padding and with the URL alphabet', () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xfe, 0x01]);
    expect(bufferToBase64url(bytes)).toBe('-__-AQ');
  });

  it('decodes with and without padding', () => {
    expect(new Uint8Array(base64urlToBuffer('-__-AQ'))).toEqual(new Uint8Array([0xfb, 0xff, 0xfe, 0x01]));
    expect(new Uint8Array(base64urlToBuffer('-__-AQ=='))).toEqual(new Uint8Array([0xfb, 0xff, 0xfe, 0x01]));
  });

  it('round-trips random data', () => {
    const data = new Uint8Array(257);
    crypto.getRandomValues(data);
    expect(new Uint8Array(base64urlToBuffer(bufferToBase64url(data)))).toEqual(data);
  });

  it('encodes a view on part of a buffer', () => {
    const buffer = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    expect(bufferToBase64url(new Uint8Array(buffer, 1, 2))).toBe(bufferToBase64url(new Uint8Array([2, 3])));
  });

  it('throws on a value that is not base64url', () => {
    expect(() => base64urlToBuffer('a$b')).toThrow(TypeError);
  });
});

describe('PKCE', () => {
  it('calculates the S256 challenge of RFC 7636, appendix B', async () => {
    await expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).resolves.toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('makes a verifier of 43 characters and its challenge', async () => {
    const pair = await createPkcePair();
    expect(pair.method).toBe('S256');
    expect(pair.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(pair.challenge).toBe(await pkceChallenge(pair.verifier));
    const other = await createPkcePair();
    expect(other.verifier).not.toBe(pair.verifier);
  });
});
