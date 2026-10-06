import { formatPuzzleNumber } from './daily.ts';
import type { Difficulty, GameState, Puzzle } from './types.ts';
import { MAX_GUESSES } from './types.ts';

export const DIFFICULTY_SQUARE: Record<Difficulty, string> = {
  1: '🟨',
  2: '🟩',
  3: '🟦',
  4: '🟪',
};

/**
 * Spoiler-free share text (SPEC §2.4):
 *   line 1  "Missing Link #001"
 *   line 2  one 🔗/❌ per player-made link attempt, in order (auto link excluded)
 *   then    one line per finished group in solve order: square, guesses/6 or X/6, " 💡" if hinted
 */
export function buildShareText(state: GameState, puzzle: Puzzle): string {
  const lines = [`Missing Link #${formatPuzzleNumber(state.number)}`];
  lines.push(state.attempts.map((a) => (a.correct ? '🔗' : '❌')).join(''));
  for (const progress of state.groups) {
    if (progress.status === 'solving') continue;
    const group = puzzle.groups[progress.group];
    const score = progress.status === 'assisted' ? 'X' : String(progress.guesses.length);
    const hint = progress.hinted ? ' 💡' : '';
    lines.push(`${DIFFICULTY_SQUARE[group.difficulty]} ${score}/${MAX_GUESSES}${hint}`);
  }
  return lines.join('\n');
}
