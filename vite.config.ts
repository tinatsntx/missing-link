/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';

// Publish only the protected hosted build. The original offline single file
// is a separate local artifact and must never be placed in the hosted archive.
export default defineConfig(({ mode }) => ({
  define: { PUZZLE_EPOCH: JSON.stringify(JSON.parse(readFileSync('data/puzzles.json', 'utf8')).epoch) },
  // Fail the build if any hosted browser module ever pulls in private data.

  // Relative base so nothing ever resolves against the filesystem root.
  base: './',
  plugins: [{ name: 'hosted-boundary', enforce: 'pre',
    transformIndexHtml: { order: 'pre', handler(html) { return mode === 'hosted' ? html.replace('/src/main.tsx', '/src/main.hosted.tsx') : html; } },
    load(id) {
      if (mode === 'hosted' && /[\\/]data[\\/](?:puzzles\\.json|extended-bank\\.json|group-seeds\\.json|words5\\.txt)/.test(id)) {
        throw new Error('Private puzzle data imported into hosted browser bundle');
      }
    },
  }, { name: 'pack-dictionary', enforce: 'pre', load(id) {
    if (id.endsWith('/words5.txt?raw')) return `export default ${JSON.stringify(readFileSync(id.slice(0, -4), 'utf8').replace(/\s/g, ''))}`;
  } }, react(), viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    outDir: mode === 'hosted' ? 'dist' : 'artifacts/offline',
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
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts', 'server/**/*.test.ts'],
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
}));
