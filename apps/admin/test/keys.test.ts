import { describe, expect, it } from 'vitest';
import type { SigningKey } from '../src/api/types';
import {
  parseSchemaJson,
  revokeButtonId,
  roleLabel,
  SCHEMA_ID,
  SCHEMA_TEMPLATE,
  schemaTraits,
  sortSigningKeys,
  tenantErrorField,
  tenantErrorTexts,
  toApiKeyRequest,
  type ApiKeyValues,
} from '../src/keys';
import { parseHash, routeHref, type Route } from '../src/router';

describe('the routes of the key pages', () => {
  const routes: Array<[string, Route]> = [
    ['#/tenants/ten_1/schemas', { name: 'schemas', tenantId: 'ten_1' }],
    ['#/tenants/ten_1/schemas/new', { name: 'schema-new', tenantId: 'ten_1' }],
    ['#/tenants/ten_1/schemas/sch_default', { name: 'schema', tenantId: 'ten_1', schemaId: 'sch_default' }],
    ['#/tenants/ten_1/keys', { name: 'signing-keys', tenantId: 'ten_1' }],
    ['#/api-keys', { name: 'api-keys' }],
    ['#/api-keys/new', { name: 'api-key-new' }],
  ];

  it.each(routes)('%s gives its route, and the route gives the same href', (hash, route) => {
    expect(parseHash(hash)).toEqual(route);
    expect(routeHref(route)).toBe(hash);
  });

  it('refuses the paths that are not pages', () => {
    for (const hash of ['#/api-keys/key_1', '#/api-keys/new/x', '#/tenants/ten_1/keys/rotate', '#/tenants/ten_1/schemas/sch_1/x']) {
      expect(parseHash(hash), hash).toEqual({ name: 'not-found' });
    }
  });

  it('encodes the IDs in the href', () => {
    expect(routeHref({ name: 'schema', tenantId: 'ten 1', schemaId: 'sch_a/b' })).toBe('#/tenants/ten%201/schemas/sch_a%2Fb');
    expect(parseHash('#/tenants/ten%201/schemas/sch_a%2Fb')).toEqual({ name: 'schema', tenantId: 'ten 1', schemaId: 'sch_a/b' });
  });
});

describe('parseSchemaJson', () => {
  it('accepts a JSON object, also the template of the form', () => {
    expect(parseSchemaJson('{"type":"object"}')).toEqual({ ok: true, value: { type: 'object' } });
    expect(parseSchemaJson(SCHEMA_TEMPLATE).ok).toBe(true);
  });

  it('gives the cause of each refusal', () => {
    expect(parseSchemaJson('  \n')).toEqual({ ok: false, error: 'empty' });
    expect(parseSchemaJson('{"type":')).toEqual({ ok: false, error: 'syntax' });
    expect(parseSchemaJson('[]')).toEqual({ ok: false, error: 'notObject' });
    expect(parseSchemaJson('null')).toEqual({ ok: false, error: 'notObject' });
    expect(parseSchemaJson('"text"')).toEqual({ ok: false, error: 'notObject' });
  });
});

describe('SCHEMA_ID', () => {
  it('follows the pattern of admin.yaml', () => {
    expect(SCHEMA_ID.test('sch_default')).toBe(true);
    expect(SCHEMA_ID.test('sch_Customer_2')).toBe(true);
    for (const id of ['default', 'sch_', 'sch-x', 'sch_a b', 'SCH_x']) expect(SCHEMA_ID.test(id), id).toBe(false);
  });
});

