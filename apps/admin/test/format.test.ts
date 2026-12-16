import { describe, expect, it } from 'vitest';
import { authMethodLabel } from '../src/format';

describe('authMethodLabel', () => {
  it('gives a label for each token endpoint authentication method of the contract', () => {
    expect(authMethodLabel('none')).toBe('None (public client with PKCE)');
    expect(authMethodLabel('client_secret_basic')).toBe('Client secret (HTTP Basic)');
    expect(authMethodLabel('client_secret_post')).toBe('Client secret (form body)');
    expect(authMethodLabel('private_key_jwt')).toBe('Private key JWT');
  });

  it('shows an unknown method as its value', () => {
    expect(authMethodLabel('tls_client_auth')).toBe('tls_client_auth');
  });
});
