import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/* The paths that the Flow API sends the browser to. */
const ROUTES = ['sign-in', 'registration', 'verification', 'recovery', 'step-up', 'account', 'logout', 'link', 'error'];

/*
 * Copy index.html to each route folder. Thus a static file server without a
 * fallback to index.html also serves each route.
 */
function routeCopies(): Plugin {
  let outDir = 'dist';
  return {
    name: 'oathid-route-copies',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      for (const route of ROUTES) {
        mkdirSync(join(outDir, route), { recursive: true });
        copyFileSync(join(outDir, 'index.html'), join(outDir, route, 'index.html'));
      }
    },
  };
}

/* The release version: OATHID_VERSION, else the version of package.json (record 0018). */
const version =
  process.env.OATHID_VERSION ??
  (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

/* In development, the API paths go to the server. The default is account-ui of the Compose stack. */
const api = process.env.OATHID_API_URL ?? 'http://localhost:8000';
const proxy = Object.fromEntries(
  ['/v1', '/oauth2', '/.well-known', '/health'].map((path) => [path, { target: api, changeOrigin: false }]),
);

/*
 * The test-only pseudo-locales (record 0020): the development server and a build with
 * VITE_OATHID_PSEUDO_LOCALES=1 have them. Such a build goes to dist-test/, thus dist/ is
 * always the production build.
 */
const pseudoBuild = process.env.VITE_OATHID_PSEUDO_LOCALES === '1';

export default defineConfig(({ command }) => ({
  base: '/',
  define: {
    'import.meta.env.VITE_OATHID_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_OATHID_PSEUDO_LOCALES': JSON.stringify(pseudoBuild || command === 'serve' ? '1' : ''),
  },
  plugins: [routeCopies()],
  build: {
    outDir: pseudoBuild ? 'dist-test' : 'dist',
    emptyOutDir: true,
    sourcemap: true,
    target: 'es2022',
  },
  server: { port: 5173, proxy },
  preview: { port: 4173 },
}));
