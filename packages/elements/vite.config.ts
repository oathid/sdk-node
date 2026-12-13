import { defineConfig } from 'vite';

/*
 * The package build: one bundled ES module for each entry of the exports map, with no
 * relative imports (record 0021). The dependencies and the other @oathid packages stay
 * external. dts-bundle-generator makes one bundled declaration file (see package.json).
 */
export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'index.js' },
    outDir: 'dist',
    emptyOutDir: true,
    minify: false,
    sourcemap: false,
    target: 'es2022',
    rollupOptions: { external: [/^lit($|\/)/, /^@oathid\//] },
  },
});
