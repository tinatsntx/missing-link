import type { GameEvent, GameState, GuessRow, Puzzle } from './engine/types.ts';

/** A view contains only clues and feedback earned by this saved game. */
export interface PlayView {
  state: GameState;
  puzzle: Puzzle;
  rows: GuessRow[][];
  groupKeys: string[];
  fingerprint: string;
  events: GameEvent[];
  finishedAt?: number | null;
}
