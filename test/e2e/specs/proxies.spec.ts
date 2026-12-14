import { expect, test } from '@playwright/test';
import { auditEvents, withRiskPolicy, type AuditEvent } from '../support/admin-api';
import { env } from '../support/env';
import { FlowClient } from '../support/flow-api';
import { RISK_AUDIT_ACTION } from '../support/risk';

// Gate (issue #57): behind a load balancer, the server gets the address of the
// client, not the address of the load balancer.
//
// The test stack has two account-ui containers (deploy/compose.yaml):
// - account-ui (env.issuer, 172.30.57.10) has no OATHID_UI_TRUSTED_PROXIES. It is
//   the edge: Caddy sets X-Forwarded-For to its TCP peer.
// - account-ui-behind-lb (env.behindLbUrl, 172.30.57.12) trusts 172.30.57.1/32.
//   The test runner is the load balancer: its requests come from the gateway of
//   the network (env.runnerAddress). Caddy keeps X-Forwarded-For and appends the
//   address of the runner.
//
// The server trusts the three UI containers and the gateway
// (OATHID_TRUSTED_PROXIES). It reads X-Forwarded-For from the right, and takes
// the first address that it does not trust. If it trusts all the addresses, it
// takes the leftmost address. Through account-ui, the header has only the
// gateway, thus the server takes the gateway.
//
// A server before 0.7.0 ignores OATHID_TRUSTED_PROXIES. It takes the rightmost
// address that is not private, or the leftmost address if all the addresses are
// private. Thus the results of the two tests are the same.
//
// Each test sends one flow submit with a false client address in
// X-Forwarded-For, and reads the address in the audit event of the risk
// decision. A test policy gives a decision for each submit: the rule ip_velocity
// with delay_threshold 1. The submit has no identifier, thus it adds no
// identifier to the counts of the risk engine.

/** The address that the client writes in X-Forwarded-For (RFC 2544 range). */
const CLIENT = '198.18.0.7';

let restore: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  ({ restore } = await withRiskPolicy((p) => ({
    ...p,
    ip_velocity: { ...(p.ip_velocity as Record<string, unknown>), delay_threshold: 1 },
    delay_ms: 10,
  })));
});

test.afterAll(async () => {
  await restore?.();
});

/**
 * Sends one flow submit through a UI container with X-Forwarded-For, and gives
 * the address in the audit event of its risk decision.
 */
async function addressOfSubmit(base: string): Promise<AuditEvent['ip_address']> {
  const api = new FlowClient(base, env.issuer, { 'X-Forwarded-For': CLIENT });
  const started = await api.start('sign_in');
  expect(started.status, JSON.stringify(started.body)).toBe(201);
  const flow = started.body;
  // The risk engine examines the submit before the flow examines the values.
  const res = await api.submit(flow, {});
  expect(res.status, JSON.stringify(res.body)).toBeLessThan(500);

  let event: AuditEvent | undefined;
  await expect
    .poll(
      async () => {
        event = (await auditEvents(RISK_AUDIT_ACTION)).find((e) => e.target.id === flow.id);
        return event !== undefined;
      },
      { message: `a ${RISK_AUDIT_ACTION} audit event for the flow ${flow.id}` },
    )
    .toBe(true);
  return event!.ip_address;
}

test('behind a trusted load balancer, the server gets the address of the client', async () => {
  const address = await addressOfSubmit(env.behindLbUrl);
  expect(address, 'ip_address of the risk decision, through account-ui-behind-lb').toBe(CLIENT);
});

test('without OATHID_UI_TRUSTED_PROXIES, the server gets the TCP peer of the image', async () => {
  const address = await addressOfSubmit(env.issuer);
  expect(address, 'ip_address of the risk decision, through account-ui').toBe(env.runnerAddress);
});
