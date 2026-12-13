import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/* The paths that the Flow API sends the browser to. */
const ROUTES = ['sign-in', 'registration', 'verification', 'error'];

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

/* In development, the API paths go to the server. The default is the Compose proxy. */
const api = process.env.OATHID_API_URL ?? 'http://localhost:8000';
const proxy = Object.fromEntries(
  ['/v1', '/oauth2', '/.well-known', '/health'].map((path) => [path, { target: api, changeOrigin: false }]),
);

export default defineConfig({
  base: '/',
  plugins: [routeCopies()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
  },
  server: { port: 5173, proxy },
  preview: { port: 4173 },
});
