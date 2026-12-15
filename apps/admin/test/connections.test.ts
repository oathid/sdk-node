import { describe, expect, it } from 'vitest';
import type { Connection, IdentityImport } from '../src/api/types';
import {
  connectionCreateRequest,
  connectionPatch,
  connectionPointers,
  connectionPresetText,
  connectionProblemFields,
  connectionToValues,
  EMPTY_CONNECTION_VALUES,
  formatMapping,
  parseDomains,
  parseMapping,
  parseScopes,
  trustsEmailByDefault,
  typeOf,
  validateConnection,
  visibleFields,
  withPreset,
  type ConnectionValues,
} from '../src/connection-form';
import {
  isActiveState,
  MAX_IMPORT_BYTES,
  nextPollDelay,
  POLL_INTERVAL_MS,
  stateChangeText,
  validateImportFile,
} from '../src/identity-imports';
import { parseHash, routeHref, type Route } from '../src/router';

const google: Connection = {
  id: 'con_google',
  type: 'oidc',
  preset: 'google',
  name: 'Google',
  enabled: true,
  button: true,
  domains: [],
  trust_email_verified: true,
  client_id: 'client-1.apps.example.com',
  client_secret_set: true,
  issuer: 'https://accounts.google.com',
  scopes: ['openid', 'email', 'profile'],
  mapping: { email: 'email', name: 'name' },
  callback_url: 'https://login.example.com/v1/connections/con_google/callback',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
};

const apple: Connection = {
  id: 'con_apple',
  type: 'oidc',
  preset: 'apple',
  name: 'Apple',
  enabled: false,
  button: true,
  domains: [],
  trust_email_verified: true,
  client_id: 'com.example.web',
  client_secret_set: false,
  apple: { team_id: 'TEAM123456', key_id: 'KEY1234567', private_key_set: true },
  callback_url: 'https://login.example.com/v1/connections/con_apple/callback',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
};

const saml: Connection = {
  id: 'con_saml',
  type: 'saml',
  preset: null,
  name: 'Corp SSO',
  enabled: true,
  button: false,
  domains: ['corp.example.com'],
  trust_email_verified: false,
  client_secret_set: false,
  saml: { idp_metadata_url: 'https://idp.example.com/metadata', entity_id: 'https://idp.example.com' },
  mapping: { email: 'urn:oid:0.9.2342.19200300.100.1.3' },
  callback_url: 'https://login.example.com/v1/connections/con_saml/callback',
  saml_metadata_url: 'https://login.example.com/v1/connections/con_saml/saml/metadata',
  created_at: '2026-12-01T09:00:00Z',
  updated_at: '2026-12-01T09:00:00Z',
};

const values = (change: Partial<ConnectionValues>): ConnectionValues => ({ ...EMPTY_CONNECTION_VALUES, ...change });

