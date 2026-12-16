import { defineConfig, devices } from '@playwright/test';
import { env } from './support/env';

// OATHID_BROWSER_CHANNEL selects an installed Chromium browser, for example
// "chrome" for Google Chrome. Without it, the tests use the Chromium of
// Playwright ("playwright install chromium"). The ui/ tests of the workspace
// use the same variable. It has no effect on the Firefox and WebKit projects.
const channel = process.env.OATHID_BROWSER_CHANNEL || undefined;

const chromium = { ...devices['Desktop Chrome'], ...(channel ? { channel } : {}) };

// The gates that use the browser engine also run in Firefox and WebKit
// (record 0023): the quickstart, a11y, trace, consent, account, logout, theme, admin and
// methods (the passwords, the SMS codes and the magic links of Preview 3). Their projects have the
// engine at the end of the name, for example "quickstart-firefox". The other
// gates do not depend on the engine, thus they run in Chromium only:
// - images sends HTTP requests from Node.js, and opens no page. The project
//   also runs proxies.spec.ts (the client address behind a load balancer),
//   because that gate examines the UI images too.
// - oidc-client and attacks use a page only for the email code sign-in.
//   The quickstart gate does that sign-in in each engine. The OIDC client
//   library and the attacks run in Node.js.
// - recovery is a passkey gate: the person adds a passkey after the recovery
//   and signs in with it.
// - mfa is a passkey gate too: the step-up uses a passkey. Its TOTP and
//   recovery-code tests share one test person in one stack, thus they run in
//   one engine only.
// - The load test (load/run.ts) uses no browser.
// The passkey tests run in Chromium only, because only Chromium has a virtual
// WebAuthn authenticator (support/webauthn.ts).
//
// OATHID_BROWSERS selects the browser engines, for example "chromium" or
// "chromium webkit" (spaces or commas). The default is the three engines. CI
// sets the same variable. The workspace tests (ui/) use it too.
const ENGINES = ['chromium', 'firefox', 'webkit'];
const selected = (process.env.OATHID_BROWSERS ?? '').split(/[\s,]+/).filter(Boolean);
for (const name of selected) {
  if (!ENGINES.includes(name)) {
    throw new Error(`OATHID_BROWSERS: "${name}" is not a browser engine. Use ${ENGINES.join(', ')}.`);
  }
}
const engines = selected.length > 0 ? selected : ENGINES;

const otherEngines = [
  { engine: 'firefox', device: devices['Desktop Firefox'] },
  { engine: 'webkit', device: devices['Desktop Safari'] },
].filter(({ engine }) => engines.includes(engine));
const chromiumGates = engines.includes('chromium');
// The projects "quickstart" also run connections.spec.ts: the start of a sign-in through
// an upstream provider. It skips if the server has no connections (Preview 3). The
// projects "account" also run linked-accounts.spec.ts: the link of a test provider on the
// account page. It skips if the server has no link of a connection (Preview 3).
const engineGates = [
  { gate: 'quickstart', testMatch: /\/(quickstart|connections)\.spec\.ts$/ },
  { gate: 'a11y', testMatch: /a11y\.spec\.ts/ },
  { gate: 'trace', testMatch: /trace\.spec\.ts/ },
  { gate: 'consent', testMatch: /consent\.spec\.ts/ },
  { gate: 'account', testMatch: /(account|linked-accounts)\.spec\.ts/ },
  { gate: 'logout', testMatch: /logout\.spec\.ts/ },
  { gate: 'theme', testMatch: /theme\.spec\.ts/ },
  { gate: 'admin', testMatch: /\/admin-[^/]*\.spec\.ts$/ },
  { gate: 'methods', testMatch: /\/(password|sms|magic-link)\.spec\.ts$/ },
];

// The release gates. Each project is one gate in one browser. The projects run
// one after the other, in this sequence, with one worker. The attack
// simulator runs last, because its last attack blocks the IP address of the
// test runner.
//
// The risk engine counts the flow submits of the IP address of the runner in
// all browsers. Thus CI runs the Chromium gates with the attack simulator
// first, then starts a new stack for the gates in Firefox and WebKit. The
// scripts e2e, e2e:firefox and e2e:webkit select these sets of projects.
// OATHID_E2E_OUTPUT gives a folder for the results and the report of one run,
// for example "firefox". Thus a later run does not delete the results of an
// earlier run. CI sets it for the gates in Firefox and WebKit.
const output = process.env.OATHID_E2E_OUTPUT ? `/${process.env.OATHID_E2E_OUTPUT}` : '';

export default defineConfig({
  testDir: './specs',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  // A gate does not retry. A retry hides a test that does not give the same
  // result each time.
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  outputDir: `./test-results${output}`,
  reporter: process.env.CI
    ? [['list'], ['github'], ['html', { open: 'never', outputFolder: `playwright-report${output}` }]]
    : [['list'], ['html', { open: 'never', outputFolder: `playwright-report${output}` }]],
  globalSetup: './support/global-setup.ts',
  use: {
    baseURL: env.sampleUrl,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    ...(chromiumGates
      ? [
          { name: 'images', testMatch: /(images|proxies)\.spec\.ts/, use: chromium },
          { name: 'quickstart', testMatch: /\/(quickstart|connections)\.spec\.ts$/, use: chromium },
          { name: 'oidc-client', testMatch: /oidc-client\.spec\.ts/, use: chromium },
          { name: 'a11y', testMatch: /a11y\.spec\.ts/, use: chromium },
          { name: 'trace', testMatch: /trace\.spec\.ts/, use: chromium },
          { name: 'consent', testMatch: /consent\.spec\.ts/, use: chromium },
          { name: 'recovery', testMatch: /recovery\.spec\.ts/, use: chromium },
          { name: 'mfa', testMatch: /mfa\.spec\.ts/, use: chromium },
          { name: 'account', testMatch: /(account|linked-accounts)\.spec\.ts/, use: chromium },
          { name: 'logout', testMatch: /logout\.spec\.ts/, use: chromium },
          { name: 'theme', testMatch: /theme\.spec\.ts/, use: chromium },
          { name: 'admin', testMatch: /\/admin-[^/]*\.spec\.ts$/, use: chromium },
          { name: 'methods', testMatch: /\/(password|sms|magic-link)\.spec\.ts$/, use: chromium },
        ]
      : []),
    ...otherEngines.flatMap(({ engine, device }) =>
      engineGates.map(({ gate, testMatch }) => ({ name: `${gate}-${engine}`, testMatch, use: device })),
    ),
    ...(chromiumGates ? [{ name: 'attacks', testMatch: /attacks\.spec\.ts/, use: chromium }] : []),
  ],
});
