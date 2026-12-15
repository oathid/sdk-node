import { expect, type Page } from '@playwright/test';
import { admin, devTenantId } from './admin-api';
import { env } from './env';
import type { Inbox } from './mailpit';

// A test provider for the gates of the upstream connections. A second tenant of the same
// server is the OAuth 2 provider of a connection of the dev tenant (record 0032, item 70).
//
// - The browser opens the authorization endpoint of the upstream tenant at the issuer of
//   the stack (env.issuer).
// - The server calls the token endpoint and the userinfo endpoint of the upstream tenant on
//   the network of the stack (env.upstreamInternalUrl). The server accepts an http URL and
//   a private network only in the dev role, with OATHID_UPSTREAM_ALLOWED_NETWORKS
//   (deploy/compose.yaml).
// - The upstream tenant has no UI. Its authorization endpoint sends the browser to the UI
//   URL of the tenant, a host in the reserved domain "example" (RFC 2606). A route of the
//   page answers that request. Then the test does the sign-in at the upstream tenant
//   through the Flow API, with the cookies of the browser (page.request). The page opens
//   the result URL, and the upstream tenant sends the browser to the callback URL of the
//   connection.

const UPSTREAM_SLUG = 'e2e-upstream';
const UPSTREAM_UI = 'https://upstream-ui.example';

export interface UpstreamConnection {
  id: string;
  name: string;
  callback_url: string;
}

interface Tenant {
  id: string;
  slug?: string;
  issuer: string;
}

interface UpstreamFlow {
  id: string;
  state: string;
  csrf_token?: string;
  step?: { name: string } | null;
  result?: { redirect_to?: string | null } | null;
}

