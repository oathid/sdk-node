import { describe, expect, it } from 'vitest';
import { isHost } from '../src/hosts';

describe('the domain of a tenant', () => {
  it('accepts a host with an optional port, also an internationalized domain', () => {
    for (const value of ['id.example.com', 'ID.Example.COM', 'id.example.com:8443', '127.0.0.1', 'bücher.example', 'İ.example', 'пример.испытание:8443', 'xn--i-9bb.example']) {
      expect(isHost(value), value).toBe(true);
    }
  });

  it('refuses a scheme, a path, a space, a user and an incorrect port', () => {
    for (const value of ['https://id.example.com', 'id.example.com/path', 'id example.com', 'ada@id.example.com', 'id.example.com:', 'id.example.com:123456', 'id_example.com', '']) {
      expect(isHost(value), value).toBe(false);
    }
  });
});