describe('the connection form', () => {
  it('a preset sets the type, the name and the default of trust_email_verified', () => {
    const withGoogle = withPreset(EMPTY_CONNECTION_VALUES, 'google');
    expect(withGoogle).toMatchObject({ preset: 'google', name: 'Google', trust_email_verified: true });
    expect(typeOf(withGoogle)).toBe('oidc');
    const withGithub = withPreset(withGoogle, 'github');
    expect(withGithub).toMatchObject({ preset: 'github', name: 'GitHub', trust_email_verified: false });
    expect(typeOf(withGithub)).toBe('oauth2');
    // A name that the person typed stays.
    expect(withPreset(values({ name: 'Staff' }), 'microsoft')).toMatchObject({ name: 'Staff', trust_email_verified: false });
    expect(withPreset(withGithub, '')).toMatchObject({ preset: '', name: '', trust_email_verified: false });
    // The change back to "Other provider" gives the type that the person selected before the preset.
    expect(typeOf(withPreset(withPreset(values({ type: 'saml' }), 'github'), ''))).toBe('saml');
    expect(trustsEmailByDefault('apple')).toBe(true);
    expect(trustsEmailByDefault('facebook')).toBe(false);
    expect(trustsEmailByDefault('')).toBe(false);
  });

  it('shows only the fields of the type and the preset', () => {
    expect(visibleFields(values({ type: 'saml' }), 'create')).toEqual([
      'preset',
      'type',
      'name',
      'enabled',
      'button',
      'trust_email_verified',
      'saml_metadata_source',
      'saml_idp_metadata_url',
      'saml_entity_id',
      'mapping',
      'domains',
    ]);
    const appleFields = visibleFields(values({ preset: 'apple', type: 'oidc' }), 'create');
    expect(appleFields).toContain('apple_private_key');
    expect(appleFields).not.toContain('client_secret');
    expect(appleFields).not.toContain('type');
    const oauth2 = visibleFields(values({ type: 'oauth2' }), 'update');
    expect(oauth2).not.toContain('preset');
    expect(oauth2).not.toContain('issuer');
    expect(oauth2).toContain('client_secret');
    // A field error of a hidden field goes to the list of the problem: its pointer is not in the map.
    expect(connectionPointers(oauth2)).not.toHaveProperty('issuer');
    expect(connectionPointers(oauth2)).toHaveProperty('client_secret', 'client_secret');
  });

  it('the create request sends the members of the type, and omits each empty field', () => {
    const body = connectionCreateRequest(
      values({
        ...withPreset(EMPTY_CONNECTION_VALUES, 'google'),
        client_id: ' client-1 ',
        client_secret: 's3cret value',
        scopes: ' openid  email ',
        mapping: 'email=email\n\n name = given_name ',
        // A value of a field that the type does not show does not go.
        saml_idp_metadata_url: 'https://idp.example.com/metadata',
      }),
    );
    expect(body).toEqual({
      type: 'oidc',
      preset: 'google',
      name: 'Google',
      enabled: false,
      button: true,
      trust_email_verified: true,
      client_id: 'client-1',
      client_secret: 's3cret value',
      scopes: ['openid', 'email'],
      mapping: { email: 'email', name: 'given_name' },
    });
  });

  it('the create request of a generic connection has no preset, and a SAML connection sends one metadata source', () => {
    const generic = connectionCreateRequest(values({ type: 'oauth2', name: 'Shop', authorization_endpoint: 'https://a.example.com/auth' }));
    expect(generic).toEqual({ type: 'oauth2', name: 'Shop', enabled: false, button: true, trust_email_verified: false, authorization_endpoint: 'https://a.example.com/auth' });
    const xml = connectionCreateRequest(
      values({
        type: 'saml',
        name: 'Corp',
        saml_metadata_source: 'xml',
        saml_idp_metadata_url: 'https://idp.example.com/metadata',
        saml_idp_metadata_xml: '<EntityDescriptor/>',
        client_secret: 'not for saml',
      }),
    );
    expect(xml).toEqual({ type: 'saml', name: 'Corp', enabled: false, button: true, trust_email_verified: false, saml: { idp_metadata_xml: '<EntityDescriptor/>' } });
  });

  it('the create request of the preset apple sends the private key and no client secret', () => {
    const body = connectionCreateRequest(
      values({
        ...withPreset(EMPTY_CONNECTION_VALUES, 'apple'),
        client_id: 'com.example.web',
        client_secret: 'ignored',
        apple_team_id: 'TEAM123456',
        apple_key_id: 'KEY1234567',
        apple_private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----',
      }),
    );
    expect(body.client_secret).toBeUndefined();
    expect(body.apple).toEqual({ team_id: 'TEAM123456', key_id: 'KEY1234567', private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----' });
  });

  it('the values of a read have empty secret fields', () => {
    const form = connectionToValues(google);
    expect(form.client_secret).toBe('');
    expect(form).toMatchObject({ preset: 'google', type: 'oidc', scopes: 'openid email profile', mapping: 'email=email\nname=name' });
    expect(connectionToValues(apple).apple_private_key).toBe('');
    expect(connectionToValues(saml)).toMatchObject({ saml_metadata_source: 'url', saml_entity_id: 'https://idp.example.com' });
  });

  it('an update without a new secret sends no secret member', () => {
    const form = { ...connectionToValues(google), name: 'Google Workspace' };
    expect(connectionPatch(google, form)).toEqual({ name: 'Google Workspace' });
    // A secret of spaces only is not a new secret.
    expect(connectionPatch(google, { ...form, client_secret: '   ' })).toEqual({ name: 'Google Workspace' });
    // No change gives an empty patch.
    expect(connectionPatch(google, connectionToValues(google))).toEqual({});
  });

  it('an update with a new secret sends it as the person typed it', () => {
    expect(connectionPatch(google, { ...connectionToValues(google), client_secret: ' new secret ' })).toEqual({ client_secret: ' new secret ' });
    const key = '-----BEGIN PRIVATE KEY-----\nnew\n-----END PRIVATE KEY-----';
    expect(connectionPatch(apple, { ...connectionToValues(apple), apple_private_key: key })).toEqual({ apple: { private_key: key } });
    expect(connectionPatch(apple, { ...connectionToValues(apple), apple_key_id: 'KEY7654321' })).toEqual({ apple: { key_id: 'KEY7654321' } });
    // Empty fields remove the team ID and the key ID, but never the apple member: the server keeps the stored key.
    expect(connectionPatch(apple, { ...connectionToValues(apple), apple_team_id: '', apple_key_id: '' })).toEqual({ apple: { team_id: null, key_id: null } });
  });

  it('an update removes a cleared member and a removed trait with null', () => {
    const form = { ...connectionToValues(google), issuer: '', scopes: '', mapping: 'email=mail' };
    expect(connectionPatch(google, form)).toEqual({ issuer: null, scopes: null, mapping: { email: 'mail', name: null } });
    const xml = { ...connectionToValues(saml), saml_metadata_source: 'xml' as const, saml_idp_metadata_xml: '<EntityDescriptor/>' };
    expect(connectionPatch(saml, xml)).toEqual({ saml: { idp_metadata_url: null, idp_metadata_xml: '<EntityDescriptor/>' } });
  });

  it('checks the name, the URLs, the SAML metadata and the trait map', () => {
    expect(validateConnection(values({ issuer: 'http://idp.example.com' }), 'create')).toEqual({
      name: 'Type a name.',
      issuer: 'Type a full URL that starts with https://.',
    });
    // A URL of a hidden field is not checked.
    expect(validateConnection(values({ name: 'A', type: 'oauth2', issuer: 'nonsense' }), 'create')).toEqual({});
    expect(validateConnection(values({ name: 'A', type: 'saml' }), 'create')).toEqual({ saml_idp_metadata_url: 'Type the URL of the metadata.' });
    expect(validateConnection(values({ name: 'A', type: 'saml', saml_metadata_source: 'xml' }), 'create')).toEqual({
      saml_idp_metadata_xml: 'Paste the metadata document.',
    });
    expect(validateConnection(values({ name: 'A', mapping: 'email' }), 'create')).toEqual({ mapping: 'Line 1: use the form trait=claim.' });
  });

  it('reads the email domains: lowercase, one on each line, without a duplicate', () => {
    expect(parseDomains(' Example.COM \n\nstaff.example.com\r\nbücher.example')).toEqual({
      ok: true,
      domains: ['example.com', 'staff.example.com', 'bücher.example'],
    });
    expect(parseDomains('ada@example.com')).toEqual({ ok: false, error: 'Line 1: type a domain without @ and without spaces, for example example.com.' });
    expect(parseDomains('example.com\nlocalhost')).toEqual({ ok: false, error: 'Line 2: type a domain without @ and without spaces, for example example.com.' });
    expect(parseDomains('a.example\nA.example')).toEqual({ ok: false, error: 'Line 2: the domain a.example is already in the list.' });
    expect(parseDomains('')).toEqual({ ok: true, domains: [] });
  });

  it('a connection needs the button or one or more email domains', () => {
    expect(validateConnection(values({ name: 'A', button: false }), 'create')).toEqual({ button: 'Show a button, or type one or more email domains.' });
    expect(validateConnection(values({ name: 'A', button: false, domains: 'example.com' }), 'create')).toEqual({});
    expect(validateConnection(values({ name: 'A', domains: 'example.com/x' }), 'create')).toEqual({
      domains: 'Line 1: type a domain without @ and without spaces, for example example.com.',
    });
  });

  it('sends the domains in the create request and in the update patch', () => {
    expect(connectionCreateRequest(values({ type: 'saml', name: 'Corp', button: false, domains: 'Corp.example.com', saml_idp_metadata_url: 'https://idp.example.com/m' }))).toEqual({
      type: 'saml',
      name: 'Corp',
      enabled: false,
      button: false,
      domains: ['corp.example.com'],
      trust_email_verified: false,
      saml: { idp_metadata_url: 'https://idp.example.com/m' },
    });
    expect(connectionToValues(saml)).toMatchObject({ button: false, domains: 'corp.example.com' });
    expect(connectionPatch(saml, { ...connectionToValues(saml), domains: 'corp.example.com\nstaff.example.com' })).toEqual({
      domains: ['corp.example.com', 'staff.example.com'],
    });
    // The form removes each domain: the patch sends an empty list, the default of the Admin API.
    expect(connectionPatch(saml, { ...connectionToValues(saml), button: true, domains: '' })).toEqual({ button: true, domains: [] });
    // A connection of a server without the member button has the default true.
    const { button: _button, domains: _domains, ...old } = google;
    expect(connectionToValues(old as Connection)).toMatchObject({ button: true, domains: '' });
    expect(connectionPatch(old as Connection, connectionToValues(old as Connection))).toEqual({});
  });

  it('names a preset that the app does not know with the value of the server', () => {
    expect(connectionPresetText('google')).toBe('Google');
    expect(connectionPresetText(null)).toBe('Other provider');
    expect(connectionPresetText('gitlab')).toBe('gitlab');
  });

  it('puts the problem conflict of a domain on the domains field', () => {
    expect(connectionProblemFields().conflict).toEqual({
      field: 'domains',
      text: 'A different connection of the tenant has one of these domains. A domain belongs to one connection only.',
    });
  });

  it('reads and writes the trait map and the scopes', () => {
    expect(parseMapping('email=email\r\n\r\nname=urn:oid:2.5.4.42')).toEqual({ ok: true, mapping: { email: 'email', name: 'urn:oid:2.5.4.42' } });
    expect(parseMapping('a=b\na=c')).toEqual({ ok: false, error: 'Line 2: the trait a is already in the map.' });
    expect(parseMapping('=claim')).toEqual({ ok: false, error: 'Line 1: use the form trait=claim.' });
    expect(formatMapping({ email: 'email', name: 'name' })).toBe('email=email\nname=name');
    expect(formatMapping(undefined)).toBe('');
    expect(parseScopes(' openid\temail  profile ')).toEqual(['openid', 'email', 'profile']);
  });
});

describe('the identity import rules', () => {
  const job = (state: string): Pick<IdentityImport, 'state'> => ({ state: state as IdentityImport['state'] });

  it('polls a job while its state is queued or running, and stops after it', () => {
    expect(nextPollDelay(job('queued'))).toBe(POLL_INTERVAL_MS);
    expect(nextPollDelay(job('running'))).toBe(POLL_INTERVAL_MS);
    expect(nextPollDelay(job('completed'))).toBeNull();
    expect(nextPollDelay(job('failed'))).toBeNull();
    // A state that the app does not know stops the polling.
    expect(nextPollDelay(job('paused'))).toBeNull();
    expect(nextPollDelay(null)).toBeNull();
    expect(isActiveState('running')).toBe(true);
    expect(POLL_INTERVAL_MS).toBeGreaterThanOrEqual(3000);
  });

  it('announces a change of the state, but not the first read or the same state', () => {
    expect(stateChangeText(null, 'running')).toBe('');
    expect(stateChangeText('running', 'running')).toBe('');
    expect(stateChangeText('queued', 'running')).toBe('The import is running.');
    expect(stateChangeText('running', 'completed')).toBe('The import is completed.');
    expect(stateChangeText('running', 'failed')).toBe('The import failed.');
    expect(stateChangeText('running', 'paused')).toBe('The state of the job is now paused.');
  });

  it('checks the file before the upload: a file, not empty, and not larger than 100 MiB', () => {
    expect(MAX_IMPORT_BYTES).toBe(100 * 1024 * 1024);
    expect(validateImportFile(null)).toBe('Select a file.');
    expect(validateImportFile({ size: 0 })).toBe('The file is empty. Select a different file.');
    expect(validateImportFile({ size: MAX_IMPORT_BYTES })).toBeUndefined();
    expect(validateImportFile({ size: MAX_IMPORT_BYTES + 1 })).toBe('The file is larger than 100 MiB. Split the file, and import each part.');
  });
});

describe('the routes of connections and identity imports', () => {
  it('parses each route and makes its href', () => {
    const routes: Route[] = [
      { name: 'connections', tenantId: 'ten_1' },
      { name: 'connection-new', tenantId: 'ten_1' },
      { name: 'connection', tenantId: 'ten_1', connectionId: 'con_1' },
      { name: 'identity-imports', tenantId: 'ten_1' },
      { name: 'identity-import-new', tenantId: 'ten_1' },
      { name: 'identity-import', tenantId: 'ten_1', importId: 'imp_1' },
    ];
    for (const route of routes) expect(parseHash(routeHref(route))).toEqual(route);
    expect(routeHref({ name: 'identity-import', tenantId: 'ten_1', importId: 'imp_1' })).toBe('#/tenants/ten_1/identity-imports/imp_1');
    expect(parseHash('#/tenants/ten_1/connections/con_1/extra')).toEqual({ name: 'not-found' });
  });
});
