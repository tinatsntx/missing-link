import { chooseFuturePuzzle } from '../src/engine/adaptation.ts';
import type { GroupMetric } from '../src/engine/adaptation.ts';
import { contentIndexForNumber, puzzleNumberForDate } from '../src/engine/daily.ts';
import { puzzleFingerprint } from '../src/engine/run.ts';
import type { Puzzle } from '../src/engine/types.ts';
import { bank } from './data.ts';
import { query } from './database.ts';
import type { Database } from './database.ts';

/** Latest local day anywhere on Earth (UTC+14); independent of the Worker host zone. */
export function latestNumber(now = new Date()): number {
  const edge = new Date(now.getTime() + 14 * 60 * 60 * 1000);
  return puzzleNumberForDate(new Date(edge.getUTCFullYear(), edge.getUTCMonth(), edge.getUTCDate()), bank.epoch);
}

export async function dailyPuzzle(db: Database, number: number, now = Date.now()): Promise<{ puzzle: Puzzle; strategy: string; ranked: boolean }> {
  const fallback = bank.puzzles[contentIndexForNumber(number, bank.puzzles.length)];
  // Future URL previews cannot freeze unplayed future days or fill the database.
  if (number > latestNumber(new Date(now))) return { puzzle: fallback, strategy: 'preview', ranked: false };
  const existing = await query(db, 'SELECT puzzle, strategy FROM daily_puzzles WHERE number = ?', number).first<{ puzzle: string; strategy: string }>();
  if (existing) return { puzzle: JSON.parse(existing.puzzle) as Puzzle, strategy: existing.strategy, ranked: true };
  let chosen = fallback;
  if (number > 7) {
    const metrics = (await query(db, `SELECT o.group_key AS key, COUNT(*) AS samples,
      SUM(o.completed) AS completed, SUM(o.hinted) AS hints, SUM(o.assisted) AS assists,
      SUM(o.guesses) AS guesses, SUM(CASE WHEN p.feedback = 'confusing' THEN 1 ELSE 0 END) AS confusing,
      SUM(COALESCE(p.wrong_links, 0)) AS wrongLinks FROM group_observations o
      LEFT JOIN play_statistics p ON p.session_key = o.session_key
      GROUP BY o.group_key HAVING COUNT(*) >= 20`).all<GroupMetric>()).results;
    const recent = (await query(db, 'SELECT puzzle FROM daily_puzzles WHERE number >= ? AND number < ?', Math.max(1, number - 7), number).all<{ puzzle: string }>()).results;
    const recentKeys = recent.flatMap(row => (JSON.parse(row.puzzle) as Puzzle).groups.map(g => puzzleFingerprint({ id: 0, groups: [g] })));
    const candidates = Array.from({ length: 16 }, (_, i) => bank.puzzles[7 + ((number * 17 + i * 23) % (bank.puzzles.length - 7))]);
    chosen = chooseFuturePuzzle(fallback, candidates, metrics, recentKeys);
  }
  const strategy = chosen === fallback ? 'baseline' : 'play-informed';
  const puzzle = { ...chosen, id: number };
  await query(db, 'INSERT OR IGNORE INTO daily_puzzles (number, puzzle, fingerprint, strategy, frozen_at) VALUES (?, ?, ?, ?, ?)',
    number, JSON.stringify(puzzle), puzzleFingerprint(puzzle), strategy, now).run();
  // Concurrent callers all read the first committed assignment.
  const winner = await query(db, 'SELECT puzzle, strategy FROM daily_puzzles WHERE number = ?', number).first<{ puzzle: string; strategy: string }>();
  if (!winner) throw new Error('Daily assignment unavailable');
  return { puzzle: JSON.parse(winner.puzzle) as Puzzle, strategy: winner.strategy, ranked: true };
}
