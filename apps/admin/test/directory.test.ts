import { afterEach, describe, expect, it, vi } from 'vitest';
import { connectionsApi, DIRECTORY_IMPORT } from '../src/api/connections';
import { applyMergePatch } from '../src/api/merge-patch';
import { modulesApi } from '../src/api/modules';
import type { Tenant } from '../src/api/types';
import {
  directoryModule,
  isHookSecret,
  migrateHookFields,
  migrateHookPatch,
  migrateHookRequest,
  migrateHookValues,
  storedHook,
  validateMigrateHook,
  type MigrateHookValues,
} from '../src/migrate-hook';
import { parseHash, routeHref } from '../src/router';

// The directory module of a tenant (oathid/sdk-node#107): the request of an import from the
// directory, and the form of the hook migrate_credential (a oneOf of the URL form and
// ModuleHookConfig).

const SECRET = 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const URL_HOOK = { url: 'https://legacy.example.com/migrate', timeout_ms: 2000, failure_policy: 'fail_closed' };
const MODULE_HOOK = { module: 'directory', timeout_ms: 2000, failure_policy: 'fail_closed' };

function tenant(hook: unknown, modules: Record<string, string> = { 'keys.driver': 'keys.local', directory: 'directory.ldap' }): Tenant {
  return {
    id: 'ten_1',
    slug: 'acme',
    name: 'Acme',
    issuer: 'https://id.acme.example.com',
    ui_url: 'https://id.acme.example.com',
    settings: { modules, hooks: hook === undefined ? {} : { migrate_credential: hook } },
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
  };
}

const values = (change: Partial<MigrateHookValues>, base: Tenant = tenant(undefined)): MigrateHookValues => ({
  ...migrateHookValues(base),
  ...change,
});

/** The stored hook after the server applies the patch, without the secret (a read never gives it). */
function afterPatch(base: Tenant, patch: ReturnType<typeof migrateHookPatch>): unknown {
  const merged = applyMergePatch(base.settings.hooks, patch.settings?.hooks ?? {}) as Record<string, unknown>;
  const hook = merged.migrate_credential as Record<string, unknown> | undefined;
  if (!hook) return undefined;
  const { secret: _secret, ...rest } = hook;
  return rest;
}

describe('the request of an import from the directory', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the JSON body {"source":"directory"} with an Idempotency-Key, and gives the job', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ id: 'imp_1', state: 'queued' }), { status: 202 }));
    vi.stubGlobal('fetch', fetch);
    const job = await connectionsApi.startDirectoryImport('ten/1', 'key-1');
    expect(job).toMatchObject({ id: 'imp_1', state: 'queued' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/admin/v1/tenants/ten%2F1/identity-imports');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"source":"directory"}');
    const headers = init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['Idempotency-Key']).toBe('key-1');
    expect(DIRECTORY_IMPORT).toEqual({ source: 'directory' });
  });

  it('throws the problem of a 409 and a 503 response, with the status and the code', async () => {
    for (const [status, code] of [
      [409, 'conflict'],
      [503, 'service_unavailable'],
    ] as const) {
      vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ status, code, title: 'No job', trace_id: 'trc_1' }), { status })));
      await expect(connectionsApi.startDirectoryImport('ten_1', 'key-1')).rejects.toMatchObject({ status, code, traceId: 'trc_1' });
    }
  });

  it('sends the patch of the hook with If-Match and the media type of a merge patch', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(tenant(MODULE_HOOK)), { status: 200, headers: { ETag: '"v2"' } }));
    vi.stubGlobal('fetch', fetch);
    const base = tenant(URL_HOOK);
    const result = await modulesApi.updateTenant('ten_1', migrateHookPatch(base, values({ mode: 'module' }, base)), '"v1"');
    expect(result.etag).toBe('"v2"');
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ settings: { hooks: { migrate_credential: { url: null, module: 'directory' } } } });
    const headers = init.headers as Record<string, string>;
    expect(headers['If-Match']).toBe('"v1"');
    expect(headers['Content-Type']).toBe('application/merge-patch+json');
  });
});

