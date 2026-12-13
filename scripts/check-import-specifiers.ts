/*
 * Record 0021: no import specifier ends in a file extension.
 *
 * The script reads each tracked .ts and .tsx file and finds the specifiers of `import ... from`,
 * `export ... from`, `import '...'` and `import(...)`. It fails if a relative specifier, an
 * absolute specifier or a subpath import (#...) ends in .js, .ts, .mjs, .cjs, .mts, .cts,
 * .jsx or .tsx. Package specifiers (node:*, npm packages, @oathid/*) stay as their
 * packages require, for example `lit/directives/if-defined.js`. Before the scan, it runs its own test cases,
 * thus it proves on each run that it can fail. Node.js 26 runs this file directly.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"`])([^'"`\n]+)\1/g;
const FORBIDDEN = /\.(?:js|ts|mjs|cjs|mts|cts|jsx|tsx)$/;

/** Return the forbidden specifiers of a source text, with their line numbers. */
export function forbiddenSpecifiers(text: string): Array<{ line: number; specifier: string }> {
  const out: Array<{ line: number; specifier: string }> = [];
  for (const match of text.matchAll(SPECIFIER)) {
    const specifier = match[2]!;
    if (/^[./#]/.test(specifier) && FORBIDDEN.test(specifier)) {
      out.push({ line: text.slice(0, match.index).split('\n').length, specifier });
    }
  }
  return out;
}

/*
 * The test cases. Each "bad" text must give one finding, each "good" text none. The script
 * builds the forbidden extensions at run time, thus this file holds no forbidden specifier,
 * and the scan examines it like each other file.
 */
const ext = (name: string): string => `.${name}`;
const CASES: Array<[string, number]> = [
  ["import { a } from './a" + ext('js') + "';", 1],
  ["export * from '../b" + ext('ts') + "';", 1],
  ['import "./side' + ext('mjs') + '";', 1],
  ["const m = await import('./lazy" + ext('tsx') + "');", 1],
  ["export { c } from './c" + ext('cts') + "';", 1],
  ["import { y } from '#scripts/lib/util" + ext('ts') + "';", 1],
  ["import { a } from './a';", 0],
  ["import { readFileSync } from 'node:fs';", 0],
  ["import { FlowClient } from '@oathid/flow';", 0],
  ["import data from './data.json' with { type: 'json' };", 0],
  ["import { x } from '#scripts/lib/util';", 0],
  ["import { ifDefined } from 'lit/directives/if-defined" + ext('js') + "';", 0],
];
for (const [text, expected] of CASES) {
  const found = forbiddenSpecifiers(text).length;
  if (found !== expected) {
    console.error(`The test case failed: ${text} gave ${found} findings, expected ${expected}.`);
    process.exit(2);
  }
}

const files = execFileSync('git', ['ls-files', '*.ts', '*.tsx'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);
const failures: string[] = [];
for (const file of files) {
  for (const { line, specifier } of forbiddenSpecifiers(readFileSync(join(root, file), 'utf8'))) {
    failures.push(`${file}:${line}: ${specifier}`);
  }
}
if (failures.length) {
  console.error('These import specifiers end in a file extension (record 0021):');
  for (const line of failures) {
    console.error(`  ${line}`);
  }
  process.exit(1);
}
console.log(`Import specifiers: ${files.length} files examined, ${CASES.length} test cases passed. No file extension.`);
