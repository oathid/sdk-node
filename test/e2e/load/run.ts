// Load test of the flow steps of the Flow API, with vegeta (MIT license).
//
// For each step, the script makes the requests first (each submit needs its
// own flow), and then vegeta sends them at a constant rate. The script reads
// the 95th percentile of the latency of each step from the vegeta report.
//
// Node.js 26 runs this file directly: node test/e2e/load/run.ts
//
// Modes:
//   --mode=record  write the result to test/e2e/baseline.json
//   --mode=check   compare the result with the baseline, and fail if a step
//                  is slower than the baseline plus the tolerance
//   --mode=auto    check if the baseline has this environment, else record
//
// The steps of the recovery and settings flows run only if the server has the
// flow. Else the script skips them, and the result has no value for them.
//
// Environment variables:
//   OATHID_ISSUER        the public site (default http://localhost:8000)
//   OATHID_ADMIN_URL     the admin site (default http://localhost:8001)
//   OATHID_MAILPIT_URL   the Mailpit API, for the email codes (default http://localhost:8025)
//   OATHID_DEV_ADMIN_KEY the API key of the dev stack
//   OATHID_CLIENT_ID     the client (default cli_sample)
//   LOAD_ENV             the name of the environment, for example
//                        ci-ubuntu-24.04 (default local-<platform>-<arch>)
//   LOAD_RATE            requests each second (default 20)
//   LOAD_DURATION        seconds of each step (default 15)
//   LOAD_TOLERANCE       permitted increase of the p95, 0.25 is 25 % (default 0.25)
//   LOAD_MIN_SLACK_MS    minimum permitted increase in ms, for very fast steps (default 5)
//   LOAD_BASELINE_FILE   the baseline file (default test/e2e/baseline.json)
//   VEGETA               the vegeta command (default: vegeta in PATH, else
//                        "go run github.com/tsenart/vegeta/v12@v12.13.0")

import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { arch, platform } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const baselinePath = process.env.LOAD_BASELINE_FILE ?? join(here, '..', 'baseline.json');
const outDir = join(here, 'out');

const issuer = process.env.OATHID_ISSUER ?? 'http://localhost:8000';
const adminUrl = process.env.OATHID_ADMIN_URL ?? 'http://localhost:8001';
const mailpitUrl = process.env.OATHID_MAILPIT_URL ?? 'http://localhost:8025';
const adminKey = process.env.OATHID_DEV_ADMIN_KEY ?? 'oak_dev_local_only_0000000000000000';
const tenantSlug = process.env.OATHID_TENANT_SLUG ?? 'dev';
const clientId = process.env.OATHID_CLIENT_ID ?? 'cli_sample';
const envName = process.env.LOAD_ENV ?? `local-${platform()}-${arch()}`;
const rate = Number(process.env.LOAD_RATE ?? 20);
const duration = Number(process.env.LOAD_DURATION ?? 15);
const tolerance = Number(process.env.LOAD_TOLERANCE ?? 0.25);
const minSlackMs = Number(process.env.LOAD_MIN_SLACK_MS ?? 5);
const mode = (process.argv.find((a) => a.startsWith('--mode=')) ?? '--mode=auto').slice(7) as 'auto' | 'record' | 'check';
const VEGETA_MODULE = 'github.com/tsenart/vegeta/v12@v12.13.0';

if (!['auto', 'record', 'check'].includes(mode)) {
  console.error(`Unknown mode "${mode}". Use --mode=auto, --mode=record or --mode=check.`);
  process.exit(2);
}

const requestsPerStep = rate * duration;

// ---------------------------------------------------------------------------
// HTTP helpers

interface Flow {
  id: string;
  csrf_token?: string;
  step?: { name: string } | null;
  result?: { type: string } | null;
}

interface StepResult {
  requests: number;
  success_ratio: number;
  status_codes: Record<string, number>;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  max_ms: number;
}

interface EnvironmentBaseline {
  recorded_at: string;
  tool: string;
  rate_per_second: number;
  duration_seconds: number;
  steps: Record<string, StepResult>;
}

interface Baseline {
  description?: string;
  environments: Record<string, EnvironmentBaseline>;
}

