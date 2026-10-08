import { guessRows, isDone, judgeLink, newGame, restoreGame, trioKey, validateGuess } from '../src/engine/game.ts';
import { puzzleFingerprint } from '../src/engine/run.ts';
import type { GameContext, GameEvent, GameState } from '../src/engine/types.ts';
import type { PlayView } from '../src/hosted-types.ts';

/** Presentation-only input/order may stay local; scored progress is server-owned. */
export function playCore(state: GameState): string {
  return JSON.stringify({ groups: state.groups, attempts: state.attempts, active: state.active });
}

/** Old save formats stay valid, but claimed completion alone never unlocks answers. */
export function restorePlay(value: unknown, ctx: GameContext, number: number): GameState | null {
  if (value === null || value === undefined) return newGame(ctx.puzzle, number);
  const state = restoreGame(value, ctx, number);
  if (!state || state.attempts.length > 1000) return null;
  const seen = new Set<string>();
  for (const attempt of state.attempts) {
    const key = trioKey(attempt.cards);
    if (new Set(attempt.cards).size !== 3 || seen.has(key)) return null;
    seen.add(key);
    if (attempt.correct !== (judgeLink(ctx.puzzle, [], attempt.cards).result === 'correct')) return null;
  }
  for (const [i, progress] of state.groups.entries()) {
    const group = ctx.puzzle.groups[progress.group];
    if (progress.auto) {
      if (i !== 3 || !state.groups.slice(0, i).every(isDone)) return null;
    } else if (!state.attempts.some(a => a.correct && trioKey(a.cards) === trioKey(group.cards))) return null;
    if (i < state.groups.length - 1 && !isDone(progress)) return null;
    for (const [j, word] of progress.guesses.entries()) {
      if (validateGuess(word, group, ctx.validWords, progress.guesses.slice(0, j))) return null;
    }
  }
  return state;
}

/** Explicit allowlist: never serialize the private puzzle or its author notes. */
export function playView(ctx: GameContext, state: GameState, events: GameEvent[] = []): PlayView {
  const { puzzle } = ctx;
  return {
    state, events, fingerprint: puzzleFingerprint(puzzle),
    puzzle: { id: puzzle.id, groups: puzzle.groups.map((g, i) => {
      const progress = state.groups.find(p => p.group === i);
      const done = progress !== undefined && isDone(progress);
      return {
        cards: progress ? g.cards : [],
        wheel: progress ? g.wheel : '',
        difficulty: progress ? g.difficulty : 1,
        category: done || progress?.hinted ? g.category : '',
        answer: done ? g.answer : '',
        explain: done ? g.explain : '',
        rivals: [],
      };
    }) },
    rows: puzzle.groups.map((g, i) => {
      const progress = state.groups.find(p => p.group === i);
      return progress ? guessRows(progress, g) : [];
    }),
    groupKeys: puzzle.groups.map((g, i) => state.groups.some(p => p.group === i)
      ? puzzleFingerprint({ id: 0, groups: [g] }) : ''),
  };
}
