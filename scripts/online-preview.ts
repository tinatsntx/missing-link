import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');
const persistence = '.sites-runtime/online-e2e';
execFileSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'missing-link-local', '--local', '--persist-to', persistence], { stdio: 'inherit' });
execFileSync(process.execPath, [wrangler, 'dev', '--local', '--port', '8796', '--persist-to', persistence], { stdio: 'inherit' });
