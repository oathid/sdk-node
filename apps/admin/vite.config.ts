import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The release version: OATHID_VERSION, else the version of package.json (record 0018).
const version =
  process.env.OATHID_VERSION ??
  (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// The dev server sends Admin API calls to this address.
// Set OATHID_ADMIN_API to change it. The default is admin-ui of the Compose stack.
const adminApi = process.env.OATHID_ADMIN_API ?? 'http://localhost:8001';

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
  // Use the automatic JSX runtime of React.
  esbuild: { jsx: 'automatic' },
  build: { outDir: pseudoBuild ? 'dist-test' : 'dist', target: 'es2022' },
  server: {
    proxy: {
      '/admin/v1': { target: adminApi, changeOrigin: true },
    },
  },
}));
