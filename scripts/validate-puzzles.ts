/**
 * npm run validate
 *
 * Checks data/puzzles.json against data/words5.txt (SPEC §3.1).
 * Prints errors, warnings and an info table; exits non-zero on any error.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatInfoTable, validatePuzzleFile } from '../src/engine/validate.ts';
import { parseWordList } from '../src/engine/words.ts';
import { expandBank } from '../src/engine/bank.ts';
import type { ExtendedBank } from '../src/engine/bank.ts';
import type { PuzzleFile } from '../src/engine/types.ts';

const root = new URL('../', import.meta.url);
const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, root)), 'utf8');

let data: unknown;
try {
  data = JSON.parse(read('data/puzzles.json'));
} catch (err) {
  console.error(`ERROR: data/puzzles.json is not valid JSON: ${(err as Error).message}`);
  process.exit(1);
}

const dictionary = parseWordList(read('data/words5.txt'));
const expanded = expandBank(data as PuzzleFile, JSON.parse(read('data/extended-bank.json')) as ExtendedBank);
const report = validatePuzzleFile(expanded, dictionary);

console.log(`Missing Link puzzle validator: ${dictionary.length} dictionary words\n`);
console.log(formatInfoTable(report.rows));
console.log('');

const repeats = report.warnings.filter(w => w.includes('was already used'));
for (const warning of report.warnings.filter(w => !w.includes('was already used'))) console.warn(`WARNING: ${warning}`);
console.log(`${repeats.length} expected answer-reuse warnings from the curated reusable bank.`);
for (const error of report.errors) console.error(`ERROR: ${error}`);

const puzzles = new Set(report.rows.map((r) => r.puzzle)).size;
console.log(
  `\n${puzzles} puzzle(s), ${report.rows.length} group(s): ` +
    `${report.errors.length} error(s), ${report.warnings.length} warning(s).`,
);

if (report.errors.length > 0) process.exit(1);