describe('the read of the hook migrate_credential', () => {
  it('gives the module form for a read with module and no url', () => {
    expect(storedHook(tenant(MODULE_HOOK))).toEqual({ module: 'directory', timeout_ms: 2000, failure_policy: 'fail_closed' });
    expect(migrateHookValues(tenant(MODULE_HOOK))).toEqual({ mode: 'module', url: '', secret: '', timeout_ms: '2000', failure_policy: 'fail_closed' });
  });

  it('gives the URL form for a read with url, and never a secret', () => {
    const read = tenant({ ...URL_HOOK, timeout_ms: 5000, failure_policy: 'fail_open' });
    expect(storedHook(read)).toEqual({ url: URL_HOOK.url, timeout_ms: 5000, failure_policy: 'fail_open' });
    expect(migrateHookValues(read)).toEqual({ mode: 'url', url: URL_HOOK.url, secret: '', timeout_ms: '5000', failure_policy: 'fail_open' });
  });

  it('gives no hook, with the defaults, for a tenant without the hook or with a value that is not an object', () => {
    for (const hook of [undefined, null, 'https://legacy.example.com', {}]) {
      expect(storedHook(tenant(hook))).toBeNull();
      expect(migrateHookValues(tenant(hook))).toEqual({ mode: 'none', url: '', secret: '', timeout_ms: '2000', failure_policy: 'fail_closed' });
    }
  });

  it('gives the module of the slot directory', () => {
    expect(directoryModule(tenant(undefined))).toBe('directory.ldap');
    expect(directoryModule(tenant(undefined, { 'keys.driver': 'keys.local' }))).toBe('');
  });

  it('shows the fields of the form of the hook only', () => {
    expect(migrateHookFields(values({ mode: 'none' }))).toEqual(['mode']);
    expect(migrateHookFields(values({ mode: 'url' }))).toEqual(['mode', 'url', 'secret', 'timeout_ms', 'failure_policy']);
    expect(migrateHookFields(values({ mode: 'module' }))).toEqual(['mode', 'timeout_ms', 'failure_policy']);
  });
});

describe('the patch of the hook migrate_credential', () => {
  it('changes the URL form to the module form: url null and module, no secret', () => {
    const base = tenant(URL_HOOK);
    const patch = migrateHookPatch(base, values({ mode: 'module', secret: SECRET }, base));
    expect(patch).toEqual({ settings: { hooks: { migrate_credential: { url: null, module: 'directory' } } } });
    expect(afterPatch(base, patch)).toEqual(MODULE_HOOK);
  });

  it('changes the module form back to the URL form: module null, url and the secret', () => {
    const base = tenant(MODULE_HOOK);
    const patch = migrateHookPatch(base, values({ mode: 'url', url: ` ${URL_HOOK.url} `, secret: SECRET }, base));
    expect(patch).toEqual({ settings: { hooks: { migrate_credential: { module: null, url: URL_HOOK.url, secret: SECRET } } } });
    expect(afterPatch(base, patch)).toEqual(URL_HOOK);
  });

  it('adds a hook with all members, and removes a hook with null', () => {
    const empty = tenant(undefined);
    expect(migrateHookPatch(empty, values({ mode: 'module', timeout_ms: '3000', failure_policy: 'fail_open' }))).toEqual({
      settings: { hooks: { migrate_credential: { module: 'directory', timeout_ms: 3000, failure_policy: 'fail_open' } } },
    });
    expect(migrateHookPatch(empty, values({ mode: 'url', url: URL_HOOK.url, secret: SECRET }))).toEqual({
      settings: { hooks: { migrate_credential: { url: URL_HOOK.url, timeout_ms: 2000, failure_policy: 'fail_closed', secret: SECRET } } },
    });
    const base = tenant(MODULE_HOOK);
    expect(migrateHookPatch(base, values({ mode: 'none' }, base))).toEqual({ settings: { hooks: { migrate_credential: null } } });
  });

  it('sends only the changes, and keeps the stored secret without a typed secret', () => {
    const base = tenant(URL_HOOK);
    expect(migrateHookPatch(base, values({ timeout_ms: '4000' }, base))).toEqual({
      settings: { hooks: { migrate_credential: { timeout_ms: 4000 } } },
    });
    expect(migrateHookPatch(base, values({ secret: SECRET }, base))).toEqual({ settings: { hooks: { migrate_credential: { secret: SECRET } } } });
    expect(migrateHookPatch(base, values({}, base))).toEqual({});
    expect(migrateHookPatch(tenant(undefined), values({ mode: 'none' }))).toEqual({});
  });

  it('gives the request of each form of the oneOf', () => {
    expect(migrateHookRequest(values({ mode: 'module' }))).toEqual(MODULE_HOOK);
    expect(migrateHookRequest(values({ mode: 'url', url: URL_HOOK.url }))).toEqual(URL_HOOK);
    expect(migrateHookRequest(values({ mode: 'none' }))).toBeNull();
  });
});

