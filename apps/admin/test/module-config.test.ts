import { describe, expect, it } from 'vitest';
import { applyMergePatch } from '../src/api/merge-patch';
import { isFullTenant, type FlowDefinition, type Module, type Tenant, type TenantSummary } from '../src/api/types';
import { FLOW_METHODS, methodList } from '../src/flow-definitions';
import {
  changeModule,
  configFieldId,
  configGroupId,
  constraintHint,
  fieldError,
  moduleFieldId,
  moduleFieldIds,
  modulePointers,
  modulesPatch,
  moduleValues,
  schemaForm,
  slotsOf,
  tenantWarnings,
  validateModules,
  warningText,
  type SchemaField,
} from '../src/module-config';
import { flowDefinitionRequest, toValues as flowValues } from '../src/pages/FlowDefinitionPage';
import { MAX_SECRET_BYTES, validateSecret } from '../src/pages/SecretsPage';
import { parseHash, routeHref } from '../src/router';

// The tests of oathid/sdk-node#79: the form of a module configuration from its JSON Schema,
// and the merge patch of the tenant. Also the tenant warnings, the secret form and the new
// members of the flow definitions.

/** A schema with each keyword that the form supports, a secret, and two members that it does not support. */
const HTTP_SCHEMA = {
  type: 'object',
  properties: {
    url: { type: 'string', format: 'uri', title: 'Endpoint URL', description: 'The URL of the SMS gateway.', 'x-oathid-host': true },
    sender: { type: 'string', minLength: 3, maxLength: 11, pattern: '^[A-Za-z0-9]+$', default: 'OathID' },
    contact: { type: 'string', format: 'email' },
    timeout_ms: { type: 'integer', minimum: 100, maximum: 10000, default: 2000 },
    rate: { type: 'number', minimum: 0.5 },
    retry: { type: 'boolean', default: true },
    region: { type: 'string', enum: ['eu', 'us', 'ap'] },
    token: { type: 'string', 'x-oathid-secret': true, title: 'API token' },
    headers: { type: 'object', properties: { a: { type: 'string' } } },
    tags: { type: 'array', items: { type: 'string' } },
  },
  required: ['url', 'token', 'region'],
};

const TWILIO_SCHEMA = {
  type: 'object',
  properties: {
    account_sid: { type: 'string', title: 'Account SID' },
    auth_token: { type: 'string', 'x-oathid-secret': true },
  },
  required: ['account_sid', 'auth_token'],
};

function module(id: string, slot: string | null, extra: Partial<Module> = {}): Module {
  return { id, slot, name: id, interface: 'x/v1', built_in: false, permitted: true, config_schema: null, ...extra };
}

const CATALOG: Module[] = [
  module('keys.local', 'keys.driver', { built_in: true }),
  module('sms.console', 'sms.provider', { permitted: false }),
  module('sms.http', 'sms.provider', { config_schema: HTTP_SCHEMA }),
  module('sms.twilio', 'sms.provider', { config_schema: TWILIO_SCHEMA }),
  module('sms.none', 'sms.provider'),
  module('social.google', null),
  module('email.smtp', 'email.sender', { built_in: true }),
];

const SLOTS = slotsOf(CATALOG);
const SMS = SLOTS.find((slot) => slot.slot === 'sms.provider')!;

function tenant(settings: Record<string, unknown>, extra: Partial<Tenant> = {}): Tenant {
  return {
    id: 'ten_1',
    slug: 'acme',
    name: 'Acme',
    issuer: 'https://id.example.com',
    ui_url: 'https://id.example.com',
    settings,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    ...extra,
  };
}

const TWILIO_TENANT = tenant({
  modules: { 'keys.driver': 'keys.local', 'sms.provider': 'sms.twilio', 'email.sender': 'email.smtp' },
  module_config: { 'sms.provider': { account_sid: 'AC123', auth_token: 'twilio_token', legacy: 'keep' } },
});

const field = (name: string): SchemaField => schemaForm(HTTP_SCHEMA).fields.find((f) => f.name === name)!;

