/*
 * Install the git hooks with lefthook. The root postinstall script runs this file.
 *
 * `lefthook install` writes a default lefthook.yml when no configuration exists. Thus this
 * script runs it only when a configuration of the repository exists, and it never makes a
 * new file. Without a configuration or without a git folder, it stops with no error.
 * Node.js 26 runs this file directly (type stripping).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const CONFIG_FILES = ['lefthook.yml', 'lefthook.yaml', '.lefthook.yml', '.lefthook.yaml', 'lefthook.json', 'lefthook.toml'];

const config = CONFIG_FILES.find((file) => existsSync(join(root, file)));
if (!config) {
  console.log('Git hooks: no lefthook configuration in the repository. The install of the hooks is skipped.');
  process.exit(0);
}
if (!existsSync(join(root, '.git'))) {
  console.log('Git hooks: no git folder. The install of the hooks is skipped.');
  process.exit(0);
}
if (process.env.OATHID_SKIP_HOOKS === '1') {
  console.log('Git hooks: OATHID_SKIP_HOOKS=1. The install of the hooks is skipped.');
  process.exit(0);
}

try {
  execFileSync(join(root, 'node_modules', '.bin', 'lefthook'), ['install'], { cwd: root, stdio: 'inherit' });
} catch (error) {
  /* A failed install of the hooks must not stop the install of the packages. */
  console.warn(`Git hooks: lefthook install failed: ${(error as Error).message}`);
}
