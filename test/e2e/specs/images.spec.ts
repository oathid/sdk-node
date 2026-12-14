import { expect, test } from '@playwright/test';
import { env } from '../support/env';

// Gate: each UI image sends only its own API paths to oathid.
//
// - account-ui (env.issuer) is for the public edge. It sends /v1, /oauth2,
//   /.well-known and /health to the public listener. It must not send
//   /admin/v1 to the server.
// - admin-ui (env.adminUrl) is for the private network. It sends /admin/v1 to
//   the admin listener. It must not send the public API paths to the server.
//
// A path that an image does not send to the server goes to its app, thus the
// response is the HTML of the app. A response from oathid is JSON.

async function get(url: string, auth = false): Promise<{ status: number; type: string }> {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      ...(auth ? { Authorization: `Bearer ${env.adminKey}` } : {}),
    },
  });
  await res.arrayBuffer();
  return { status: res.status, type: res.headers.get('content-type') ?? '' };
}

test('account-ui sends the public API paths to the public listener', async () => {
  for (const path of ['/health/ready', '/.well-known/openid-configuration', '/oauth2/jwks']) {
    const res = await get(`${env.issuer}${path}`);
    expect(res.status, `GET ${path}`).toBe(200);
    expect(res.type, `GET ${path}`).toContain('json');
  }
});

test('account-ui does not send the Admin API to the server', async () => {
  const res = await get(`${env.issuer}/admin/v1/tenants?limit=1`, true);
  expect(res.type, 'GET /admin/v1/tenants on account-ui').toContain('text/html');
});

test('admin-ui sends the Admin API to the admin listener', async () => {
  const res = await get(`${env.adminUrl}/admin/v1/tenants?limit=1`, true);
  expect(res.status, 'GET /admin/v1/tenants on admin-ui').toBe(200);
  expect(res.type, 'GET /admin/v1/tenants on admin-ui').toContain('json');
});

test('admin-ui does not send the public API paths to the server', async () => {
  for (const path of ['/health/ready', '/.well-known/openid-configuration', '/oauth2/jwks', '/v1/flows']) {
    const res = await get(`${env.adminUrl}${path}`);
    expect(res.type, `GET ${path} on admin-ui`).toContain('text/html');
  }
});