describe('schemaForm', () => {
  it('makes a field of each member with a supported type, and lists the other members', () => {
    const form = schemaForm(HTTP_SCHEMA);
    expect(form.fields.map((f) => [f.name, f.kind])).toEqual([
      ['url', 'string'],
      ['sender', 'string'],
      ['contact', 'string'],
      ['timeout_ms', 'integer'],
      ['rate', 'number'],
      ['retry', 'boolean'],
      ['region', 'enum'],
      ['token', 'secret'],
    ]);
    expect(form.unsupported).toEqual(['headers', 'tags']);
  });

  it('reads each keyword', () => {
    expect(field('url')).toMatchObject({ required: true, format: 'uri', host: true, title: 'Endpoint URL', description: 'The URL of the SMS gateway.' });
    expect(field('contact').host).toBe(false);
    expect(field('sender')).toMatchObject({ required: false, minLength: 3, maxLength: 11, pattern: '^[A-Za-z0-9]+$', default: 'OathID' });
    expect(field('contact').format).toBe('email');
    expect(field('timeout_ms')).toMatchObject({ minimum: 100, maximum: 10000, default: 2000 });
    expect(field('rate').minimum).toBe(0.5);
    expect(field('retry').default).toBe(true);
    expect(field('region')).toMatchObject({ required: true, options: ['eu', 'us', 'ap'] });
    expect(field('token')).toMatchObject({ kind: 'secret', required: true, title: 'API token' });
  });

  it('ignores a default of a different type, and a nullable type gives its other type', () => {
    const form = schemaForm({ properties: { a: { type: ['integer', 'null'], default: 'x' }, b: { enum: [1, 2] } } });
    expect(form.fields.map((f) => [f.name, f.kind, f.default])).toEqual([
      ['a', 'integer', undefined],
      ['b', 'enum', undefined],
    ]);
  });

  it('gives no fields for a module without a schema', () => {
    expect(schemaForm(null)).toEqual({ fields: [], unsupported: [] });
    expect(schemaForm({ type: 'object' })).toEqual({ fields: [], unsupported: [] });
  });
});

describe('fieldError', () => {
  it('needs a value of a required member', () => {
    expect(fieldError(field('url'), '')).toBe('Type a value.');
    expect(fieldError(field('region'), '')).toBe('Select a value.');
    expect(fieldError(field('token'), '')).toBe('Select a value.');
    expect(fieldError(field('contact'), '')).toBeUndefined();
  });

  it('examines the type, the range, the length, the pattern and the format', () => {
    expect(fieldError(field('timeout_ms'), '1.5')).toBe('Type a whole number.');
    expect(fieldError(field('timeout_ms'), '99')).toBe('The minimum is 100.');
    expect(fieldError(field('timeout_ms'), '10001')).toBe('The maximum is 10,000.');
    expect(fieldError(field('timeout_ms'), '2500')).toBeUndefined();
    expect(fieldError(field('rate'), 'abc')).toBe('Type a number.');
    expect(fieldError(field('rate'), '0.25')).toBe('The minimum is 0.5.');
    expect(fieldError(field('sender'), 'ab')).toBe('Type 3 characters or more.');
    expect(fieldError(field('sender'), 'abcdefghijkl')).toBe('Type 11 characters or fewer.');
    expect(fieldError(field('sender'), 'Acme-ID')).toBe('The value does not agree with the pattern ^[A-Za-z0-9]+$.');
    expect(fieldError(field('url'), 'sms.example.com')).toBe('Type a full URL, for example https://sms.example.com/send.');
    expect(fieldError(field('url'), 'https://sms.example.com/send')).toBeUndefined();
    expect(fieldError(field('contact'), 'ops')).toBe('Type an email address.');
    expect(fieldError(field('region'), 'mars')).toBe('Select a value of the list.');
    expect(fieldError(field('retry'), false)).toBeUndefined();
  });

  it('accepts a number with an exponent, and refuses a URL without a host', () => {
    expect(fieldError(field('rate'), '1e2')).toBeUndefined();
    expect(fieldError(field('rate'), '1e-7')).toBe('The minimum is 0.5.');
    expect(fieldError(field('url'), 'sms.example.com:8443/send')).toBe('Type a full URL, for example https://sms.example.com/send.');
    expect(fieldError(field('url'), 'ldaps://ldap.example.com')).toBeUndefined();
  });

  it('counts the length in code points, as JSON Schema does', () => {
    const sender = { ...field('sender'), pattern: undefined };
    expect(fieldError(sender, 'ab😀')).toBeUndefined();
    expect(fieldError(sender, 'abcdefghij😀')).toBeUndefined();
    expect(fieldError(sender, 'a😀')).toBe('Type 3 characters or more.');
  });
});

