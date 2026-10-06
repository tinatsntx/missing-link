/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The production build is one self-contained dist/index.html (JS, CSS and
// puzzle data inlined) so it can be opened straight from disk via file://.
export default defineConfig({
  // Relative base so nothing ever resolves against the filesystem root.
  base: './',
  plugins: [react(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2022',
    reportCompressedSize: false,
  },
  server: {
    port: 5173,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/storage.ts'],
      exclude: ['src/engine/**/*.test.ts', 'src/engine/__fixtures__/**', 'src/engine/types.ts'],
      reporter: ['text', 'html'],
      // The engine is the rules of the game: keep it fully covered.
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
