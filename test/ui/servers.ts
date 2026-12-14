/*
 * The addresses of the preview servers of the UI tests. Set OATHID_ACCOUNT_PORT and
 * OATHID_ADMIN_PORT to use different ports, for example for two worktrees on one computer.
 * playwright.config.ts and the tests use these values. Do not write a port in a test.
 */
function port(name: string, fallback: number): number {
  const value = process.env[name];
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${name} must be a TCP port, not "${value}"`);
  }
  return parsed;
}

export const ACCOUNT_PORT = port('OATHID_ACCOUNT_PORT', 4173);
export const ADMIN_PORT = port('OATHID_ADMIN_PORT', 4174);

/** The origin of the account app. */
export const ACCOUNT_URL = `http://localhost:${ACCOUNT_PORT}`;
/** The origin of the admin app. */
export const ADMIN_URL = `http://localhost:${ADMIN_PORT}`;