function cookieJar(initial = '') {
  const jar = new Map<string, string>();
  for (const pair of initial.split(';')) {
    const i = pair.indexOf('=');
    if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  return {
    keep(res: Response): void {
      for (const raw of res.headers.getSetCookie()) {
        const pair = raw.split(';')[0];
        const i = pair.indexOf('=');
        jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
      }
    },
    header(): string {
      return [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
    },
  };
}

// A pooled connection can close while vegeta runs. Thus retry a request
// that fails before the response.
async function fetchRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
  for (let i = 1; ; i++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      if (i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 200 * i));
    }
  }
}

const flowHeaders: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json', Origin: issuer };
const startBody = JSON.stringify({ type: 'sign_in', mode: 'browser', client_id: clientId });
const startBodyOf = (type: string): string => JSON.stringify({ type, mode: 'browser', client_id: clientId });

/** Starts a flow. `session` is the cookie header of a session, for a flow that needs one (settings). */
async function startFlow(type = 'sign_in', session = ''): Promise<{ flow: Flow; cookie: string }> {
  const jar = cookieJar(session);
  const headers = session ? { ...flowHeaders, Cookie: session } : flowHeaders;
  const res = await fetchRetry(`${issuer}/v1/flows`, { method: 'POST', headers, body: startBodyOf(type) });
  jar.keep(res);
  if (res.status !== 200 && res.status !== 201) throw new Error(`POST /v1/flows (${type}): HTTP ${res.status} ${await res.text()}`);
  return { flow: (await res.json()) as Flow, cookie: jar.header() };
}

/** Submits a step of a flow, and keeps the cookies of the response. */
async function submitStep(flow: Flow, jar: ReturnType<typeof cookieJar>, values: Record<string, unknown>): Promise<Flow> {
  const res = await fetchRetry(`${issuer}/v1/flows/${flow.id}/submit`, {
    method: 'POST',
    headers: { ...flowHeaders, Cookie: jar.header(), 'X-OathID-CSRF': flow.csrf_token ?? '' },
    body: JSON.stringify({ step: flow.step?.name, values }),
  });
  jar.keep(res);
  if (res.status !== 200) throw new Error(`Submit of step ${flow.step?.name}: HTTP ${res.status} ${await res.text()}`);
  const next = (await res.json()) as Flow;
  return { ...next, csrf_token: next.csrf_token ?? flow.csrf_token };
}

