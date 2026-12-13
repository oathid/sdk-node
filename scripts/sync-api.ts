/*
 * Copy the OpenAPI documents from an oathid/oathid checkout into openapi/ (record 0016).
 *
 * Usage: `yarn sync:api [path of an oathid/oathid checkout]`. The default path is ../oathid.
 * The script writes the server commit of the copy into openapi/SOURCE. Then run
 * `yarn generate:api`, and commit the copy and the generated types together.
 * Node.js 26 runs this file directly (type stripping).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const FILES = ['flow.yaml', 'admin.yaml', 'hooks.yaml', 'events.yaml'];

const root = new URL('..', import.meta.url).pathname;
const checkout = resolve(process.argv[2] ?? join(root, '..', 'oathid'));
const from = join(checkout, 'api', 'openapi');
const to = join(root, 'openapi');

function git(args: string[]): string {
  return execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim();
}

const missing = FILES.filter((file) => !existsSync(join(from, file)));
if (missing.length) {
  console.error(`${from} does not have: ${missing.join(', ')}. Give the path of an oathid/oathid checkout.`);
  process.exit(2);
}

const commit = git(['rev-parse', 'HEAD']);
const changed = git(['status', '--porcelain', '--', 'api/openapi']) !== '';

mkdirSync(to, { recursive: true });
for (const file of FILES) {
  copyFileSync(join(from, file), join(to, file));
}
const lines = [
  '# The source of the copy of the contract in this folder. Do not change it by hand: run "yarn sync:api".',
  'repository: oathid/oathid',
  `commit: ${commit}`,
  'path: api/openapi',
  `files: ${FILES.join(', ')}`,
];
if (changed) {
  lines.push('note: the checkout had changes in api/openapi that were not committed');
}
writeFileSync(join(to, 'SOURCE'), `${lines.join('\n')}\n`);

console.log(`Copied ${FILES.length} files from ${from} (commit ${commit.slice(0, 12)}).`);
if (changed) {
  console.warn('Warning: the checkout has changes in api/openapi that are not committed. Commit them in oathid/oathid first.');
}
console.log('Next: run "yarn generate:api", then commit openapi/ and the generated types together.');
