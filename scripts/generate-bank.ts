import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { canForm, wheelSpells } from '../src/engine/wheel.ts';
import { seededShuffle } from '../src/engine/rng.ts';
import type { Difficulty, Group, PuzzleFile } from '../src/engine/types.ts';
import { parseWordList } from '../src/engine/words.ts';
import { validatePuzzleFile } from '../src/engine/validate.ts';
import { remixConflict } from '../src/engine/bank.ts';
import type { ExtendedBank } from '../src/engine/bank.ts';
import { puzzleNumberForDate } from '../src/engine/daily.ts';

type Seed = [Difficulty, string, string[], string, string];
const original = JSON.parse(readFileSync('data/puzzles.json', 'utf8')) as PuzzleFile;
const seeds = JSON.parse(readFileSync('data/group-seeds.json', 'utf8')) as Seed[];
const dictionary = parseWordList(readFileSync('data/words5.txt', 'utf8'));
const newGroups: Group[] = seeds.map(([difficulty, category, cards, answer, rival], index) => {
  const counts = (word: string) => [...word].reduce<Record<string, number>>((out, c) => {
    out[c] = (out[c] ?? 0) + 1;
    return out;
  }, {});
  const a = counts(answer), b = counts(rival);
  let wheel = [...new Set(answer + rival)].map(c => c.repeat(Math.max(a[c] ?? 0, b[c] ?? 0))).join('');
  if (wheel.length > 8) throw new Error(`${category}: targets need ${wheel.length} tiles`);
  while (wheel.length < 8) {
    const best = [...'AERSTLINOCUD'].map(letter => ({
      letter, count: dictionary.filter(word => canForm(word, wheel + letter)).length,
    })).sort((x, y) => y.count - x.count)[0];
    wheel += best.letter;
  }
  let order = wheel;
  for (let n = 0; n < 1000; n++) {
    order = seededShuffle([...wheel], index * 1000 + n).join('');
    if ([answer, rival].every(w => !wheelSpells(order, w) && !wheelSpells([...order].reverse().join(''), w))) break;
  }
  const explain = category.includes('___')
    ? [...cards, answer].map(w => category.replace('___', w.toLowerCase())).join(', ') + '.'
    : `${[...cards, answer].map(w => w.toLowerCase()).join(', ')}: ${category.toLowerCase()}.`;
  return { difficulty, category, cards, answer, rivals: [rival], wheel: order, explain };
});
const groups = [...original.puzzles.flatMap(p => p.groups), ...newGroups];
const pools = [1, 2, 3, 4].map(d => groups.flatMap((g, i) => g.difficulty === d ? [i] : []));
const schedule = original.puzzles.map((_, i) => [i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 3]);
const seen = new Set(schedule.map(row => row.join(',')));
// Published days stay put: up to tomorrow (any time zone) nothing changes, and later
// days are replaced only when they fail a check, so a new rule touches few days.
const bankPath = 'data/extended-bank.json';
const previous = existsSync(bankPath) ? (JSON.parse(readFileSync(bankPath, 'utf8')) as ExtendedBank).schedule : [];
const frozenThrough = puzzleNumberForDate(new Date(), original.epoch) + 1;
const acceptable = (row: number[], day: number) => {
  const selected = row.map(i => groups[i]);
  const cards = selected.flatMap(g => g.cards);
  const targets = selected.flatMap(g => [g.answer, ...g.rivals]);
  if (new Set(cards).size !== 12 || targets.some(t => cards.includes(t))) return false;
  if (new Set(selected.map(g => g.answer)).size !== 4 || seen.has(row.join(','))) return false;
  if (remixConflict(selected)) return false;
  // Avoid repeating a category during the previous five days, or the next five kept ones.
  const next = previous.slice(day - 7, day - 2);
  return ![...schedule.slice(-5), ...next].some(other => other.some(i => row.includes(i)));
};
for (let day = 8; day <= 365; day++) {
  const kept = previous[day - 8];
  let accepted = kept !== undefined && (day <= frozenThrough || acceptable(kept, day));
  if (accepted) { schedule.push(kept); seen.add(kept.join(',')); continue; }
  for (let attempt = 0; attempt < 5000; attempt++) {
    const row = pools.map((pool, d) => seededShuffle(pool, day * 100000 + attempt * 10 + d)[0]);
    if (!acceptable(row, day)) continue;
    schedule.push(row); seen.add(row.join(',')); accepted = true; break;
  }
  if (!accepted) throw new Error(`Cannot schedule day ${day}`);
}
const expanded = { ...original, puzzles: schedule.map((row, i) => ({ id: i + 1, groups: row.map(g => groups[g]) })) };
const report = validatePuzzleFile(expanded, dictionary);
if (report.errors.length) throw new Error(report.errors.join('\n'));
// Repeated answers are intentional across a finite reusable bank. Other warnings block generation.
const unexpected = report.warnings.filter(w => !w.includes('was already used'));
if (unexpected.length) throw new Error(unexpected.join('\n'));
writeFileSync('data/extended-bank.json', JSON.stringify({ groups: newGroups, schedule: schedule.slice(7) }) + '\n');
console.log(`${newGroups.length} new groups; ${schedule.length} unique daily combinations; original seven unchanged.`);