/** Gives the upstream tenant. The first run makes it. The tenants of the Admin API stay. */
async function upstreamTenant(): Promise<Tenant> {
  let cursor: string | null = null;
  do {
    const page: { status: number; body: { data: Tenant[]; next_cursor: string | null } } = await admin(
      `/tenants?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    );
    if (page.status !== 200) throw new Error(`GET /admin/v1/tenants: HTTP ${page.status}`);
    const found = page.body.data.find((t) => t.slug === UPSTREAM_SLUG);
    if (found) return found;
    cursor = page.body.next_cursor;
  } while (cursor);
  const res = await admin<Tenant>('/tenants', {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ slug: UPSTREAM_SLUG, name: 'E2E upstream provider', issuer: `${env.issuer}/t/${UPSTREAM_SLUG}`, ui_url: UPSTREAM_UI }),
  });
  if (res.status !== 201) throw new Error(`POST /admin/v1/tenants: HTTP ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/* The name of the client of a connection at the upstream tenant. */
const clientName = (connectionName: string) => `Downstream ${connectionName}`;

/**
 * Removes the connections of the dev tenant with the name prefix, and their clients at the
 * upstream tenant. For example, an earlier run stopped before its end.
 */
export async function removeConnections(namePrefix: string): Promise<void> {
  const tenantId = await devTenantId();
  const list = await admin<{ data: UpstreamConnection[] }>(`/tenants/${tenantId}/connections?limit=200`);
  if (list.status !== 200) throw new Error(`GET connections: HTTP ${list.status}`);
  for (const old of list.body.data.filter((c) => c.name.startsWith(namePrefix))) {
    await admin(`/tenants/${tenantId}/connections/${old.id}`, { method: 'DELETE' });
  }
  const upstream = await upstreamTenant();
  const clients = await admin<{ data: Array<{ id: string; name: string }> }>(`/tenants/${upstream.id}/clients?limit=200`);
  if (clients.status !== 200) throw new Error(`GET clients of the upstream tenant: HTTP ${clients.status}`);
  for (const old of clients.body.data.filter((c) => c.name.startsWith(clientName(namePrefix)))) {
    await admin(`/tenants/${upstream.id}/clients/${old.id}`, { method: 'DELETE' });
  }
}

/** The connection of the dev tenant to the upstream tenant. */
export class Upstream {
  readonly connection: UpstreamConnection;
  private readonly tenant: Tenant;
  private readonly clientId: string;

  private constructor(connection: UpstreamConnection, tenant: Tenant, clientId: string) {
    this.connection = connection;
    this.tenant = tenant;
    this.clientId = clientId;
  }

  /**
   * Makes an enabled connection with a button in the dev tenant, and its client at the
   * upstream tenant. Call `remove()` at the end: else each sign-in screen of the other
   * gates shows the connection.
   */
  static async create(name: string): Promise<Upstream> {
    const tenant = await upstreamTenant();
    const devTenant = await devTenantId();
    const internal = `${env.upstreamInternalUrl}/t/${UPSTREAM_SLUG}`;
    const created = await admin<UpstreamConnection>(`/tenants/${devTenant}/connections`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        type: 'oauth2',
        name,
        enabled: true,
        // The client of the upstream tenant must have the callback URL of the connection. The patch below sets the real values.
        client_id: 'pending',
        client_secret: 'pending',
        authorization_endpoint: `${tenant.issuer}/oauth2/authorize`,
        token_endpoint: `${internal}/oauth2/token`,
        userinfo_endpoint: `${internal}/oauth2/userinfo`,
        scopes: ['openid', 'email'],
        mapping: { email: 'email' },
      }),
    });
    if (created.status !== 201) {
      throw new Error(
        `POST connections: HTTP ${created.status} ${JSON.stringify(created.body)}. ` +
          'The server must run in the dev role with OATHID_UPSTREAM_ALLOWED_NETWORKS (deploy/compose.yaml).',
      );
    }
    const connection = created.body;
    const client = await admin<{ id: string; client_secret?: string }>(`/tenants/${tenant.id}/clients`, {
      method: 'POST',
      headers: { 'Idempotency-Key': crypto.randomUUID() },
      body: JSON.stringify({
        name: clientName(name),
        first_party: true,
        redirect_uris: [connection.callback_url],
        grant_types: ['authorization_code'],
        scopes: ['openid', 'email'],
        token_endpoint_auth_method: 'client_secret_basic',
      }),
    });
    if (client.status !== 201 || !client.body.client_secret) {
      await admin(`/tenants/${devTenant}/connections/${connection.id}`, { method: 'DELETE' });
      throw new Error(`POST clients of the upstream tenant: HTTP ${client.status} ${JSON.stringify(client.body)}`);
    }
    const upstream = new Upstream(connection, tenant, client.body.id);
    const path = `/tenants/${devTenant}/connections/${connection.id}`;
    const etag = created.headers.get('etag') ?? (await admin(path)).headers.get('etag');
    const patched = etag
      ? await admin(path, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/merge-patch+json', 'If-Match': etag },
          body: JSON.stringify({ client_id: client.body.id, client_secret: client.body.client_secret }),
        })
      : undefined;
    if (patched?.status !== 200) {
      /* Keep the cause of the failure. The connections of the name prefix go at the start of the next run. */
      await upstream.remove().catch(() => undefined);
      throw new Error(
        patched
          ? `PATCH connection ${connection.id}: HTTP ${patched.status} ${JSON.stringify(patched.body)}`
          : `The connection ${connection.id} has no ETag: the test cannot send If-Match`,
      );
    }
    return upstream;
  }

  /** Removes the connection and the client at the upstream tenant. */
  async remove(): Promise<void> {
    const res = await admin(`/tenants/${await devTenantId()}/connections/${this.connection.id}`, { method: 'DELETE' });
    await admin(`/tenants/${this.tenant.id}/clients/${this.clientId}`, { method: 'DELETE' });
    if (res.status !== 204) throw new Error(`DELETE connection ${this.connection.id}: HTTP ${res.status}`);
  }

  /** Answers the requests to the UI of the upstream tenant with an empty page. Call it before the page opens the link. */
  async routeUi(page: Page): Promise<void> {
    await page.route(`${UPSTREAM_UI}/**`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Provider</title><h1>Provider</h1></html>',
      }),
    );
  }

  /**
   * Signs in at the upstream tenant with an email code, after the page opened the
   * authorization endpoint. Then the page opens the result URL, and the upstream tenant
   * sends the browser to the callback URL of the connection.
   */
  async signIn(page: Page, email: string, inbox: Inbox): Promise<void> {
    await page.waitForURL(`${UPSTREAM_UI}/sign-in?**`);
    const flowId = new URL(page.url()).searchParams.get('flow');
    expect(flowId, 'the authorization endpoint of the upstream tenant gives a flow').toBeTruthy();
    const base = `${env.issuer}/t/${UPSTREAM_SLUG}/v1/flows/${flowId}`;
    const headers = { Accept: 'application/json', Origin: UPSTREAM_UI };
    const read = async (): Promise<UpstreamFlow> => {
      const res = await page.request.get(base, { headers });
      expect(res.status(), `GET the upstream flow: ${await res.text()}`).toBe(200);
      return (await res.json()) as UpstreamFlow;
    };
    let flow = await read();
    const submit = async (values: Record<string, unknown>): Promise<void> => {
      const step = flow.step?.name ?? '';
      const res = await page.request.post(`${base}/submit`, {
        headers: { ...headers, 'Content-Type': 'application/json', 'X-OathID-CSRF': flow.csrf_token ?? '' },
        data: { step, values },
      });
      expect(res.status(), `the step ${step} of the upstream flow: ${await res.text()}`).toBe(200);
      flow = (await res.json()) as UpstreamFlow;
    };
    await submit({ identifier: email, method: 'email_code' });
    await submit({ code: await inbox.nextCode() });
    if (flow.step?.name === 'passkey_enroll') {
      await submit({ action: 'skip' });
    }
    expect(flow.state, `the upstream flow is at the step ${flow.step?.name}`).toBe('completed');
    const target = flow.result?.redirect_to;
    expect(target, 'the upstream flow gives the URL of the authorization endpoint').toBeTruthy();
    await page.goto(target!);
  }
}
