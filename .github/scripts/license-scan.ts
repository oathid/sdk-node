// License scan of the Go and npm dependencies against .github/license-policy.json.
// Node.js 26 runs this file directly: node .github/scripts/license-scan.ts
//
// Usage:
//   node .github/scripts/license-scan.ts npm <project-folder>...
//   node .github/scripts/license-scan.ts go <go-licenses-report.csv> [<go-modules.txt>]
//
// npm: each project folder must have node_modules (Yarn with the node-modules
// linker). The script reads the package.json file of each installed package.
// go: the CSV comes from "go-licenses report ./...": package,url,license.
// The optional modules file comes from "go list -m -f '{{.Path}} {{.Version}}' all".
// It gives the version of each module. Without it, the script reads the
// version from the license URL.
//
// The scan fails if a dependency has a license that is not in "allowed" and
// has no matching exception. An SPDX expression with OR passes if one choice
// passes. An expression with AND passes if all parts pass. An exception with
// a "version" applies only to that exact version. Thus a newer version of the
// same module fails the scan.

import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

type Ecosystem = 'npm' | 'go';

interface Exception {
  ecosystem: Ecosystem;
  /** A project folder, a list of project folders, or "*" for all projects. */
  project: string | string[];
  package: string;
  version?: string;
  license: string;
}

interface Policy {
  allowed: string[];
  exceptions: Exception[];
}

const policy = JSON.parse(readFileSync(new URL('../license-policy.json', import.meta.url), 'utf8')) as Policy;
const allowed = new Set(policy.allowed);
const failures: string[] = [];

function samePackage(ecosystem: Ecosystem, exceptionPackage: string, pkg: string): boolean {
  // A Go exception names a module. It covers the packages of that module.
  if (ecosystem === 'go') return pkg === exceptionPackage || pkg.startsWith(`${exceptionPackage}/`);
  return pkg === exceptionPackage;
}

function isException(ecosystem: Ecosystem, project: string, pkg: string, version: string, license: string): boolean {
  return policy.exceptions.some(
    (e) =>
      e.ecosystem === ecosystem &&
      [e.project].flat().some((p) => p === project || p === '*') &&
      samePackage(ecosystem, e.package, pkg) &&
      e.license === license &&
      (e.version === undefined || e.version === version),
  );
}

// Evaluates an SPDX expression. Precedence: AND binds before OR.
function passes(expression: string, check: (id: string) => boolean): boolean {
  const expr = expression.trim().replace(/^\((.*)\)$/s, '$1');
  const orParts = expr.split(/\s+OR\s+/i);
  if (orParts.length > 1) return orParts.some((p) => passes(p, check));
  const andParts = expr.split(/\s+AND\s+/i);
  if (andParts.length > 1) return andParts.every((p) => passes(p, check));
  return check(expr.replace(/[()]/g, '').trim());
}

function evaluate(ecosystem: Ecosystem, project: string, pkg: string, version: string, license: string): void {
  const id = license || 'UNKNOWN';
  const ok = passes(id, (part) => allowed.has(part) || isException(ecosystem, project, pkg, version, part));
  if (!ok) failures.push(`${ecosystem} ${project}: ${pkg}@${version} has the license "${id}"`);
}

// ---------------------------------------------------------------------------
// npm

interface PackageJson {
  name?: string;
  version?: string;
  private?: boolean;
  license?: string | { type?: string };
  licenses?: { type?: string }[];
}

function licenseOf(pkg: PackageJson): string {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license && typeof pkg.license.type === 'string') return pkg.license.type;
  if (Array.isArray(pkg.licenses) && pkg.licenses.length > 0) {
    return pkg.licenses.map((l) => l.type ?? 'UNKNOWN').join(' OR ');
  }
  return 'UNKNOWN';
}

// Finds each installed package in node_modules, also scoped and nested ones.
// Symbolic links are workspace packages of the project. The scan skips them.
function installedPackages(modulesDir: string, out: Map<string, PackageJson>): void {
  for (const name of readdirSync(modulesDir)) {
    if (name.startsWith('.')) continue;
    const path = join(modulesDir, name);
    if (lstatSync(path).isSymbolicLink()) continue;
    if (name.startsWith('@')) {
      installedPackages(path, out);
      continue;
    }
    const manifest = join(path, 'package.json');
    if (existsSync(manifest)) {
      const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as PackageJson;
      if (pkg.name && pkg.version) out.set(`${pkg.name}@${pkg.version}`, pkg);
    }
    const nested = join(path, 'node_modules');
    if (existsSync(nested)) installedPackages(nested, out);
  }
}

function scanNpm(project: string): void {
  const modulesDir = join(project, 'node_modules');
  if (!existsSync(modulesDir)) {
    failures.push(`npm ${project}: no node_modules. Run "scripts/yarn.sh ${project} install" before the scan.`);
    return;
  }
  const packages = new Map<string, PackageJson>();
  installedPackages(modulesDir, packages);
  for (const pkg of packages.values()) evaluate('npm', project, pkg.name!, pkg.version!, licenseOf(pkg));
  console.log(`npm ${project}: ${packages.size} packages scanned`);
}

// ---------------------------------------------------------------------------
// go

interface GoModule {
  path: string;
  version: string;
}

function goModules(file?: string): GoModule[] {
  if (!file) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => parts.length >= 2 && parts[1] !== '')
    .map(([path, version]) => ({ path, version }))
    .sort((a, b) => b.path.length - a.path.length);
}

function goVersion(modules: GoModule[], pkg: string, url: string | undefined): string {
  const mod = modules.find((m) => pkg === m.path || pkg.startsWith(`${m.path}/`));
  if (mod) return mod.version;
  // Examples: .../blob/v0.3.1/LICENSE and .../+/v0.57.0:LICENSE
  const m = (url ?? '').match(/\/blob\/(?:[^/]+\/)?(v[^/]+)\/|\/\+\/(v[^:]+):/);
  return m ? (m[1] ?? m[2]) : '';
}

function scanGo(csvFile: string, modulesFile?: string): void {
  const modules = goModules(modulesFile);
  const lines = readFileSync(csvFile, 'utf8').split('\n').filter(Boolean);
  for (const line of lines) {
    const [pkg, url, license] = line.split(',');
    evaluate('go', '.', pkg, goVersion(modules, pkg, url), license);
  }
  console.log(`go: ${lines.length} packages scanned`);
}

// ---------------------------------------------------------------------------

const [ecosystem, ...args] = process.argv.slice(2);
if (ecosystem === 'npm' && args.length > 0) args.forEach(scanNpm);
else if (ecosystem === 'go' && args.length > 0) scanGo(args[0], args[1]);
else {
  console.error('Usage: license-scan.ts npm <folder>... | go <report.csv> [<modules.txt>]');
  process.exit(2);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} dependencies have a license that the policy does not allow:`);
  for (const f of failures) console.error(`  - ${f}`);
  console.error('\nRemove the dependency, or add an exception with a cause to .github/license-policy.json.');
  process.exit(1);
}
console.log('License scan: all dependencies pass.');
