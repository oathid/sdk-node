import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Use the automatic JSX runtime of React, as the app build does.
  esbuild: { jsx: 'automatic' },
  resolve: {
    /* Use the source of the theme package, thus a build before the tests is not necessary. */
    alias: [{ find: /^@oathid\/theme$/, replacement: fileURLToPath(new URL('../../packages/theme/src/index.ts', import.meta.url)) }],
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
