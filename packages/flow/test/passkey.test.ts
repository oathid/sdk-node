import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PasskeyError,
  base64urlToBuffer,
  bufferToBase64url,
  createPasskey,
  creationOptionsFromJSON,
  credentialToJSON,
  credentialToJSONFallback,
  getPasskey,
  isConditionalMediationAvailable,
  isCreationOptions,
  parseRequestOptions,
  passkeyCeremony,
  requestOptionsFromJSON,
  runPasskeyNode,
  toPasskeyError,
  type PasskeyCreationOptionsJSON,
  type PasskeyRequestOptionsJSON,
} from '../src/index.js';

const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const b64 = (...values: number[]) => bufferToBase64url(new Uint8Array(values));

const creation: PasskeyCreationOptionsJSON = {
  rp: { id: 'localhost', name: 'OathId' },
  user: { id: b64(1, 2, 3), name: 'ada@example.com', displayName: 'Ada' },
  challenge: b64(9, 9, 9, 9),
  pubKeyCredParams: [
    { type: 'public-key', alg: -7 },
    { type: 'public-key', alg: -257 },
  ],
  excludeCredentials: [{ id: b64(7, 7), type: 'public-key', transports: ['internal'] }],
  authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  hints: ['client-device'],
};

const request: PasskeyRequestOptionsJSON = {
  challenge: b64(4, 5, 6),
  rpId: 'localhost',
  allowCredentials: [{ id: b64(8), type: 'public-key' }],
  userVerification: 'preferred',
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('options from JSON (fallback)', () => {
  it('converts the binary members of creation options', () => {
    const options = creationOptionsFromJSON(creation);
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(new Uint8Array([9, 9, 9, 9]));
    expect(new Uint8Array(options.user.id as ArrayBuffer)).toEqual(new Uint8Array([1, 2, 3]));
    expect(new Uint8Array(options.excludeCredentials![0]!.id as ArrayBuffer)).toEqual(new Uint8Array([7, 7]));
    expect(options.excludeCredentials![0]!.transports).toEqual(['internal']);
    expect(options.user.name).toBe('ada@example.com');
    expect(options.pubKeyCredParams).toHaveLength(2);
    expect(options.rp).toEqual({ id: 'localhost', name: 'OathId' });
  });

  it('converts the binary members of request options', () => {
    const options = requestOptionsFromJSON(request);
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(new Uint8Array([4, 5, 6]));
    expect(new Uint8Array(options.allowCredentials![0]!.id as ArrayBuffer)).toEqual(new Uint8Array([8]));
    expect(options.rpId).toBe('localhost');
  });

  it('does not change the JSON input', () => {
    const copy = structuredClone(creation);
    creationOptionsFromJSON(creation);
    expect(creation).toEqual(copy);
  });

  it('uses the browser parse function when it exists', () => {
    const parsed = { challenge: bytes(1) };
    const parseRequestOptionsFromJSON = vi.fn(() => parsed);
    vi.stubGlobal('PublicKeyCredential', Object.assign(function PublicKeyCredential() {}, { parseRequestOptionsFromJSON }));
    expect(parseRequestOptions(request)).toBe(parsed);
    expect(parseRequestOptionsFromJSON).toHaveBeenCalledWith(request);
  });
});

describe('isCreationOptions', () => {
  it('selects create or get from the options', () => {
    expect(isCreationOptions(creation)).toBe(true);
    expect(isCreationOptions(request)).toBe(false);
  });
});

const attestationCredential = () => ({
  id: b64(5, 6),
  rawId: bytes(5, 6),
  type: 'public-key',
  authenticatorAttachment: 'platform',
  getClientExtensionResults: () => ({ credProps: { rk: true }, prf: { results: { first: bytes(1, 1) } } }),
  response: {
    clientDataJSON: bytes(123, 125),
    attestationObject: bytes(0xa0),
    getTransports: () => ['internal', 'hybrid'],
    getPublicKeyAlgorithm: () => -7,
    getPublicKey: () => bytes(4, 4),
    getAuthenticatorData: () => bytes(2, 2),
  },
});

const assertionCredential = () => ({
  id: b64(5, 6),
  rawId: bytes(5, 6),
  type: 'public-key',
  authenticatorAttachment: null,
  getClientExtensionResults: () => ({}),
  response: {
    clientDataJSON: bytes(123, 125),
    authenticatorData: bytes(3),
    signature: bytes(0x30, 0x45),
    userHandle: bytes(1, 2, 3),
  },
});

describe('credential to JSON (fallback)', () => {
  it('converts a registration credential', () => {
    expect(credentialToJSONFallback(attestationCredential())).toEqual({
      id: b64(5, 6),
      rawId: b64(5, 6),
      type: 'public-key',
      authenticatorAttachment: 'platform',
      clientExtensionResults: { credProps: { rk: true }, prf: { results: { first: b64(1, 1) } } },
      response: {
        clientDataJSON: b64(123, 125),
        attestationObject: b64(0xa0),
        transports: ['internal', 'hybrid'],
        publicKeyAlgorithm: -7,
        publicKey: b64(4, 4),
        authenticatorData: b64(2, 2),
      },
    });
  });

  it('converts an authentication credential', () => {
    expect(credentialToJSONFallback(assertionCredential())).toEqual({
      id: b64(5, 6),
      rawId: b64(5, 6),
      type: 'public-key',
      authenticatorAttachment: null,
      clientExtensionResults: {},
      response: {
        clientDataJSON: b64(123, 125),
        authenticatorData: b64(3),
        signature: b64(0x30, 0x45),
        userHandle: b64(1, 2, 3),
      },
    });
  });

  it('gives a null user handle when the authenticator sends none', () => {
    const credential = assertionCredential();
    (credential.response as { userHandle: ArrayBuffer | null }).userHandle = null;
    expect((credentialToJSONFallback(credential).response as { userHandle: unknown }).userHandle).toBeNull();
  });

  it('round-trips the binary values', () => {
    const json = credentialToJSONFallback(assertionCredential());
    expect(new Uint8Array(base64urlToBuffer(json.response.clientDataJSON))).toEqual(new Uint8Array([123, 125]));
  });
});

describe('credentialToJSON', () => {
  it('uses toJSON of the browser when the result is correct', () => {
    const native = { id: 'x', rawId: 'x', type: 'public-key', response: { clientDataJSON: 'e30' }, clientExtensionResults: {} };
    const credential = { ...assertionCredential(), toJSON: () => native };
    expect(credentialToJSON(credential)).toBe(native);
  });

  it('uses the fallback when toJSON throws', () => {
    const credential = {
      ...assertionCredential(),
      toJSON: () => {
        throw new TypeError('Illegal invocation');
      },
    };
    expect(credentialToJSON(credential).rawId).toBe(b64(5, 6));
  });

  it('uses the fallback when toJSON returns an incorrect object', () => {
    const credential = { ...assertionCredential(), toJSON: () => ({}) };
    expect(credentialToJSON(credential).rawId).toBe(b64(5, 6));
  });
});

describe('toPasskeyError', () => {
  it.each([
    ['NotAllowedError', 'passkey_cancelled'],
    ['AbortError', 'passkey_aborted'],
    ['InvalidStateError', 'passkey_exists'],
    ['SecurityError', 'passkey_security'],
    ['NotSupportedError', 'passkey_unsupported'],
    ['UnknownError', 'passkey_failed'],
  ])('maps %s to %s', (name, code) => {
    const error = toPasskeyError(new DOMException('x', name));
    expect(error).toBeInstanceOf(PasskeyError);
    expect(error.code).toBe(code);
  });
});

function stubWebAuthn(options: { conditional?: boolean; create?: unknown; get?: unknown } = {}) {
  const create = vi.fn(async () => options.create ?? attestationCredential());
  const get = vi.fn(async () => options.get ?? assertionCredential());
  vi.stubGlobal(
    'PublicKeyCredential',
    Object.assign(function PublicKeyCredential() {}, {
      isConditionalMediationAvailable: async () => options.conditional ?? false,
    }),
  );
  vi.stubGlobal('navigator', { credentials: { create, get } });
  return { create, get };
}

describe('ceremonies', () => {
  it('throws passkey_unsupported when the browser has no WebAuthn', async () => {
    vi.stubGlobal('PublicKeyCredential', undefined);
    await expect(getPasskey(request)).rejects.toMatchObject({ code: 'passkey_unsupported' });
    await expect(isConditionalMediationAvailable()).resolves.toBe(false);
  });

  it('creates a passkey with converted options and returns JSON', async () => {
    const { create } = stubWebAuthn();
    const controller = new AbortController();
    const json = await createPasskey(creation, { signal: controller.signal });
    expect(json.response).toHaveProperty('attestationObject', b64(0xa0));
    const call = create.mock.calls[0] as unknown as [CredentialCreationOptions];
    expect(call[0].signal).toBe(controller.signal);
    expect(new Uint8Array(call[0].publicKey!.challenge as ArrayBuffer)).toEqual(new Uint8Array([9, 9, 9, 9]));
  });

  it('gets a passkey with conditional mediation when the browser supports it', async () => {
    const { get } = stubWebAuthn({ conditional: true });
    const json = await getPasskey(request, { mediation: 'conditional' });
    expect(json.response).toHaveProperty('signature', b64(0x30, 0x45));
    const call = get.mock.calls[0] as unknown as [CredentialRequestOptions];
    expect(call[0].mediation).toBe('conditional');
  });

  it('refuses conditional mediation when the browser does not support it', async () => {
    const { get } = stubWebAuthn({ conditional: false });
    await expect(getPasskey(request, { mediation: 'conditional' })).rejects.toMatchObject({ code: 'passkey_unsupported' });
    expect(get).not.toHaveBeenCalled();
  });

  it('maps a cancel by the person to passkey_cancelled', async () => {
    stubWebAuthn();
    vi.stubGlobal('navigator', {
      credentials: {
        get: async () => {
          throw new DOMException('The operation was not allowed.', 'NotAllowedError');
        },
      },
    });
    await expect(getPasskey(request)).rejects.toMatchObject({ code: 'passkey_cancelled' });
  });

  it('uses the ceremony member of the node before the form of the options', () => {
    expect(passkeyCeremony({ type: 'passkey', name: 'p', ceremony: 'create', options: request })).toBe('create');
    expect(passkeyCeremony({ type: 'passkey', name: 'p', ceremony: 'get', options: creation })).toBe('get');
    expect(passkeyCeremony({ type: 'passkey', name: 'p', options: creation })).toBe('create');
    expect(passkeyCeremony({ type: 'passkey', name: 'p', options: request })).toBe('get');
  });

  it('runs create or get from a passkey node', async () => {
    const { create, get } = stubWebAuthn();
    await runPasskeyNode({ type: 'passkey', name: 'passkey', options: creation });
    await runPasskeyNode({ type: 'passkey', name: 'passkey', options: request });
    expect(create).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
