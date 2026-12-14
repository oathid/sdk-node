import { expect, test } from '@playwright/test';
import * as ui from '../support/account-ui';
import { personEmail, uniqueEmail } from '../support/env';
import { FlowClient, type ApiResponse, type Flow, type Problem } from '../support/flow-api';
import { Inbox } from '../support/mailpit';
import { authorize, client, discover } from '../support/oidc';
import { expectRiskEvent, expected, riskEventIds } from '../support/risk';
import { withRiskPolicy, type RiskPolicy } from '../support/admin-api';

// Gate: the attack simulator (a gate of release 1). Each attack must cause
// the expected action of the risk engine, with cause codes. The API response
// shows the action. The audit event of the decision shows the action and the
// cause codes.
//
// The tests run in this sequence. The last attack blocks the IP address of
// the test runner, thus it must be the last test of the suite.

test.describe.configure({ mode: 'serial' });

const MAX_CODE_GUESSES = Number(process.env.OATHID_ATTACK_MAX_CODE_GUESSES ?? 20);
const MAX_IDENTIFIERS = Number(process.env.OATHID_ATTACK_MAX_IDENTIFIERS ?? 40);

/*
 * The gates before the attack simulator send many flow submits with many identifiers
 * from the IP address of the runner. These counts can start the velocity rules before
 * the rule of an attack. Thus each attack turns off the velocity rules that it does not
 * examine: their thresholds become too high to reach. The counts stay, and the
 * original policy comes back after the attack.
 */
const VELOCITY_RULES = ['ip_velocity', 'identifier_velocity', 'ip_identifiers'] as const;

function onlyVelocityRule(policy: RiskPolicy, keep?: (typeof VELOCITY_RULES)[number]): RiskPolicy {
  const out: RiskPolicy = { ...policy };
  for (const rule of VELOCITY_RULES) {
    if (rule === keep) continue;
    out[rule] = { ...(policy[rule] as Record<string, unknown> | undefined), delay_threshold: 1_000_000, block_threshold: 1_000_000 };
  }
  return out;
}

/** Gives a 6-digit code that is not the correct code. */
function wrongCode(correct: string, n: number): string {
  let guess = String((Number(correct) + 1 + n * 7919) % 1_000_000).padStart(6, '0');
  if (guess === correct) guess = String((Number(guess) + 1) % 1_000_000).padStart(6, '0');
  return guess;
}

/**
 * Makes sure that a response is a block of the risk engine: 429 with
 * Retry-After and one of the expected problem codes.
 */
function expectBlock(res: ApiResponse<unknown>, codes: Array<'email_code_locked' | 'rate_limited'>): void {
  expect(res.status, JSON.stringify(res.body)).toBe(429);
  expect(codes).toContain((res.body as Problem).code);
  expect(res.headers.get('retry-after'), 'Retry-After header').toBeTruthy();
}

/*
 * Code guessing. The gate accepts two behaviours of the server:
 * - Up to server release 0.2: after max_failures incorrect codes, the engine locks the
 *   identifier: 429 `email_code_locked`.
 * - From oathid/oathid issue #14: a flow fails after 5 incorrect codes, each code
 *   submit for the identifier gets a growing delay, and after max_failures incorrect
 *   codes from one IP address, the engine blocks that address: 429 `rate_limited`.
 * In the two cases, the audit event has the action `block` and the cause code
 * `code_guessing`. The test sets a short lock time and a short delay, and waits until
 * the block ends. Thus the next tests can use the IP address of the runner.
 */
const LOCK_SECONDS = 15;

