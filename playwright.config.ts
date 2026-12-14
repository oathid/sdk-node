import { existsSync } from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';
import { ACCOUNT_PORT, ACCOUNT_URL, ADMIN_PORT, ADMIN_URL } from './test/ui/servers';

/*
 * The UI tests run the built apps in Chromium, Firefox and WebKit (record 0023).
 * The passkey tests run in Chromium only: the helpers in test/ui/webauthn.ts skip them
 * in the other browsers.
 *
 * Set OATHID_BROWSER_CHANNEL to select a Chromium channel, for example "chrome".
 * If no channel is set and the Playwright Chromium is not installed, the tests use Google Chrome.
 * The channel applies to the Chromium projects only.
 */
function browserChannel(): string | undefined {
  const fromEnv = process.env.OATHID_BROWSER_CHANNEL;
  if (fromEnv) {
    return fromEnv === 'bundled' ? undefined : fromEnv;
  }
  return existsSync(chromium.executablePath()) ? 'chromium' : 'chrome';
}

const channel = browserChannel();

/* Set OATHID_A11Y_APPS to "account" or "admin" to test one app only. */
const apps = (process.env.OATHID_A11Y_APPS ?? 'account,admin').split(',').map((a) => a.trim());

/* Set OATHID_ACCOUNT_PORT and OATHID_ADMIN_PORT to use different ports (test/ui/servers.ts). */
const servers = {
  account: {
    command: `yarn workspace @oathid/account-app vite preview --outDir dist-test --port ${ACCOUNT_PORT} --strictPort`,
    url: ACCOUNT_URL,
    reuseExistingServer: !process.env.CI,
  },
  admin: {
    command: `yarn workspace @oathid/admin-app vite preview --outDir dist-test --port ${ADMIN_PORT} --strictPort`,
    url: ADMIN_URL,
    reuseExistingServer: !process.env.CI,
  },
};

const appProjects = [
  { name: 'account', testMatch: /account\..*spec\.ts/, baseURL: ACCOUNT_URL },
  { name: 'admin', testMatch: /admin\..*spec\.ts/, baseURL: ADMIN_URL },
];

/*
 * OATHID_BROWSERS selects the browser engines, for example "chromium" or "chromium webkit"
 * (spaces or commas). The default is the three engines. CI sets the same variable.
 */
const ENGINES = ['chromium', 'firefox', 'webkit'] as const;
type Engine = (typeof ENGINES)[number];

function selectedEngines(): Engine[] {
  const names = (process.env.OATHID_BROWSERS ?? '').split(/[\s,]+/).filter(Boolean);
  for (const name of names) {
    if (!(ENGINES as readonly string[]).includes(name)) {
      throw new Error(`OATHID_BROWSERS: "${name}" is not a browser engine. Use ${ENGINES.join(', ')}.`);
    }
  }
  return names.length > 0 ? (names as Engine[]) : [...ENGINES];
}

const engines = selectedEngines();

/*
 * One project for each app and each browser engine, with the same test files. The
 * Chromium projects keep the names "account" and "admin". The names of the other
 * projects end with the engine, for example "account-firefox" and "admin-webkit".
 */
const projects = appProjects
  .filter((app) => apps.includes(app.name))
  .flatMap(({ name, testMatch, baseURL }) =>
    engines.map((engine) =>
      engine === 'chromium'
        ? { name, testMatch, use: { browserName: engine, ...(channel ? { channel } : {}), baseURL } }
        : { name: `${name}-${engine}`, testMatch, use: { browserName: engine, baseURL } },
    ),
  );

export default defineConfig({
  testDir: './test/ui',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  /* In CI, one worker for each CPU of the runner. The three engines make three times more tests. */
  workers: process.env.CI ? '100%' : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: {
    trace: 'retain-on-failure',
  },
  projects,
  webServer: apps.filter((a): a is keyof typeof servers => a in servers).map((a) => servers[a]),
});