async function admin(path: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetchRetry(`${adminUrl}/admin/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${adminKey}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  return res;
}

// ---------------------------------------------------------------------------
// Risk policy: the load test sends many requests from one IP address. The
// velocity rules of the default policy stop the test (for example
// ip_identifiers blocks from 10 identifiers). Thus the script sets a policy
// with very high thresholds, and restores the original policy at the end.
// LOAD_RISK_POLICY_FILE gives the body of that policy as JSON
// (load/risk-policy-load.json). Without that variable, the script does not
// change the policy.

let tenantId: string | undefined;

async function devTenantId(): Promise<string> {
  if (tenantId) return tenantId;
  const tenants = (await (await admin('/tenants?limit=200')).json()) as { data: { id: string; slug: string }[] };
  const tenant = tenants.data.find((t) => t.slug === tenantSlug);
  if (!tenant) throw new Error(`No tenant with the slug ${tenantSlug}`);
  tenantId = tenant.id;
  return tenantId;
}

async function relaxRiskPolicy(): Promise<() => Promise<void>> {
  const file = process.env.LOAD_RISK_POLICY_FILE;
  if (!file) return async () => {};
  const path = `/tenants/${await devTenantId()}/risk-policy`;
  const current = await admin(path);
  if (!current.ok) throw new Error(`GET ${path}: HTTP ${current.status}`);
  // updated_at is read-only. Do not send it back.
  const { updated_at: _readOnly, ...originalPolicy } = (await current.json()) as Record<string, unknown>;
  const original = JSON.stringify(originalPolicy);
  const etag = current.headers.get('etag');
  const put = await admin(path, { method: 'PUT', body: readFileSync(file, 'utf8'), headers: etag ? { 'If-Match': etag } : {} });
  // A change of the policy changes the ETag. Read it again for the restore.
  if (!put.ok) throw new Error(`PUT ${path}: HTTP ${put.status} ${await put.text()}`);
  console.log(`Risk policy of tenant ${tenantSlug}: set from ${file}`);
  return async () => {
    const now = await admin(path);
    const tag = now.headers.get('etag');
    const res = await admin(path, { method: 'PUT', body: original, headers: tag ? { 'If-Match': tag } : {} });
    console.log(`Risk policy of tenant ${tenantSlug}: restored (HTTP ${res.status})`);
  };
}

// ---------------------------------------------------------------------------
// Persons and email codes: the recovery steps need verified email addresses and
// their codes, and the settings steps need a session.

/** Makes an identity with a verified email address (Admin API). */
async function verifiedIdentity(email: string): Promise<void> {
  const res = await admin(`/tenants/${await devTenantId()}/identities`, {
    method: 'POST',
    headers: { 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ traits: { email }, verified: true }),
  });
  if (res.status !== 201) throw new Error(`POST identities: HTTP ${res.status} ${await res.text()}`);
}

/** Gives the 6-digit code of the newest email to an address in Mailpit. */
async function emailCode(email: string, timeoutMs = 30_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  const query = encodeURIComponent(`to:"${email}"`);
  while (Date.now() < deadline) {
    const found = (await (await fetchRetry(`${mailpitUrl}/api/v1/search?query=${query}&limit=1`, {})).json()) as { messages?: { ID: string }[] };
    const id = found.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetchRetry(`${mailpitUrl}/api/v1/message/${id}`, {})).json()) as { Subject?: string; Text?: string };
      const match = `${message.Subject ?? ''}\n${message.Text ?? ''}`.match(/\b(\d{6})\b/);
      if (match) return match[1];
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No email code for ${email} in ${timeoutMs} ms`);
}

/** Signs in a new person with an email code, and gives the cookie header with the session. */
async function signedInSession(email: string): Promise<string> {
  await verifiedIdentity(email);
  const { flow, cookie } = await startFlow('sign_in');
  const jar = cookieJar(cookie);
  let next = await submitStep(flow, jar, { identifier: email, method: 'email_code' });
  next = await submitStep(next, jar, { code: await emailCode(email) });
  if (next.step?.name === 'passkey_enroll') next = await submitStep(next, jar, { action: 'skip' });
  if (next.result?.type !== 'session') throw new Error(`The sign-in of ${email} gave no session: step ${next.step?.name}`);
  return jar.header();
}

/**
 * Asks the server for a flow type without a session. A server without the type gives 400.
 * The recovery flow starts without a session (201). The settings flow needs a session (401).
 */
async function hasFlowType(type: string, expected: number): Promise<boolean> {
  const res = await fetchRetry(`${issuer}/v1/flows`, { method: 'POST', headers: flowHeaders, body: startBodyOf(type) });
  await res.body?.cancel();
  if (res.status !== expected) console.log(`The server has no ${type} flow (POST /v1/flows gave HTTP ${res.status}): its steps do not run.`);
  return res.status === expected;
}

// ---------------------------------------------------------------------------
// Targets: one JSON line for each request, in the vegeta JSON target format.

function target(method: string, url: string, headers: Record<string, string>, body?: string): string {
  const header = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k, [v]]));
  const t: { method: string; url: string; header: Record<string, string[]>; body?: string } = { method, url, header };
  if (body !== undefined) t.body = Buffer.from(body).toString('base64');
  return JSON.stringify(t);
}

async function inBatches<T>(count: number, size: number, fn: (i: number) => Promise<T>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < count; i += size) {
    const batch = await Promise.all(Array.from({ length: Math.min(size, count - i) }, (_, j) => fn(i + j)));
    out.push(...batch);
  }
  return out;
}

// The state that a step gives to the next step of the same flow.
const recovery: { flows: Array<{ flow: Flow; cookie: string; email: string }> } = { flows: [] };
const settings: { session: string; flows: Array<{ flow: Flow; cookie: string }> } = { session: '', flows: [] };

