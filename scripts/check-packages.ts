/*
 * A consumer test of the published packages (record 0021).
 *
 * The script packs @oathid/theme, @oathid/flow and @oathid/elements with `yarn pack`, and
 * installs the tarballs in a new consumer project in a temporary folder. Then:
 * 1. `node` imports each package as an ES module.
 * 2. `tsc` type-checks a small consumer with the module resolution nodenext and bundler.
 * First, the script proves that the checks can fail: a package with an extensionless
 * relative import must fail in `node` and in `tsc` with nodenext.
 * Run it after `yarn build`. Node.js 26 runs this file directly (type stripping).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const PACKAGES = ['theme', 'flow', 'elements'];
const tsc = join(root, 'node_modules', '.bin', 'tsc');
const work = mkdtempSync(join(tmpdir(), 'oathid-consumer-'));

function run(command: string, args: string[], cwd: string): { ok: boolean; output: string } {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  return { ok: result.status === 0, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

/* A consumer project with a node_modules folder: the @oathid scope is real, the rest links to the workspace. */
function consumer(name: string): string {
  const dir = join(work, name);
  mkdirSync(join(dir, 'node_modules', '@oathid'), { recursive: true });
  writeJson(join(dir, 'package.json'), { name: `consumer-${name}`, private: true, type: 'module' });
  for (const entry of readdirSync(join(root, 'node_modules'))) {
    if (entry !== '@oathid' && entry !== '.bin' && !entry.startsWith('.')) {
      symlinkSync(join(root, 'node_modules', entry), join(dir, 'node_modules', entry));
    }
  }
  return dir;
}

function tsconfig(dir: string, resolution: 'nodenext' | 'bundler'): string {
  const file = `tsconfig.${resolution}.json`;
  writeJson(join(dir, file), {
    compilerOptions: {
      target: 'ES2022',
      module: resolution === 'nodenext' ? 'nodenext' : 'esnext',
      moduleResolution: resolution,
      lib: ['ES2023', 'DOM', 'DOM.Iterable'],
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
    },
    include: ['consumer.ts'],
  });
  return file;
}

function fail(message: string, output = ''): never {
  console.error(message);
  if (output) {
    console.error(output.trim().split('\n').slice(0, 20).join('\n'));
  }
  rmSync(work, { recursive: true, force: true });
  process.exit(1);
}

try {
  /* 1. Prove that the checks can fail: a package with an extensionless relative import. */
  const probe = consumer('probe');
  const broken = join(probe, 'node_modules', '@oathid', 'broken');
  mkdirSync(broken, { recursive: true });
  writeJson(join(broken, 'package.json'), {
    name: '@oathid/broken',
    version: '0.0.0',
    type: 'module',
    exports: { '.': { types: './index.d.ts', import: './index.js' } },
  });
  writeFileSync(join(broken, 'index.js'), "export * from './impl';\n");
  writeFileSync(join(broken, 'impl.js'), 'export const value = 1;\n');
  writeFileSync(join(broken, 'index.d.ts'), "export * from './impl';\n");
  writeFileSync(join(broken, 'impl.d.ts'), 'export declare const value: number;\n');
  writeFileSync(join(probe, 'node-test.ts'), "import { value } from '@oathid/broken';\nconsole.log(value);\n");
  writeFileSync(join(probe, 'consumer.ts'), "import { value } from '@oathid/broken';\nexport const n: number = value;\n");
  if (run(process.execPath, ['node-test.ts'], probe).ok) {
    fail('The node check cannot fail: an extensionless relative import passed.');
  }
  if (run(tsc, ['-p', tsconfig(probe, 'nodenext')], probe).ok) {
    fail('The tsc check cannot fail: an extensionless relative import passed with nodenext.');
  }

  /* 2. Pack the packages and install the tarballs. */
  const dir = consumer('packages');
  for (const name of PACKAGES) {
    const tarball = join(work, `${name}.tgz`);
    execFileSync('yarn', ['workspace', `@oathid/${name}`, 'pack', '--out', tarball], { cwd: root, stdio: 'pipe' });
    const target = join(dir, 'node_modules', '@oathid', name);
    mkdirSync(target, { recursive: true });
    execFileSync('tar', ['-xzf', tarball, '-C', target, '--strip-components', '1']);
  }

  /* 3. node imports each package as an ES module. */
  writeFileSync(
    join(dir, 'node-test.ts'),
    [
      "import * as theme from '@oathid/theme';",
      "import * as flow from '@oathid/flow';",
      "import * as elements from '@oathid/elements';",
      "if (typeof theme.applyTheme !== 'function') throw new Error('@oathid/theme: no applyTheme');",
      "if (typeof flow.FlowClient !== 'function') throw new Error('@oathid/flow: no FlowClient');",
      "if (typeof elements.createTranslator !== 'function') throw new Error('@oathid/elements: no createTranslator');",
      "if (new flow.FlowClient({ fetch: async () => new Response('{}') }).mode !== 'browser') throw new Error('@oathid/flow: no browser mode');",
      "console.log('node: the three packages import as ES modules.');",
      '',
    ].join('\n'),
  );
  const node = run(process.execPath, ['node-test.ts'], dir);
  if (!node.ok) {
    fail('node cannot import a package as an ES module:', node.output);
  }
  console.log(node.output.trim());

  /* 4. tsc type-checks a consumer with nodenext and with bundler. */
  writeFileSync(
    join(dir, 'consumer.ts'),
    [
      "import { FlowClient, OathIDError, type Flow, type FlowApi } from '@oathid/flow';",
      "import { applyTheme, DEFAULT_TOKENS, type ThemeDocument } from '@oathid/theme';",
      "import { OathIDFlowElement, createTranslator } from '@oathid/elements';",
      "const client: FlowClient = new FlowClient({ baseUrl: 'https://login.example.com' });",
      'const flow: Flow | null = null;',
      'const api: FlowApi.Flow | undefined = undefined;',
      "const theme: ThemeDocument = { id: 'default', tokens: { 'color-primary': '#1d4ed8' } };",
      'const applied: string[] = applyTheme(theme, undefined, { mode: "light" });',
      "const text: string = createTranslator({ lang: 'en' })('button.continue');",
      'const element: typeof OathIDFlowElement = OathIDFlowElement;',
      "const radius: string | undefined = DEFAULT_TOKENS['radius'];",
      "const error: OathIDError = new OathIDError('x', 'A message.');",
      'export { client, flow, api, applied, text, element, radius, error };',
      '',
    ].join('\n'),
  );
  for (const resolution of ['nodenext', 'bundler'] as const) {
    const result = run(tsc, ['-p', tsconfig(dir, resolution)], dir);
    if (!result.ok) {
      fail(`tsc with the module resolution ${resolution} cannot type-check the consumer:`, result.output);
    }
    console.log(`tsc (${resolution}): the consumer type-checks against the three packages.`);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log('Packages: the consumer test passed, and the probe proved that the checks can fail.');
