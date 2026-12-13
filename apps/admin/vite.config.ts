import { defineConfig } from 'vite';

// The dev server sends Admin API calls to this address.
// Set OATHID_ADMIN_API to change it. The default is the Compose proxy.
const adminApi = process.env.OATHID_ADMIN_API ?? 'http://localhost:8001';

export default defineConfig({
  base: '/',
  // Use the automatic JSX runtime of React.
  esbuild: { jsx: 'automatic' },
  build: { outDir: 'dist' },
  server: {
    proxy: {
      '/admin/v1': { target: adminApi, changeOrigin: true },
    },
  },
});
