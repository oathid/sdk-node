import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    /* Use the source of the flow SDK, thus the tests do not need a build first. */
    alias: {
      '@oathid/flow': fileURLToPath(new URL('../flow/src/index.ts', import.meta.url)),
      '@oathid/theme': fileURLToPath(new URL('../theme/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'happy-dom',
    include: ['test/**/*.test.ts'],
  },
});