function submitTarget(flow: Flow, cookie: string, values: Record<string, unknown>, step = flow.step?.name ?? ''): string {
  return target(
    'POST',
    `${issuer}/v1/flows/${flow.id}/submit`,
    { ...flowHeaders, Cookie: cookie, 'X-OathID-CSRF': flow.csrf_token ?? '' },
    JSON.stringify({ step, values }),
  );
}

// A step gives the vegeta targets, or null if the server does not have its flow.
const steps: Record<string, () => Promise<string[] | null>> = {
  // POST /v1/flows: start a sign_in flow.
  async start_flow() {
    return Array.from({ length: requestsPerStep }, () => target('POST', `${issuer}/v1/flows`, flowHeaders, startBody));
  },
  // GET /v1/flows/{id}: read the current state of a flow.
  async read_flow() {
    const flows = await inBatches(Math.min(requestsPerStep, 50), 10, () => startFlow());
    return Array.from({ length: requestsPerStep }, (_, i) => {
      const { flow, cookie } = flows[i % flows.length];
      return target('GET', `${issuer}/v1/flows/${flow.id}`, { Accept: 'application/json', Origin: issuer, Cookie: cookie });
    });
  },
  // POST /v1/flows/{id}/submit: the identifier step, with the email code
  // method. Each request has its own flow and its own identifier.
  async submit_identifier() {
    const run = Date.now().toString(36);
    const flows = await inBatches(requestsPerStep, 20, () => startFlow());
    return flows.map(({ flow, cookie }, i) =>
      target(
        'POST',
        `${issuer}/v1/flows/${flow.id}/submit`,
        { ...flowHeaders, Cookie: cookie, 'X-OathID-CSRF': flow.csrf_token ?? '' },
        JSON.stringify({ step: flow.step?.name ?? 'identifier', values: { identifier: `load-${run}-${i}@example.com`, method: 'email_code' } }),
      ),
    );
  },
  // The recovery flow, step identifier: a verified address and the method
  // email_code. Each request has its own flow and its own person, thus each
  // request sends an email code.
  async recovery_identifier() {
    if (!(await hasFlowType('recovery', 201))) return null;
    const run = Date.now().toString(36);
    recovery.flows = await inBatches(requestsPerStep, 20, async (i) => {
      const email = `load-recovery-${run}-${i}@example.com`;
      await verifiedIdentity(email);
      return { ...(await startFlow('recovery')), email };
    });
    return recovery.flows.map(({ flow, cookie, email }) => submitTarget(flow, cookie, { identifier: email, method: 'email_code' }, 'identifier'));
  },
  // The recovery flow, step code: the code from the email of the step
  // identifier. The next step is passkey_enroll, or the result session.
  async recovery_code() {
    if (recovery.flows.length === 0) return null;
    const codes = await inBatches(recovery.flows.length, 20, (i) => emailCode(recovery.flows[i].email));
    return recovery.flows.map(({ flow, cookie }, i) => submitTarget(flow, cookie, { code: codes[i] }, 'code'));
  },
  // POST /v1/flows: start a settings flow with the session of one person.
  async settings_start() {
    if (!(await hasFlowType('settings', 401))) return null;
    settings.session = await signedInSession(`load-settings-${Date.now().toString(36)}@example.com`);
    const body = startBodyOf('settings');
    return Array.from({ length: requestsPerStep }, () => target('POST', `${issuer}/v1/flows`, { ...flowHeaders, Cookie: settings.session }, body));
  },
  // The settings flow, step settings: save the profile. Each request has its
  // own flow. The flow stays at the step settings.
  async settings_save_profile() {
    if (!settings.session) return null;
    settings.flows = await inBatches(requestsPerStep, 20, () => startFlow('settings', settings.session));
    return settings.flows.map(({ flow, cookie }, i) => submitTarget(flow, cookie, { action: 'save_profile', 'traits.name': `Load ${i}` }, 'settings'));
  },
  // The settings flow, step settings: done. The flows of the step
  // settings_save_profile end with the result redirect.
  async settings_done() {
    if (settings.flows.length === 0) return null;
    return settings.flows.map(({ flow, cookie }) => submitTarget(flow, cookie, { action: 'done' }, 'settings'));
  },
};

