/*
 * Make sure that the production build contains no test-only pseudo-locale (record 0020).
 *
 * The script reads the production output of the apps (the dist folder of each app) and of
 * the packages (the dist folder of each package). It fails if a file contains a
 * pseudo-locale name or a pseudo-locale marker. Run it after `yarn build`. Node.js 26 runs this file directly (type stripping).
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

/* The names and the markers of the pseudo-locales. The script builds them, thus this file does not match itself. */
const FORBIDDEN: Array<[string, RegExp]> = [
  ['the locale en-XA', new RegExp(['en', 'XA'].join('-'), 'i')],
  ['the locale ar-XB', new RegExp(['ar', 'XB'].join('-'), 'i')],
  ['the marker of en-XA', new RegExp(String.fromCodePoint(0xff3b))],
  ['the right-to-left override of ar-XB', new RegExp(String.fromCodePoint(0x202e))],
];

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      out.push(...files(path));
    } else if (/\.(js|mjs|css|html|json)$/.test(entry)) {
      out.push(path);
    }
  }
  return out;
}

const outputs: string[] = [];
for (const group of ['apps', 'packages']) {
  for (const name of readdirSync(join(root, group))) {
    const dist = join(root, group, name, 'dist');
    if (existsSync(dist)) {
      outputs.push(dist);
    }
  }
}
for (const required of ['apps/account/dist', 'apps/admin/dist']) {
  if (!outputs.includes(join(root, required))) {
    console.error(`${required} does not exist. Run "yarn build" first.`);
    process.exit(2);
  }
}

const failures: string[] = [];
for (const dist of outputs) {
  for (const file of files(dist)) {
    const text = readFileSync(file, 'utf8');
    for (const [name, pattern] of FORBIDDEN) {
      if (pattern.test(text)) {
        failures.push(`${relative(root, file)}: ${name}`);
      }
    }
  }
}

if (failures.length) {
  console.error('The production build contains test-only pseudo-locales:');
  for (const line of failures) {
    console.error(`  ${line}`);
  }
  process.exit(1);
}
console.log(`Production build: ${outputs.length} output folders examined. No pseudo-locale.`);