describe('the slots and the values of the form', () => {
  it('groups the modules by slot, and finds the built-in module', () => {
    expect(SLOTS.map((s) => [s.slot, s.modules.map((m) => m.id), s.builtIn?.id ?? null])).toEqual([
      ['keys.driver', ['keys.local'], 'keys.local'],
      ['sms.provider', ['sms.console', 'sms.http', 'sms.twilio', 'sms.none'], null],
      ['email.sender', ['email.smtp'], 'email.smtp'],
    ]);
  });

  it('shows the stored module and configuration, and the built-in module of a slot without a value', () => {
    const values = moduleValues(SLOTS, tenant({ modules: { 'sms.provider': 'sms.twilio' }, module_config: { 'sms.provider': { account_sid: 'AC1' } } }));
    expect(values).toEqual({
      'module-keys.driver': 'keys.local',
      'module-sms.provider': 'sms.twilio',
      'config-sms.provider-account_sid': 'AC1',
      'config-sms.provider-auth_token': '',
      'module-email.sender': 'email.smtp',
    });
    // A slot without a built-in module and without a value has no module.
    expect(moduleValues(SLOTS, tenant({}))['module-sms.provider']).toBe('');
  });

  it('shows the defaults of a new module, and the stored configuration after a return to the stored module', () => {
    const before = moduleValues(SLOTS, TWILIO_TENANT);
    const http = changeModule(before, SMS, 'sms.http', TWILIO_TENANT);
    expect(http['config-sms.provider-account_sid']).toBeUndefined();
    expect(http).toMatchObject({
      'module-sms.provider': 'sms.http',
      'config-sms.provider-url': '',
      'config-sms.provider-sender': 'OathID',
      'config-sms.provider-timeout_ms': '2000',
      'config-sms.provider-retry': true,
      'config-sms.provider-region': '',
      'config-sms.provider-token': '',
    });
    expect(changeModule(http, SMS, 'sms.twilio', TWILIO_TENANT)).toEqual(before);
  });

  it('gives the field IDs in the sequence of the page, and the field of each pointer of the server', () => {
    const ids = moduleFieldIds(SLOTS);
    expect(ids.slice(0, 4)).toEqual(['module-keys.driver', 'config-keys.driver', 'module-sms.provider', 'config-sms.provider']);
    expect(ids).toContain('config-sms.provider-account_sid');
    const pointers = modulePointers(SLOTS);
    expect(pointers['settings/modules/sms.provider']).toBe(moduleFieldId('sms.provider'));
    expect(pointers['settings/module_config/sms.provider']).toBe(configGroupId('sms.provider'));
    expect(pointers['settings/module_config/sms.provider/auth_token']).toBe(configFieldId('sms.provider', 'auth_token'));
  });

  it('examines only the configuration of the selected module of each slot', () => {
    const values = changeModule(moduleValues(SLOTS, TWILIO_TENANT), SMS, 'sms.http', TWILIO_TENANT);
    expect(validateModules(SLOTS, values)).toEqual({
      'config-sms.provider-url': 'Type a value.',
      'config-sms.provider-region': 'Select a value.',
      'config-sms.provider-token': 'Select a value.',
    });
    expect(validateModules(SLOTS, moduleValues(SLOTS, TWILIO_TENANT))).toEqual({});
  });

  it('gives a hint from the keywords of a member', () => {
    expect(constraintHint(field('timeout_ms'))).toBe('A whole number. The minimum is 100. The maximum is 10,000. Default: 2,000.');
    expect(constraintHint(field('token'))).toBe('The name of a secret of the tenant. The configuration holds the name only.');
    expect(constraintHint(field('url'))).toBe(
      'A full URL, for example https://sms.example.com/send. The module connects only to the host of this value. The server refuses a loopback, private or other special address, if the operator configuration does not let it use that network. It always refuses a link-local address.',
    );
  });
});

