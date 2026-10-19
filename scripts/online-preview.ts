import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');
const persistence = '.sites-runtime/online-e2e';
// A local wrapper anchors the moving test clock; the deployed Worker is unmodified.
mkdirSync('artifacts/online-test', { recursive: true });
writeFileSync('artifacts/online-test/worker.mjs', `
const NativeDate = Date;
let offset;
const now = () => NativeDate.now() - (offset ??= NativeDate.now() - NativeDate.parse('2026-10-06T18:00:00Z'));
globalThis.Date = class extends NativeDate {
  constructor(...args) { super(...(args.length ? args : [now()])); }
  static now() { return now(); }
};
export { default } from '../../dist/server/index.js';
`);
execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'missing-link-local', '--local', '--persist-to', persistence], { stdio: 'inherit' });
execFileSync(process.execPath, [wrangler, 'dev', 'artifacts/online-test/worker.mjs', '--local', '--port', '8796', '--persist-to', persistence], { stdio: 'inherit' });
