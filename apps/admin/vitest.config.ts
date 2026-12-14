import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Use the automatic JSX runtime of React, as the app build does.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
