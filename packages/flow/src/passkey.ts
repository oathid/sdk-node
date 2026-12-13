import { base64urlToBuffer, bufferToBase64url } from './base64url.js';
import { PasskeyError } from './errors.js';
import type {
  AuthenticationResponseJSON,
  PasskeyCreationOptionsJSON,
  PasskeyNode,
  PasskeyRequestOptionsJSON,
  PasskeyResponseJSON,
  RegistrationResponseJSON,
} from './types.js';

/* The static parse functions of WebAuthn Level 3. Old browsers do not have them. */
interface PublicKeyCredentialStatics {
  parseCreationOptionsFromJSON?: (json: unknown) => PublicKeyCredentialCreationOptions;
  parseRequestOptionsFromJSON?: (json: unknown) => PublicKeyCredentialRequestOptions;
  isConditionalMediationAvailable?: () => Promise<boolean>;
  isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
}

function statics(): PublicKeyCredentialStatics | undefined {
  const ctor = (globalThis as { PublicKeyCredential?: unknown }).PublicKeyCredential;
  return typeof ctor === 'function' ? (ctor as unknown as PublicKeyCredentialStatics) : undefined;
}

function credentialsApi(): CredentialsContainer | undefined {
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  return nav?.credentials;
}

/** Return true if the browser has WebAuthn. */
export function isPasskeySupported(): boolean {
  return statics() !== undefined && typeof credentialsApi()?.get === 'function';
}

/** Return true if the browser can show passkeys in the autofill of a field (conditional mediation). */
export async function isConditionalMediationAvailable(): Promise<boolean> {
  const s = statics();
  if (!s || typeof s.isConditionalMediationAvailable !== 'function') {
    return false;
  }
  try {
    return await s.isConditionalMediationAvailable.call(s);
  } catch {
    return false;
  }
}

/** Return true if the options are for a registration (`navigator.credentials.create`). */
export function isCreationOptions(
  options: PasskeyCreationOptionsJSON | PasskeyRequestOptionsJSON,
): options is PasskeyCreationOptionsJSON {
  return typeof (options as PasskeyCreationOptionsJSON).user === 'object' && 'pubKeyCredParams' in options;
}

/** Return the ceremony of a passkey node. Use `ceremony` if the server sends it, else the form of the options. */
export function passkeyCeremony(node: PasskeyNode): 'get' | 'create' {
  if (node.ceremony === 'create') {
    return 'create';
  }
  if (node.ceremony === 'get') {
    return 'get';
  }
  return isCreationOptions(node.options) ? 'create' : 'get';
}

/** Fallback conversion of creation options from JSON, for browsers without `parseCreationOptionsFromJSON`. */
export function creationOptionsFromJSON(json: PasskeyCreationOptionsJSON): PublicKeyCredentialCreationOptions {
  const options: Record<string, unknown> = {
    ...json,
    challenge: base64urlToBuffer(json.challenge),
    user: { ...json.user, id: base64urlToBuffer(json.user.id) },
  };
  if (json.excludeCredentials) {
    options.excludeCredentials = json.excludeCredentials.map((c) => ({ ...c, id: base64urlToBuffer(c.id) }));
  }
  return options as unknown as PublicKeyCredentialCreationOptions;
}

/** Fallback conversion of request options from JSON, for browsers without `parseRequestOptionsFromJSON`. */
export function requestOptionsFromJSON(json: PasskeyRequestOptionsJSON): PublicKeyCredentialRequestOptions {
  const options: Record<string, unknown> = {
    ...json,
    challenge: base64urlToBuffer(json.challenge),
  };
  if (json.allowCredentials) {
    options.allowCredentials = json.allowCredentials.map((c) => ({ ...c, id: base64urlToBuffer(c.id) }));
  }
  return options as unknown as PublicKeyCredentialRequestOptions;
}