// ---------------------------------------------------------------------------
// vegeta

function vegetaCommand(): string[] {
  if (process.env.VEGETA) return process.env.VEGETA.split(' ');
  const found = spawnSync('vegeta', ['-version'], { stdio: 'ignore' });
  return found.status === 0 ? ['vegeta'] : ['go', 'run', VEGETA_MODULE];
}

function vegeta(args: string[]): string {
  const [cmd, ...pre] = vegetaCommand();
  return execFileSync(cmd, [...pre, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
}

function attack(name: string, lines: string[]): StepResult {
  const targets = join(outDir, `${name}.targets.jsonl`);
  const results = join(outDir, `${name}.bin`);
  writeFileSync(targets, lines.join('\n') + '\n');
  vegeta(['attack', '-format=json', `-targets=${targets}`, `-rate=${rate}/s`, `-duration=${duration}s`, '-timeout=10s', `-output=${results}`]);
  const report = JSON.parse(vegeta(['report', '-type=json', results]));
  const ms = (ns: number): number => Math.round((ns / 1e6) * 100) / 100;
  return {
    requests: report.requests,
    success_ratio: report.success,
    status_codes: report.status_codes,
    p50_ms: ms(report.latencies['50th']),
    p95_ms: ms(report.latencies['95th']),
    p99_ms: ms(report.latencies['99th']),
    max_ms: ms(report.latencies.max),
  };
}

// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  mkdirSync(outDir, { recursive: true });
  const baseline: Baseline = existsSync(baselinePath)
    ? (JSON.parse(readFileSync(baselinePath, 'utf8')) as Baseline)
    : { environments: {} };
  baseline.environments ??= {};
  const recorded = baseline.environments[envName];
  const effective = mode === 'auto' ? (recorded?.steps ? 'check' : 'record') : mode;
  console.log(`Load test: environment ${envName}, mode ${effective}, ${rate} requests/s for ${duration} s per step`);

  const restore = await relaxRiskPolicy();
  const results: Record<string, StepResult> = {};
  let failed = false;
  try {
    for (const [name, build] of Object.entries(steps)) {
      const lines = await build();
      if (lines === null) {
        console.log(`${name.padEnd(22)} skipped: the server does not have the flow of this step`);
        continue;
      }
      const r = attack(name, lines);
      results[name] = r;
      console.log(`${name.padEnd(22)} p50 ${r.p50_ms} ms  p95 ${r.p95_ms} ms  p99 ${r.p99_ms} ms  success ${r.success_ratio}  ${JSON.stringify(r.status_codes)}`);
      if (r.success_ratio < 0.99) {
        console.error(`FAIL ${name}: success ratio ${r.success_ratio} is less than 0.99. The p95 is not valid.`);
        failed = true;
      }
    }
  } finally {
    await restore();
  }

  if (effective === 'check' && recorded?.steps) {
    for (const [name, r] of Object.entries(results)) {
      const base = recorded.steps[name]?.p95_ms;
      if (base === undefined) continue;
      const limit = Math.round(Math.max(base * (1 + tolerance), base + minSlackMs) * 100) / 100;
      const ok = r.p95_ms <= limit;
      console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: p95 ${r.p95_ms} ms, baseline ${base} ms, limit ${limit} ms`);
      if (!ok) failed = true;
    }
  }

  if (effective === 'record' && !failed) {
    baseline.description =
      'p95 latency of each flow step of the Flow API, measured with vegeta against the Compose stack. ' +
      'test/e2e/load/run.ts writes this file. Compare results only in the same environment.';
    baseline.environments[envName] = {
      recorded_at: new Date().toISOString(),
      tool: VEGETA_MODULE,
      rate_per_second: rate,
      duration_seconds: duration,
      // A skipped step keeps its earlier value: a server without a flow does not remove it.
      steps: { ...recorded?.steps, ...results },
    };
    writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n');
    console.log(`Wrote ${baselinePath}`);
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify({ environment: envName, mode: effective, steps: results }, null, 2) + '\n');
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
