// Shared types for the Missing Link engine. Pure data: no React, no DOM.

/** 1 yellow (easiest) … 4 purple (trickiest). */
export type Difficulty = 1 | 2 | 3 | 4;

export interface Group {
  category: string;
  difficulty: Difficulty;
  /** The three words shown on the board. */
  cards: string[];
  /** The missing fourth word. Always 5 letters. */
  answer: string;
  /** Other plausible members the wheel can spell. */
  rivals: string[];
  /** 8 letters in display order, clockwise from 12 o'clock. */
  wheel: string;
  explain: string;
}

export interface Puzzle {
  id: number;
  groups: Group[];
  /** Author-only notes about red herrings. Never shown to players. */
  designNotes?: string[];
}

export interface PuzzleFile {
  version: number;
  /** Local date (YYYY-MM-DD) of puzzle #1. */
  epoch: string;
  puzzles: Puzzle[];
}

/** Wordle feedback for one letter of a scored guess. */
export type TileState = 'correct' | 'present' | 'absent';

/** Best-known state of a wheel letter. */
export type LetterState = TileState | 'unknown';

export interface GuessRow {
  word: string;
  score: TileState[];
}

/** A player-made link attempt on the board (the automatic final link is not one). */
export interface LinkAttempt {
  /** The three cards, sorted alphabetically so order never matters. */
  cards: string[];
  correct: boolean;
}

export type GroupStatus = 'solving' | 'solved' | 'assisted';

/** Progress on one linked group. Stored in link order, which is also solve order. */
export interface GroupProgress {
  /** Index into `puzzle.groups`. */
  group: number;
  /** Submitted guesses, uppercase, oldest first. Scores are derived. */
  guesses: string[];
  hinted: boolean;
  status: GroupStatus;
  /** True for the final group, which links itself. */
  auto: boolean;
}

/** The whole game for one puzzle. Plain JSON: safe to persist and restore. */
export interface GameState {
  v: 1;
  /** The displayed puzzle number (#1 = epoch day). Also the storage key. */
  number: number;
  /** All 12 cards in board order. Linked cards keep their slot but render in rows. */
  order: string[];
  /** Currently selected (unlinked) cards, in selection order. */
  selected: string[];
  /** Player-made link attempts, oldest first. "Already tried" repeats are not recorded. */
  attempts: LinkAttempt[];
  /** Linked groups in the order they were linked. */
  groups: GroupProgress[];
  /** `puzzle.groups` index whose solve panel is open, or null for the board. */
  active: number | null;
  /** The word being built: wheel tile ids (indices into `group.wheel`). */
  input: number[];
  /** Display permutation of the active wheel: slot k shows tile `wheelOrder[k]`. */
  wheelOrder: number[];
}

export type LinkResult = 'correct' | 'oneAway' | 'wrong' | 'alreadyTried';

export type InvalidReason = 'length' | 'wheel' | 'dictionary' | 'repeat';

/** Things that happened during a transition, for the UI to announce or animate. */
export type GameEvent =
  | { type: 'link'; result: LinkResult; cards: string[]; group?: number }
  | { type: 'autoLink'; group: number; cards: string[] }
  | { type: 'invalidGuess'; reason: InvalidReason; word: string }
  | { type: 'guess'; group: number; word: string; score: TileState[]; row: number; rival: boolean }
  | { type: 'solved'; group: number; guesses: number }
  | { type: 'assisted'; group: number; answer: string }
  | { type: 'hint'; group: number; category: string }
  | { type: 'inputRejected'; letter: string }
  | { type: 'complete' };

export type Action =
  | { type: 'card/toggle'; card: string }
  | { type: 'card/deselectAll' }
  | { type: 'card/shuffle'; seed: number }
  | { type: 'link' }
  | { type: 'input/press'; tile: number }
  | { type: 'input/drag'; tile: number }
  | { type: 'input/type'; letter: string }
  | { type: 'input/delete' }
  | { type: 'input/clear' }
  | { type: 'wheel/shuffle'; seed: number }
  | { type: 'guess/submit'; discardInvalid?: boolean }
  | { type: 'hint' }
  | { type: 'panel/close' };

/** Everything the reducer needs besides state. Built once at startup. */
export interface GameContext {
  puzzle: Puzzle;
  /** Uppercase valid guesses: the word list plus every answer and rival. */
  validWords: ReadonlySet<string>;
}

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
export const WHEEL_SIZE = 8;
export const GROUP_SIZE = 3;