describe('schemaTraits', () => {
  it('lists the top-level properties with their type, format, required flag and identifier', () => {
    const schema = {
      type: 'object',
      properties: {
        email: { type: 'string', format: 'email', 'x-oathid': { identifier: 'email', verifiable: true } },
        name: { type: 'string' },
        phone: { type: ['string', 'null'] },
        address: { type: 'object', properties: { city: { type: 'string' } } },
        anything: true,
      },
      required: ['email', 'address', 7],
    };
    expect(schemaTraits(schema)).toEqual([
      { name: 'email', type: 'string', format: 'email', required: true, identifier: 'email' },
      { name: 'name', type: 'string', format: '', required: false, identifier: '' },
      { name: 'phone', type: 'string, null', format: '', required: false, identifier: '' },
      { name: 'address', type: 'object', format: '', required: true, identifier: '' },
      { name: 'anything', type: '', format: '', required: false, identifier: '' },
    ]);
  });

  it('gives no traits for a schema without properties', () => {
    expect(schemaTraits({ type: 'object' })).toEqual([]);
    expect(schemaTraits(null)).toEqual([]);
    expect(schemaTraits({ properties: [] })).toEqual([]);
  });
});

describe('sortSigningKeys', () => {
  const key = (kid: string, state: SigningKey['state'], alg: SigningKey['alg']): SigningKey => ({
    kid,
    state,
    alg,
    created_at: '2026-12-01T00:00:00Z',
    public_jwk: {},
  });

  it('sorts by state (current, next, previous, retired), then by algorithm, and keeps the input', () => {
    const keys = [
      key('p-rs', 'previous', 'RS256'),
      key('n-rs', 'next', 'RS256'),
      key('c-rs', 'current', 'RS256'),
      key('c-es', 'current', 'ES256'),
      key('r-es', 'retired', 'ES256'),
    ];
    expect(sortSigningKeys(keys).map((k) => k.kid)).toEqual(['c-es', 'c-rs', 'n-rs', 'p-rs', 'r-es']);
    expect(keys[0]!.kid).toBe('p-rs');
  });
});

describe('the API key form', () => {
  it('sends ["*"] for all tenants and the selected tenants for selected tenants, for a role that is not owner', () => {
    expect(toApiKeyRequest({ name: ' Support ', role: 'support_agent', access: 'selected', tenant_ids: ['ten_1', 'ten_2'] })).toEqual({
      name: 'Support',
      role: 'support_agent',
      tenant_ids: ['ten_1', 'ten_2'],
    });
    for (const role of ['tenant_admin', 'support_agent', 'auditor'] as const) {
      expect(toApiKeyRequest({ name: 'All', role, access: 'all', tenant_ids: ['ten_1'] }), role).toEqual({ name: 'All', role, tenant_ids: ['*'] });
    }
  });

  it('sends no tenants for an owner key', () => {
    expect(toApiKeyRequest({ name: 'Root', role: 'owner', access: 'selected', tenant_ids: ['ten_1'] })).toEqual({ name: 'Root', role: 'owner' });
    expect(toApiKeyRequest({ name: 'Root', role: 'owner', access: 'all', tenant_ids: [] })).toEqual({ name: 'Root', role: 'owner' });
  });

  it('puts an error of the API on tenant_ids on a field that the form shows', () => {
    const values = (role: ApiKeyValues['role'], access: ApiKeyValues['access']): ApiKeyValues => ({ name: 'Key', role, access, tenant_ids: [] });
    expect(tenantErrorField(values('auditor', 'selected'))).toBe('tenant_ids');
    expect(tenantErrorField(values('auditor', 'all'))).toBe('access');
    expect(tenantErrorField(values('owner', 'selected'))).toBe('role');
    expect(tenantErrorField(values('owner', 'all'))).toBe('role');
  });

  it('has a text for the codes required and not_permitted of the API on tenant_ids', () => {
    expect(tenantErrorTexts()).toEqual({
      required: 'Select one or more tenants, or select all tenants.',
      not_permitted: 'All tenants cannot be together with a tenant ID. Select all tenants, or select one or more tenants.',
    });
  });

  it('has a label for each role, and shows an unknown role as data', () => {
    expect(roleLabel('tenant_admin')).toBe('Tenant admin');
    expect(roleLabel('billing')).toBe('billing');
  });
});

describe('revokeButtonId', () => {
  it('keeps a usual key ID, and gives different IDs to different keys', () => {
    expect(revokeButtonId('key_01JF6Y')).toBe('revoke-key_01JF6Y');
    const ids = ['key.1', 'key_1', 'key-1', 'key-2e-1', 'key 1'].map(revokeButtonId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
