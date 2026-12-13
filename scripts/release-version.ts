/*
 * Set the release version in all members of the workspace (record 0018).
 *
 * Usage: `yarn release:version <x.y.z>`. The release workflow runs it at build time with
 * the version of the git tag. The repository keeps "version": "0.0.0": no version commits.
 * At pack time, Yarn replaces each `workspace:*` reference with the version of that member.
 * Node.js 26 runs this file directly (type stripping). It has no dependencies.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/* Semantic Versioning 2.0.0, with an optional pre-release and build metadata. */
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

interface Manifest {
  name?: string;
  version?: string;
  workspaces?: string[];
  [key: string]: unknown;
}

const root = new URL('..', import.meta.url).pathname;
const version = (process.argv[2] ?? '').replace(/^v/, '');

if (!SEMVER.test(version)) {
  console.error('Give a version in the form x.y.z, for example: yarn release:version 0.1.0');
  process.exit(2);
}

/* Find the folders of the members. The patterns are folder paths or folder paths with a last "/*". */
function members(patterns: string[]): string[] {
  const out: string[] = [];
  for (const pattern of patterns) {
    if (pattern.endsWith('/*')) {
      const base = join(root, pattern.slice(0, -2));
      if (!existsSync(base)) {
        continue;
      }
      for (const entry of readdirSync(base).sort()) {
        const dir = join(base, entry);
        if (statSync(dir).isDirectory() && existsSync(join(dir, 'package.json'))) {
          out.push(dir);
        }
      }
    } else if (pattern.includes('*')) {
      throw new Error(`Unsupported workspace pattern: ${pattern}`);
    } else if (existsSync(join(root, pattern, 'package.json'))) {
      out.push(join(root, pattern));
    }
  }
  return out;
}

const rootManifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Manifest;
for (const dir of members(rootManifest.workspaces ?? [])) {
  const file = join(dir, 'package.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as Manifest;
  manifest.version = version;
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`${manifest.name ?? dir}: ${version}`);
}
