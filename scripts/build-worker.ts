import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
const html = readFileSync('dist/index.html', 'utf8');
if (statSync('artifacts/offline/index.html').size >= 400000) throw new Error('Offline single file exceeds 400 KB');
await build({ entryPoints: ['server/worker.ts'], outfile: 'dist/server/index.js', bundle: true,
  format: 'esm', platform: 'browser', target: 'es2022', minify: true,
  loader: { '.txt': 'text' }, define: { GAME_HTML: JSON.stringify(html) }, plugins: [{
    name: 'raw-text', setup(builder) { builder.onResolve({ filter: /\.txt\?raw$/ }, args => ({ path: resolve(args.resolveDir, args.path.slice(0, -4)) })); },
  }] });
mkdirSync('dist/.openai', { recursive: true });
cpSync('.openai/hosting.json', 'dist/.openai/hosting.json');
cpSync('drizzle', 'dist/.openai/drizzle', { recursive: true });
console.log(`Offline game: ${statSync('artifacts/offline/index.html').size} bytes (local artifact only). Protected hosted game: ${statSync('dist/index.html').size} bytes. Sites Worker and migrations ready.`);