describe('modulesPatch', () => {
  it('gives an empty patch without a change', () => {
    expect(modulesPatch(SLOTS, TWILIO_TENANT, moduleValues(SLOTS, TWILIO_TENANT))).toEqual({});
  });

  it('gives only the changed member, and keeps the members that the form does not show', () => {
    const values = { ...moduleValues(SLOTS, TWILIO_TENANT), 'config-sms.provider-auth_token': 'twilio_token_2' };
    const patch = modulesPatch(SLOTS, TWILIO_TENANT, values);
    expect(patch).toEqual({ settings: { module_config: { 'sms.provider': { auth_token: 'twilio_token_2' } } } });
  });

  it('selects a different module: the patch removes the members of the old configuration with null', () => {
    let values = changeModule(moduleValues(SLOTS, TWILIO_TENANT), SMS, 'sms.http', TWILIO_TENANT);
    values = {
      ...values,
      'config-sms.provider-url': 'https://sms.example.com/send',
      'config-sms.provider-timeout_ms': '3000',
      'config-sms.provider-rate': '1.5',
      'config-sms.provider-retry': false,
      'config-sms.provider-region': 'eu',
      'config-sms.provider-token': 'sms_api_token',
    };
    const patch = modulesPatch(SLOTS, TWILIO_TENANT, values);
    expect(patch).toEqual({
      settings: {
        modules: { 'sms.provider': 'sms.http' },
        module_config: {
          'sms.provider': {
            account_sid: null,
            auth_token: null,
            legacy: null,
            url: 'https://sms.example.com/send',
            // The default of sender stays out: the module uses its default.
            timeout_ms: 3000,
            rate: 1.5,
            retry: false,
            region: 'eu',
            token: 'sms_api_token',
          },
        },
      },
    });
    // The server applies the merge patch: the result is the configuration of the new module.
    const after = applyMergePatch(TWILIO_TENANT.settings, patch.settings) as Tenant['settings'];
    expect(after.module_config?.['sms.provider']).toEqual({
      url: 'https://sms.example.com/send',
      timeout_ms: 3000,
      rate: 1.5,
      retry: false,
      region: 'eu',
      token: 'sms_api_token',
    });
  });

  it('removes the configuration of a slot with null when the new module has no configuration', () => {
    const values = changeModule(moduleValues(SLOTS, TWILIO_TENANT), SMS, 'sms.none', TWILIO_TENANT);
    expect(modulesPatch(SLOTS, TWILIO_TENANT, values)).toEqual({
      settings: { modules: { 'sms.provider': 'sms.none' }, module_config: { 'sms.provider': null } },
    });
  });

  it('removes an optional member with null when the person clears its field', () => {
    const stored = tenant({
      modules: { 'sms.provider': 'sms.http' },
      module_config: { 'sms.provider': { url: 'https://a.example.com', region: 'us', token: 'tok', contact: 'ops@example.com', sender: 'OathID' } },
    });
    const values = { ...moduleValues(SLOTS, stored), 'config-sms.provider-contact': '', 'config-sms.provider-sender': 'Acme' };
    expect(modulesPatch(SLOTS, stored, values)).toEqual({ settings: { module_config: { 'sms.provider': { contact: null, sender: 'Acme' } } } });
  });

  it('keeps a stored value that the person did not change, also a value of a different type', () => {
    const stored = tenant({
      modules: { 'sms.provider': 'sms.http' },
      module_config: { 'sms.provider': { url: 'https://a.example.com', region: 'us', token: 'tok', retry: 'yes', sender: 42, rate: 1e-7 } },
    });
    const values = moduleValues(SLOTS, stored);
    expect(values['config-sms.provider-rate']).toBe('1e-7');
    expect(modulesPatch(SLOTS, stored, values)).toEqual({});
    // A change of a different field sends only that field.
    expect(modulesPatch(SLOTS, stored, { ...values, 'config-sms.provider-region': 'eu' })).toEqual({
      settings: { module_config: { 'sms.provider': { region: 'eu' } } },
    });
  });

  it('keeps a stored member with the value of the default', () => {
    const stored = tenant({
      modules: { 'sms.provider': 'sms.http' },
      module_config: { 'sms.provider': { url: 'https://a.example.com', region: 'us', token: 'tok', retry: true } },
    });
    expect(modulesPatch(SLOTS, stored, moduleValues(SLOTS, stored))).toEqual({});
  });
});

describe('the warnings of a tenant', () => {
  it('gives the known texts, and a generic text for an unknown code', () => {
    expect(warningText('breached_passwords_missing')).toBe('Passwords are on, but no list of breached passwords is loaded.');
    expect(warningText('migrate_credential_timing')).toBe(
      'The migrate_credential hook can show that an account does not exist, because the sign-in form is uniform.',
    );
    expect(warningText('sms_smpp_plaintext')).toBe('The SMPP connector sends the password without encryption.');
    expect(warningText('future_code')).toBe('The server gives a warning that this version of the admin app does not know.');
  });

  it('reads only the codes of the response', () => {
    expect(tenantWarnings(tenant({}, { warnings: ['a', '', 3 as unknown as string, 'b'] }))).toEqual(['a', 'b']);
    expect(tenantWarnings(tenant({}))).toEqual([]);
  });
});