test('guesses of an email code: the engine stops the guesses', async () => {
  test.setTimeout(180_000);
  const { policy, restore } = await withRiskPolicy((p) => ({
    ...onlyVelocityRule(p),
    code_guessing: { ...p.code_guessing, lock_seconds: LOCK_SECONDS },
    delay_ms: 10,
  }));
  try {
    const before = await riskEventIds();
    const email = uniqueEmail('atk-code');
    const inbox = await Inbox.open(email);
    const maxFailures = policy.code_guessing?.max_failures ?? 10;
    const limit = Math.max(MAX_CODE_GUESSES, maxFailures * 2 + 5);

    let api = new FlowClient();
    let flow: Flow | undefined;
    let correct = '';
    let blocked: ApiResponse<Flow & Problem> | undefined;
    let guesses = 0;
    while (guesses < limit && !blocked) {
      if (!flow || flow.state === 'failed') {
        // A new flow for the same identifier, also after a failed flow.
        api = new FlowClient();
        const started = await api.start('sign_in');
        if (started.status === 429) {
          blocked = started as ApiResponse<Flow & Problem>;
          break;
        }
        expect(started.status, JSON.stringify(started.body)).toBe(201);
        const sent = await api.submit(started.body, { identifier: email, method: 'email_code' });
        if (sent.status === 429) {
          blocked = sent;
          break;
        }
        expect(sent.status, JSON.stringify(sent.body)).toBe(200);
        flow = sent.body;
        expect(flow.step?.name).toBe('code');
        correct = await inbox.nextCode();
      }
      guesses++;
      const res = await api.submit(flow, { code: wrongCode(correct, guesses) });
      if (res.status === 429) blocked = res;
      else {
        expect(res.status, `guess ${guesses}: ${JSON.stringify(res.body)}`).toBe(400);
        flow = res.body;
      }
    }
    expect(blocked, `the engine did not stop ${limit} guesses`).toBeDefined();
    expectBlock(blocked!, ['email_code_locked', 'rate_limited']);
    test.info().annotations.push({
      type: 'guesses before the block',
      description: `${guesses} (${(blocked!.body as Problem).code})`,
    });

    // The identifier is locked, or the source is blocked: the correct code does not sign in.
    if (flow && flow.state !== 'failed') {
      const late = await api.submit(flow, { code: correct });
      expect(late.status, JSON.stringify(late.body)).not.toBe(200);
    }

    await expectRiskEvent(expected.codeGuessing, before);

    // Wait until the block ends, thus the next tests can use this IP address. The block
    // lasts code_guessing.lock_seconds, and Retry-After gives the time left. A wait loop
    // with POST /v1/flows does not show the end: the source block applies only to the
    // flow submits.
    const retryAfter = Number(blocked!.headers.get('retry-after'));
    expect(retryAfter, 'the block lasts the lock time of the test policy').toBeLessThanOrEqual(LOCK_SECONDS + 5);
    await new Promise((resolve) => setTimeout(resolve, (retryAfter + 2) * 1000));
  } finally {
    await restore();
  }
});

test('reuse of a refresh token: the engine revokes the session', async ({ page }) => {
  const before = await riskEventIds();
  const config = await discover();
  // Person B of the quickstart suite. A new person here would increase the
  // count of different identifiers from the IP address of the runner.
  const email = personEmail('person-b');
  const inbox = await Inbox.open(email);
  // The sign-in must not get a delay or a block of a velocity rule.
  const { restore } = await withRiskPolicy((p) => onlyVelocityRule(p));
  let tokens: Awaited<ReturnType<typeof authorize>>['tokens'];
  try {
    ({ tokens } = await authorize(page, config, async (p) => {
      await ui.signInWithEmailCode(p, email, inbox);
      await ui.answerPasskeyOffer(p, false);
    }));
  } finally {
    await restore();
  }
  const stolen = tokens.refresh_token!;
  expect(stolen, 'refresh token for offline_access').toBeTruthy();

  // The real app refreshes, and gets a new refresh token.
  const legit = await client.refreshTokenGrant(config, stolen);
  expect(legit.refresh_token).toBeTruthy();

  // The attacker uses the stolen refresh token. That token is used at this time.
  await expect(client.refreshTokenGrant(config, stolen)).rejects.toMatchObject({ error: 'invalid_grant' });

  // OathID revoked all tokens of the session. The new refresh token of the
  // real app also fails.
  await expect(client.refreshTokenGrant(config, legit.refresh_token!)).rejects.toMatchObject({
    error: 'invalid_grant',
  });

  await expectRiskEvent(expected.refreshTokenReuse, before);
});

test('many identifiers from one IP address: the engine blocks the source', async () => {
  const before = await riskEventIds();
  let blocked: ApiResponse<unknown> | undefined;
  let attempts = 0;

  // Only the rule ip_identifiers can block. Its thresholds stay.
  const { restore } = await withRiskPolicy((p) => onlyVelocityRule(p, 'ip_identifiers'));
  try {
    for (let n = 0; n < MAX_IDENTIFIERS && !blocked; n++) {
      attempts++;
      const api = new FlowClient();
      const started = await api.start('sign_in');
      if (started.status === 429) {
        blocked = started;
        break;
      }
      expect(started.status, JSON.stringify(started.body)).toBe(201);
      const res = await api.submit(started.body, { identifier: uniqueEmail(`atk-ip${n}`), method: 'email_code' });
      if (res.status === 429) blocked = res;
      else expect(res.status, `identifier ${n + 1}: ${JSON.stringify(res.body)}`).toBe(200);
    }
  } finally {
    await restore();
  }

  expect(blocked, `the engine did not stop ${MAX_IDENTIFIERS} identifiers from one IP address`).toBeDefined();
  expectBlock(blocked!, ['rate_limited']);
  test.info().annotations.push({ type: 'identifiers before the block', description: String(attempts) });

  await expectRiskEvent(expected.identifiersFromOneIp, before);
});