/** Convert creation options from JSON. Use the browser function if it exists. */
export function parseCreationOptions(json: PasskeyCreationOptionsJSON): PublicKeyCredentialCreationOptions {
  const s = statics();
  if (s && typeof s.parseCreationOptionsFromJSON === 'function') {
    return s.parseCreationOptionsFromJSON.call(s, json);
  }
  return creationOptionsFromJSON(json);
}

/** Convert request options from JSON. Use the browser function if it exists. */
export function parseRequestOptions(json: PasskeyRequestOptionsJSON): PublicKeyCredentialRequestOptions {
  const s = statics();
  if (s && typeof s.parseRequestOptionsFromJSON === 'function') {
    return s.parseRequestOptionsFromJSON.call(s, json);
  }
  return requestOptionsFromJSON(json);
}

/* Convert binary values in extension results to base64url. */
function extensionsToJSON(value: unknown): unknown {
  if (value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    return bufferToBase64url(value as ArrayBuffer | ArrayBufferView);
  }
  if (Array.isArray(value)) {
    return value.map(extensionsToJSON);
  }
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = extensionsToJSON(v);
    }
    return out;
  }
  return value;
}

interface CredentialLike {
  id: string;
  rawId: ArrayBuffer;
  type: string;
  authenticatorAttachment?: string | null;
  response: object;
  getClientExtensionResults?: () => unknown;
  toJSON?: () => unknown;
}

interface AttestationLike {
  clientDataJSON: ArrayBuffer;
  attestationObject: ArrayBuffer;
  getTransports?: () => string[];
  getPublicKeyAlgorithm?: () => number;
  getPublicKey?: () => ArrayBuffer | null;
  getAuthenticatorData?: () => ArrayBuffer;
}

interface AssertionLike {
  clientDataJSON: ArrayBuffer;
  authenticatorData: ArrayBuffer;
  signature: ArrayBuffer;
  userHandle?: ArrayBuffer | null;
}

/** Fallback conversion of a credential to its JSON form, for browsers without `toJSON`. */
export function credentialToJSONFallback(credential: CredentialLike): PasskeyResponseJSON {
  const base = {
    id: credential.id,
    rawId: bufferToBase64url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? null,
    clientExtensionResults: (extensionsToJSON(credential.getClientExtensionResults?.() ?? {}) ??
      {}) as Record<string, unknown>,
  };
  if ('attestationObject' in credential.response) {
    const r = credential.response as AttestationLike;
    const response: RegistrationResponseJSON['response'] = {
      clientDataJSON: bufferToBase64url(r.clientDataJSON),
      attestationObject: bufferToBase64url(r.attestationObject),
      transports: r.getTransports?.() ?? [],
    };
    const alg = r.getPublicKeyAlgorithm?.();
    if (typeof alg === 'number') {
      response.publicKeyAlgorithm = alg;
    }
    const key = r.getPublicKey?.();
    if (key) {
      response.publicKey = bufferToBase64url(key);
    }
    const data = r.getAuthenticatorData?.();
    if (data) {
      response.authenticatorData = bufferToBase64url(data);
    }
    return { ...base, response } satisfies RegistrationResponseJSON;
  }
  const r = credential.response as AssertionLike;
  return {
    ...base,
    response: {
      clientDataJSON: bufferToBase64url(r.clientDataJSON),
      authenticatorData: bufferToBase64url(r.authenticatorData),
      signature: bufferToBase64url(r.signature),
      userHandle: r.userHandle ? bufferToBase64url(r.userHandle) : null,
    },
  } satisfies AuthenticationResponseJSON;
}

/** Convert a credential to its JSON form. Use `toJSON` of the browser if it operates correctly. */
export function credentialToJSON(credential: CredentialLike): PasskeyResponseJSON {
  if (typeof credential.toJSON === 'function') {
    try {
      const json = credential.toJSON() as PasskeyResponseJSON;
      if (json && typeof json === 'object' && typeof json.rawId === 'string' && json.response) {
        return json;
      }
    } catch {
      /* Some password managers replace the credential object. Use the fallback. */
    }
  }
  return credentialToJSONFallback(credential);
}

