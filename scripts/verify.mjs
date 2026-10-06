import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this with npm run verify');
const tasks = [['ci'], ...['typecheck','lint','test','coverage','validate','build','test:e2e','test:online'].map(task => task === 'test' ? ['test'] : ['run', task])];
const results = [];
mkdirSync('artifacts/verification', { recursive: true });
for (const args of tasks) {
  const command = `npm ${args.join(' ')}`, started = Date.now();
  const result = spawnSync(process.execPath, [npm, ...args], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  const log = (result.stdout ?? '') + (result.stderr ?? '') + (result.error?.message ?? '');
  writeFileSync(resolve('artifacts/verification', `${args.join('-').replace(/:/g, '-')}.log`), log);
  results.push({ command, passed: result.status === 0, elapsedMs: Date.now() - started });
  console.log(`${result.status === 0 ? 'PASS' : 'FAIL'} ${command}\n${log.trim().split('\n').slice(-5).join('\n')}\n`);
  writeFileSync('artifacts/verification/results.json', JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2));
  if (result.status !== 0) process.exit(result.status ?? 1);
}
