/*
 * Do a check of the licenses of all installed packages of the workspace.
 *
 * The permitted licenses are MIT, Apache-2.0, BSD, ISC and 0BSD.
 * A package with a different license must be in EXCEPTIONS, with the cause.
 * The script reads each package.json in the node_modules tree (Yarn node-modules linker),
 * and it reads yarn.lock for the forbidden packages.
 * Node.js 26 runs this file directly (type stripping): `node scripts/check-licenses.ts`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);

/*
 * CNCF has a blanket exception for unmodified upstream axe-core as a separate component
 * (https://github.com/cncf/foundation/issues/1323). No other exception applies.
 */
interface Exception {
  license: string;
  cause: string;
}

interface PackageManifest {
  name?: string;
  version?: string;
  license?: string | { type?: string };
  licenses?: Array<string | { type?: string }>;
}

const EXCEPTIONS: Record<string, Exception> = {
  'axe-core': {
    license: 'MPL-2.0',
    cause: 'CNCF exception for unmodified axe-core as a separate component. Only the tests use it.',
  },
};

/*
 * Packages that must not occur in yarn.lock as a resolved package ("name@npm:...").
 * Vite 8 needs lightningcss (MPL-2.0). Vite 7 lists it only as an optional peer, and that
 * line has no "@npm:". The wrappers of axe-core bring more MPL-2.0 code. The real node-gyp
 * brings BlueOak-1.0.0 packages: package.json replaces it with scripts/stubs/node-gyp.
 */
const FORBIDDEN: RegExp[] = [/lightningcss(-[\w-]+)?@npm:/, /@axe-core\/[\w-]+@npm:/, /"node-gyp@npm:/];

const root = new URL('..', import.meta.url).pathname;

function licenseOf(pkg: PackageManifest): string {
  if (typeof pkg.license === 'string') {
    return pkg.license;
  }
  if (pkg.license && typeof pkg.license === 'object' && typeof pkg.license.type === 'string') {
    return pkg.license.type;
  }
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((l) => (typeof l === 'string' ? l : (l.type ?? 'UNKNOWN'))).join(' OR ');
  }
  return 'UNKNOWN';
}

/* Evaluate a simple SPDX expression with OR, AND and parentheses. */
function permitted(expression: string): boolean {
  const text = expression.replace(/[()]/g, ' ').trim();
  return text
    .split(/\s+OR\s+/i)
    .some((alternative) => alternative.split(/\s+AND\s+/i).every((id) => ALLOWED.has(id.trim())));
}

/* Find each package folder in a node_modules folder, also in nested node_modules folders. */
function walk(modules: string, out: string[]): void {
  if (!existsSync(modules)) {
    return;
  }
  for (const entry of readdirSync(modules)) {
    if (entry.startsWith('.')) {
      continue;
    }
    const dir = join(modules, entry);
    if (entry.startsWith('@')) {
      walk(dir, out);
      continue;
    }
    if (!statSync(dir).isDirectory()) {
      continue;
    }
    out.push(dir);
    walk(join(dir, 'node_modules'), out);
  }
}

const lockFile = join(root, 'yarn.lock');
if (!existsSync(lockFile)) {
  console.error('No yarn.lock file.');
  process.exit(2);
}
const lock = readFileSync(lockFile, 'utf8');
const found = FORBIDDEN.flatMap((pattern) => lock.match(new RegExp(pattern, 'g')) ?? []);
if (found.length) {
  console.error(`yarn.lock contains forbidden packages: ${[...new Set(found)].join(', ')}`);
  process.exit(1);
}

const folders: string[] = [];
walk(join(root, 'node_modules'), folders);
for (const workspace of ['packages', 'apps']) {
  const base = join(root, workspace);
  for (const name of existsSync(base) ? readdirSync(base) : []) {
    walk(join(base, name, 'node_modules'), folders);
  }
}
if (folders.length === 0) {
  console.error('No node_modules folder. Run "yarn install" first.');
  process.exit(2);
}

const seen = new Map<string, { name: string; license: string }>();
for (const dir of folders) {
  const file = join(dir, 'package.json');
  if (!existsSync(file)) {
    continue;
  }
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as PackageManifest;
  if (!pkg.name || !pkg.version || pkg.name.startsWith('@oathid/')) {
    continue;
  }
  seen.set(`${pkg.name}@${pkg.version}`, { name: pkg.name, license: licenseOf(pkg) });
}

const failures: string[] = [];
const exceptions: string[] = [];

/* The publishable packages of this repository use Apache-2.0. */
const own = join(root, 'packages');
for (const name of existsSync(own) ? readdirSync(own) : []) {
  const file = join(own, name, 'package.json');
  if (!existsSync(file)) {
    continue;
  }
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as PackageManifest;
  if (licenseOf(pkg) !== 'Apache-2.0') {
    failures.push(`${pkg.name ?? name} (packages/${name}): ${licenseOf(pkg)}, but the packages of OathId use Apache-2.0`);
  }
}
for (const [id, { name, license }] of [...seen.entries()].sort()) {
  if (permitted(license)) {
    continue;
  }
  const exception = EXCEPTIONS[name];
  if (exception && exception.license === license) {
    exceptions.push(`${id} (${license}): ${exception.cause}`);
    continue;
  }
  failures.push(`${id}: ${license}`);
}

console.log(`Licenses: ${seen.size} packages examined.`);
for (const line of exceptions) {
  console.log(`Exception: ${line}`);
}
if (failures.length) {
  console.error('These packages have a license that is not permitted:');
  for (const line of failures) {
    console.error(`  ${line}`);
  }
  process.exit(1);
}
console.log('All licenses are permitted.');
