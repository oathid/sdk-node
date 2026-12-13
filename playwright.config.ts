import { existsSync } from 'node:fs';
import { chromium, defineConfig } from '@playwright/test';

/*
 * The accessibility tests run the built apps in Chromium.
 * Set OATHID_BROWSER_CHANNEL to select a browser channel, for example "chrome".
 * If no channel is set and the Playwright Chromium is not installed, the tests use Google Chrome.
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

const servers = {
  account: {
    command: 'yarn workspace @oathid/account-app vite preview --outDir dist-test --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
  admin: {
    command: 'yarn workspace @oathid/admin-app vite preview --outDir dist-test --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: !process.env.CI,
  },
};

export default defineConfig({
  testDir: './test/ui',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 30_000,
  use: {
    ...(channel ? { channel } : {}),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'account', testMatch: /account\..*spec\.ts/, use: { baseURL: 'http://localhost:4173' } },
    { name: 'admin', testMatch: /admin\..*spec\.ts/, use: { baseURL: 'http://localhost:4174' } },
  ].filter((p) => apps.includes(p.name)),
  webServer: apps.filter((a): a is keyof typeof servers => a in servers).map((a) => servers[a]),
});