describe('the check of the hook form', () => {
  it('asks for an https URL and, for a new URL hook, a valid secret', () => {
    const empty = tenant(undefined);
    expect(validateMigrateHook(values({ mode: 'url' }), empty)).toEqual({
      url: 'Type a URL.',
      secret: 'Type a signing secret. A new HTTPS hook must have one.',
    });
    expect(validateMigrateHook(values({ mode: 'url', url: 'http://legacy.example.com', secret: 'whsec_short' }), empty)).toEqual({
      url: 'Type a full URL that starts with https://.',
      secret: 'Type whsec_ and 16 to 64 bytes in standard Base64.',
    });
    expect(validateMigrateHook(values({ mode: 'url', url: 'HTTPS://legacy.example.com/migrate', secret: SECRET }), empty)).toEqual({
      url: 'Type a full URL that starts with https://.',
    });
    expect(validateMigrateHook(values({ mode: 'url', url: URL_HOOK.url, secret: SECRET }), empty)).toEqual({});
    // The module form has no stored secret: a change to the URL form must have a secret.
    expect(validateMigrateHook(values({ mode: 'url', url: URL_HOOK.url }), tenant(MODULE_HOOK))).toHaveProperty('secret');
    // A stored URL hook keeps its secret.
    expect(validateMigrateHook(values({}, tenant(URL_HOOK)), tenant(URL_HOOK))).toEqual({});
  });

  it('asks for a module in the slot directory for the module form', () => {
    expect(validateMigrateHook(values({ mode: 'module' }), tenant(undefined, {}))).toEqual({
      mode: 'Select a module for the slot directory on the modules page first.',
    });
    expect(validateMigrateHook(values({ mode: 'module' }), tenant(undefined))).toEqual({});
  });

  it('asks for a whole timeout from 100 to 10000 and a known failure policy', () => {
    const base = tenant(undefined);
    for (const timeout of ['99', '10001', '2.5', '', 'abc']) {
      expect(validateMigrateHook(values({ mode: 'module', timeout_ms: timeout }), base).timeout_ms).toBe('Type a whole number from 100 to 10,000.');
    }
    expect(validateMigrateHook(values({ mode: 'module', timeout_ms: '100' }), base)).toEqual({});
    expect(validateMigrateHook(values({ mode: 'module', timeout_ms: '10000' }), base)).toEqual({});
    expect(validateMigrateHook(values({ mode: 'module', failure_policy: 'retry' }), base)).toEqual({ failure_policy: 'Select a value.' });
    // Without a hook, the form examines no other value.
    expect(validateMigrateHook(values({ mode: 'none', timeout_ms: 'abc' }), base)).toEqual({});
  });

  it('accepts a Standard Webhooks secret of 16 to 64 bytes only', () => {
    expect(isHookSecret(SECRET)).toBe(true);
    expect(isHookSecret(`whsec_${Buffer.alloc(16).toString('base64')}`)).toBe(true);
    expect(isHookSecret(`whsec_${Buffer.alloc(64).toString('base64')}`)).toBe(true);
    expect(isHookSecret(`whsec_${Buffer.alloc(15).toString('base64')}`)).toBe(false);
    expect(isHookSecret(`whsec_${Buffer.alloc(65).toString('base64')}`)).toBe(false);
    expect(isHookSecret(Buffer.alloc(32).toString('base64'))).toBe(false);
    expect(isHookSecret('whsec_not base64 at all!!')).toBe(false);
  });
});

describe('the route of the hook page', () => {
  it('parses its href, and refuses a different hook', () => {
    const route = { name: 'migrate-hook', tenantId: 't/1' } as const;
    expect(routeHref(route)).toBe('#/tenants/t%2F1/hooks/migrate-credential');
    expect(parseHash(routeHref(route))).toEqual(route);
    expect(parseHash('#/tenants/t1/hooks')).toEqual({ name: 'not-found' });
    expect(parseHash('#/tenants/t1/hooks/before-token')).toEqual({ name: 'not-found' });
  });
});
