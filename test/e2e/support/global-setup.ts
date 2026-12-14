import { withRiskPolicy, withoutVelocityRules } from './admin-api';
import { env } from './env';

// Waits until each part of the Compose stack answers. The first start of the
// stack runs the migrations and the dev seed, thus it can take some time.

const TIMEOUT_MS = Number(process.env.OATHID_E2E_STARTUP_TIMEOUT_MS ?? 180_000);

async function waitFor(name: string, url: string, init?: RequestInit): Promise<void> {
  const deadline = Date.now() + TIMEOUT_MS;
  let last = '';
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(5_000) });
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (err) {
      last = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error(`${name} at ${url} did not become ready in ${TIMEOUT_MS} ms (last result: ${last})`);
}

export default async function globalSetup(): Promise<void> {
  // The workers start after this function, thus they get this value.
  process.env.OATHID_E2E_RUN_ID ??= env.runId;

  await waitFor('oathid (public listener)', `${env.issuer}/health/ready`);
  await waitFor('OIDC discovery', `${env.issuer}/.well-known/openid-configuration`);
  await waitFor('Admin API', `${env.adminUrl}/admin/v1/tenants?limit=1`, {
    headers: { Authorization: `Bearer ${env.adminKey}` },
  });
  await waitFor('sample app', `${env.sampleUrl}/config.json`);
  await waitFor('Mailpit', `${env.mailpitUrl}/api/v1/info`);

  // The persons of the suite ask for many email codes in 24 hours. The server
  // delays each code send after the free codes of an identifier (oathid/oathid
  // issue #14), thus the suite turns that delay off for the dev tenant:
  // code_guessing.max_code_wait_seconds = 0. A server before issue #14 ignores
  // the field.
  //
  // All gates send their flow submits from the IP address of the runner. With
  // the gates of the Preview 2 server features, these submits are more than the
  // velocity rules of the default policy permit (ip_velocity, ip_identifiers and
  // identifier_velocity). Thus the suite turns the velocity rules off: their
  // thresholds become too high to reach. The attack simulator sets the
  // thresholds of the rule of each attack itself (specs/attacks.spec.ts). The
  // other values of the policy stay. The test stack is only for tests, thus the
  // suite does not restore the policy.
  await withRiskPolicy((policy) => ({
    ...withoutVelocityRules(policy),
    code_guessing: { ...policy.code_guessing, max_code_wait_seconds: 0 },
  }));
}