/** Map a WebAuthn exception to a passkey error. */
export function toPasskeyError(error: unknown): PasskeyError {
  if (error instanceof PasskeyError) {
    return error;
  }
  const name = (error as { name?: string } | null)?.name;
  switch (name) {
    case 'NotAllowedError':
      return new PasskeyError('passkey_cancelled', 'The passkey request was cancelled or it timed out.', error);
    case 'AbortError':
      return new PasskeyError('passkey_aborted', 'The passkey request was stopped.', error);
    case 'InvalidStateError':
      return new PasskeyError('passkey_exists', 'This device has a passkey for this account.', error);
    case 'SecurityError':
      return new PasskeyError('passkey_security', 'The browser refused the passkey request for this site.', error);
    case 'NotSupportedError':
      return new PasskeyError('passkey_unsupported', 'This device cannot use passkeys of this type.', error);
    default:
      return new PasskeyError('passkey_failed', 'The passkey request failed.', error);
  }
}

export interface PasskeyCeremonyOptions {
  /** Stop the ceremony, for example when the person selects a different method. */
  signal?: AbortSignal;
  /** The mediation of a get request. `conditional` shows passkeys in the autofill. */
  mediation?: CredentialMediationRequirement;
}

/** Make a new passkey (registration ceremony). */
export async function createPasskey(
  options: PasskeyCreationOptionsJSON,
  ceremony: PasskeyCeremonyOptions = {},
): Promise<RegistrationResponseJSON> {
  const api = credentialsApi();
  if (!isPasskeySupported() || !api) {
    throw new PasskeyError('passkey_unsupported', 'This browser cannot use passkeys.');
  }
  try {
    const request: CredentialCreationOptions = { publicKey: parseCreationOptions(options) };
    if (ceremony.signal) {
      request.signal = ceremony.signal;
    }
    const credential = await api.create(request);
    if (!credential) {
      throw new PasskeyError('passkey_failed', 'The browser returned no passkey.');
    }
    return credentialToJSON(credential as unknown as CredentialLike) as RegistrationResponseJSON;
  } catch (error) {
    throw toPasskeyError(error);
  }
}

/** Sign in with a passkey (authentication ceremony). */
export async function getPasskey(
  options: PasskeyRequestOptionsJSON,
  ceremony: PasskeyCeremonyOptions = {},
): Promise<AuthenticationResponseJSON> {
  const api = credentialsApi();
  if (!isPasskeySupported() || !api) {
    throw new PasskeyError('passkey_unsupported', 'This browser cannot use passkeys.');
  }
  if (ceremony.mediation === 'conditional' && !(await isConditionalMediationAvailable())) {
    throw new PasskeyError('passkey_unsupported', 'This browser cannot show passkeys in the autofill.');
  }
  try {
    const request: CredentialRequestOptions = { publicKey: parseRequestOptions(options) };
    if (ceremony.mediation) {
      request.mediation = ceremony.mediation;
    }
    if (ceremony.signal) {
      request.signal = ceremony.signal;
    }
    const credential = await api.get(request);
    if (!credential) {
      throw new PasskeyError('passkey_failed', 'The browser returned no passkey.');
    }
    return credentialToJSON(credential as unknown as CredentialLike) as AuthenticationResponseJSON;
  } catch (error) {
    throw toPasskeyError(error);
  }
}

/**
 * Do the ceremony of a passkey node. The node options select create or get.
 * Give `mediation: 'conditional'` to start the autofill request of the node.
 */
export function runPasskeyNode(node: PasskeyNode, ceremony: PasskeyCeremonyOptions = {}): Promise<PasskeyResponseJSON> {
  if (passkeyCeremony(node) === 'create') {
    return createPasskey(node.options as PasskeyCreationOptionsJSON, { ...(ceremony.signal ? { signal: ceremony.signal } : {}) });
  }
  return getPasskey(node.options as PasskeyRequestOptionsJSON, ceremony);
}
