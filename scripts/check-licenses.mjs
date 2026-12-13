#!/usr/bin/env node
/*
 * Do a check of the licenses of all installed packages of the workspace.
 *
 * The permitted licenses are MIT, Apache-2.0, BSD, ISC and 0BSD.
 * A package with a different license must be in EXCEPTIONS, with the cause.
 * An exception is permitted only for a tool that the tests use and that no build output contains.
 * The script reads the pnpm virtual store at node_modules/.pnpm.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ALLOWED = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD']);

/*
 * CNCF has a blanket exception for unmodified upstream axe-core as a separate component
 * (https://github.com/cncf/foundation/issues/1323). No other exception applies.
 */
const EXCEPTIONS = {
  'axe-core': {
    license: 'MPL-2.0',
    cause: 'CNCF exception for unmodified axe-core as a separate component. Only the tests use it.',
  },
};

/*
 * Packages that must not occur in the lock file with a resolved version.
 * Vite 8 needs lightningcss (MPL-2.0). Vite 7 lists it only as an optional peer, and that
 * line has no version after "@". The wrappers of axe-core bring more MPL-2.0 code.
 */
const FORBIDDEN = [/lightningcss(-[\w-]+)?@\d/, /@axe-core\/[\w-]+@\d/];

const root = new URL('..', import.meta.url).pathname;
const store = join(root, 'node_modules', '.pnpm');

function licenseOf(pkg) {
  if (typeof pkg.license === 'string') {
    return pkg.license;
  }
  if (pkg.license && typeof pkg.license.type === 'string') {
    return pkg.license.type;
  }
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((l) => (typeof l === 'string' ? l : l.type)).join(' OR ');
  }
  return 'UNKNOWN';
}

/* Evaluate a simple SPDX expression with OR, AND and parentheses. */
function permitted(expression) {
  const text = expression.replace(/[()]/g, ' ').trim();
  return text
    .split(/\s+OR\s+/i)
    .some((alternative) => alternative.split(/\s+AND\s+/i).every((id) => ALLOWED.has(id.trim())));
}

function packagesIn(dir) {
  const out = [];
  const modules = join(dir, 'node_modules');
  if (!existsSync(modules)) {
    return out;
  }
  for (const entry of readdirSync(modules)) {
    if (entry.startsWith('@')) {
      for (const scoped of readdirSync(join(modules, entry))) {
        out.push(join(modules, entry, scoped));
      }
    } else if (entry !== '.bin') {
      out.push(join(modules, entry));
    }
  }
  return out;
}

const lockFile = join(root, 'pnpm-lock.yaml');
if (existsSync(lockFile)) {
  const lock = readFileSync(lockFile, 'utf8');
  const found = FORBIDDEN.flatMap((pattern) => lock.match(new RegExp(pattern, 'g')) ?? []);
  if (found.length) {
    console.error(`The lock file contains forbidden packages: ${[...new Set(found)].join(', ')}`);
    process.exit(1);
  }
} else {
  console.error('No pnpm-lock.yaml file.');
  process.exit(2);
}

if (!existsSync(store)) {
  console.error('No node_modules/.pnpm folder. Run "pnpm install" first.');
  process.exit(2);
}

const seen = new Map();
for (const entry of readdirSync(store)) {
  if (entry === 'node_modules' || entry.startsWith('.') || entry === 'lock.yaml') {
    continue;
  }
  for (const dir of packagesIn(join(store, entry))) {
    const file = join(dir, 'package.json');
    if (!existsSync(file)) {
      continue;
    }
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    if (!pkg.name || !pkg.version) {
      continue;
    }
    seen.set(`${pkg.name}@${pkg.version}`, { name: pkg.name, license: licenseOf(pkg) });
  }
}

const failures = [];
const exceptions = [];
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
