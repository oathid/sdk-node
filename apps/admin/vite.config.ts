import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The release version: OATHID_VERSION, else the version of package.json (record 0018).
const version =
  process.env.OATHID_VERSION ??
  (JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }).version;

// The dev server sends Admin API calls to this address.
// Set OATHID_ADMIN_API to change it. The default is the Compose proxy.
const adminApi = process.env.OATHID_ADMIN_API ?? 'http://localhost:8001';

export default defineConfig({
  base: '/',
  define: { 'import.meta.env.VITE_OATHID_VERSION': JSON.stringify(version) },
  // Use the automatic JSX runtime of React.
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist' },
  server: {
    proxy: {
      '/admin/v1': { target: adminApi, changeOrigin: true },
    },
  },
});
