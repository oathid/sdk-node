// The addresses and the development values of the Compose stack in
// deploy/compose.yaml. Each value has an environment variable, thus the tests
// can also run against a different stack.

function value(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.length > 0 ? v : fallback;
}

export const env = {
  /** The issuer of the dev tenant. The public site: the image account-ui. */
  issuer: value('OATHID_ISSUER', 'http://localhost:8000'),
  /** The admin site: the image admin-ui. The Admin API is at /admin/v1. */
  adminUrl: value('OATHID_ADMIN_URL', 'http://localhost:8001'),
  /**
   * A second account-ui with OATHID_UI_TRUSTED_PROXIES, as behind a load balancer
   * (the service account-ui-behind-lb).
   */
  behindLbUrl: value('OATHID_BEHIND_LB_URL', 'http://localhost:8002'),
  /**
   * The address of the test runner for the UI containers: the gateway of the
   * network of the stack.
   */
  runnerAddress: value('OATHID_RUNNER_ADDRESS', '172.30.57.1'),
  /**
   * The public listener of oathid, without the UI containers. The stack publishes it for
   * the upstream tenant of the connections gate. oathid gets to it at the same URL. The
   * other tenants of the gates also use this host (`tenantIssuer`). The host must not be
   * the host of the dev tenant (`localhost`): a host of a tenant with a domain serves only
   * that tenant, and a different tenant cannot use it in its issuer.
   */
  upstreamUrl: value('OATHID_UPSTREAM_URL', 'http://127.0.0.1:8080'),
  /** The sample app. */
  sampleUrl: value('OATHID_SAMPLE_URL', 'http://localhost:3001'),
  /** The Mailpit API. */
  mailpitUrl: value('OATHID_MAILPIT_URL', 'http://localhost:8025'),
  /** The API key of the dev stack (OATHID_DEV_ADMIN_KEY in compose.yaml). */
  adminKey: value('OATHID_DEV_ADMIN_KEY', 'oak_dev_local_only_0000000000000000'),
  /** The slug of the dev tenant. */
  tenantSlug: value('OATHID_TENANT_SLUG', 'dev'),
  /** The public first-party client of the dev seed. */
  clientId: value('OATHID_CLIENT_ID', 'cli_sample'),
  /** The redirect URI of the client of the dev seed. */
  redirectUri: value('OATHID_REDIRECT_URI', 'http://localhost:3001/callback'),
  /** A text that is different for each test run. */
  runId: value('OATHID_E2E_RUN_ID', `local${Date.now().toString(36)}`),
};

/**
 * Gives the email address of a named test person of this run. The suites use
 * few persons. The default risk policy of the dev tenant delays the IP address
 * of the runner from 5 different identifiers, and blocks it from 10 (rule
 * ip_identifiers, 600 seconds). It also blocks one identifier from 12 flow
 * submits (rule identifier_velocity, 900 seconds). The global setup turns
 * these velocity rules off for the gates (support/global-setup.ts), but the
 * attack simulator turns ip_identifiers on again, and the counts stay.
 *
 * The gates in Firefox and WebKit use their own persons, because the submits
 * of one person in three browsers are more than 12. Give the browserName
 * fixture of the test. Chromium keeps the names without a suffix.
 */
export function personEmail(name: string, browserName = 'chromium'): string {
  const person = browserName === 'chromium' ? name : `${name}-${browserName}`;
  return `${person}-${env.runId}@example.com`;
}

/** Makes an email address that no earlier test run used. */
export function uniqueEmail(tag: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${tag}-${env.runId}-${rand}@example.com`;
}