// The role support_agent gets a TenantSummary (oathid/sdk-node#114).
describe('the summary of a tenant', () => {
  const summary: TenantSummary = { id: 'ten_1', slug: 'acme', name: 'Acme', issuer: 'https://id.example.com', ui_url: 'https://id.example.com' };

  it('tells a full Tenant from a TenantSummary by the member settings', () => {
    expect(isFullTenant(tenant({}))).toBe(true);
    expect(isFullTenant(summary)).toBe(false);
    expect(isFullTenant(null)).toBe(false);
    expect(isFullTenant(undefined)).toBe(false);
  });

  it('gives no warnings for a summary, also if the response has the member warnings', () => {
    expect(tenantWarnings(summary)).toEqual([]);
    expect(tenantWarnings({ ...summary, warnings: ['a'] } as TenantSummary)).toEqual([]);
  });
});

describe('the secret form', () => {
  it('needs a name of the pattern and a value of 8 KiB or less', () => {
    expect(validateSecret({ name: '', value: '' })).toEqual({ name: 'Type a name.', value: 'Type a value.' });
    expect(validateSecret({ name: 'Sms_Token', value: 'x' }).name).toMatch(/^Use lowercase letters/);
    expect(validateSecret({ name: '1token', value: 'x' }).name).toBeDefined();
    expect(validateSecret({ name: `a${'b'.repeat(63)}`, value: 'x' }).name).toBeDefined();
    expect(validateSecret({ name: 'sms_api.token-2', value: 'x' })).toEqual({});
    // The limit counts the bytes of the UTF-8 value, not the characters.
    expect(validateSecret({ name: 'a', value: 'é'.repeat(MAX_SECRET_BYTES / 2 + 1) }).value).toBe('The maximum is 8 KiB.');
    expect(validateSecret({ name: 'a', value: 'é'.repeat(MAX_SECRET_BYTES / 2) })).toEqual({});
    expect(validateSecret({ name: 'a', value: 'x'.repeat(MAX_SECRET_BYTES + 1) }).value).toBe('The maximum is 8 KiB.');
  });
});

describe('the flow definitions of Preview 3', () => {
  it('offer password, sms_code and magic_link for the sign_in and registration flows only', () => {
    expect(FLOW_METHODS.sign_in).toEqual(['passkey', 'email_code', 'password', 'sms_code', 'magic_link']);
    expect(FLOW_METHODS.registration).toEqual(['passkey', 'email_code', 'password', 'sms_code', 'magic_link']);
    expect(methodList('sign_in', ['password'])).toEqual(['password', 'passkey', 'email_code', 'sms_code', 'magic_link']);
    expect(FLOW_METHODS.recovery).not.toContain('password');
  });

  it('sends profile_step only if the person selects it', () => {
    const base: FlowDefinition = { type: 'registration', enabled: true, methods: ['email_code'], profile_step: 'registration', updated_at: 'x' };
    const values = flowValues(base);
    expect(values.profile_step).toBe('registration');
    expect(flowDefinitionRequest({ ...values, profile_step: 'missing_traits' }, base)).toEqual({
      enabled: true,
      methods: ['email_code'],
      profile_step: 'missing_traits',
    });
    expect(flowDefinitionRequest({ ...values, profile_step: '' }, base)).toEqual({ enabled: true, methods: ['email_code'] });
  });
});

describe('the routes of the new pages', () => {
  it('parse and make the hash of the modules page and the secrets page', () => {
    expect(parseHash('#/tenants/ten_1/modules')).toEqual({ name: 'modules', tenantId: 'ten_1' });
    expect(parseHash('#/tenants/ten_1/secrets')).toEqual({ name: 'secrets', tenantId: 'ten_1' });
    expect(parseHash('#/tenants/ten_1/secrets/sms_token')).toEqual({ name: 'not-found' });
    expect(routeHref({ name: 'modules', tenantId: 'ten 1' })).toBe('#/tenants/ten%201/modules');
    expect(routeHref({ name: 'secrets', tenantId: 'ten_1' })).toBe('#/tenants/ten_1/secrets');
  });
});
