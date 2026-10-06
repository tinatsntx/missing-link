// Build saved-game states with the real engine, for seeding screenshots and layout checks.
import { readFileSync } from 'node:fs';
import { newGame, transition } from '../../src/engine/game.ts';
import type { Action, GameContext, GameState, PuzzleFile } from '../../src/engine/types.ts';
import { buildValidWords } from '../../src/engine/words.ts';

export const puzzleFile = JSON.parse(
  readFileSync(new URL('../../data/puzzles.json', import.meta.url), 'utf8'),
) as PuzzleFile;
const words = readFileSync(new URL('../../data/words5.txt', import.meta.url), 'utf8');
const validWords = buildValidWords(words, puzzleFile.puzzles);

export function ctxFor(id: number): GameContext {
  return { puzzle: puzzleFile.puzzles[id - 1], validWords };
}

export const select = (...cards: string[]): Action[] => cards.map((card) => ({ type: 'card/toggle', card }));
export const link = (...cards: string[]): Action[] => [...select(...cards), { type: 'link' }];
export const type = (word: string): Action[] => [...word].map((letter) => ({ type: 'input/type', letter }));
export const guess = (word: string): Action[] => [...type(word), { type: 'guess/submit' }];
export const close: Action = { type: 'panel/close' };

export function play(id: number, actions: Action[], number = id): GameState {
  const ctx = ctxFor(id);
  let state = newGame(ctx.puzzle, number);
  for (const action of actions) state = transition(ctx, state, action).state;
  return state;
}

/** Puzzle #1 states used by the screenshot suite. */
export const P1 = {
  board: () => play(1, [...link('BASS', 'HARP', 'VOTE'), { type: 'card/deselectAll' }, ...select('SAND', 'SPELL')]),
  midSolve: () =>
    play(1, [
      ...link('BASS', 'HARP', 'VOTE'),
      { type: 'card/deselectAll' },
      ...link('BASS', 'PERCH', 'SOLE'),
      ...guess('SKATE'),
      ...guess('STALK'),
      ...type('SH'),
    ]),
  finished: () =>
    play(1, [
      ...link('BASS', 'HARP', 'VOTE'),
      { type: 'card/deselectAll' },
      ...link('BASS', 'PERCH', 'SOLE'),
      ...guess('SKATE'),
      ...guess('SHARK'),
      close,
      ...link('HARP', 'ORGAN', 'FLUTE'),
      ...guess('PIANO'),
      ...guess('VIOLA'),
      close,
      ...link('VOTE', 'SHADOW', 'SPELL'),
      { type: 'hint' },
      ...guess('DOUBT'),
      close,
      ...['SCRAP', 'REACH', 'CHAPS', 'GRAPE', 'SHAPE', 'PARCH'].flatMap(guess),
      close,
    ]),
};

/** For each puzzle: one group linked and two guesses in (layout checks). */
export function solvingState(id: number): GameState {
  const g = puzzleFile.puzzles[id - 1].groups[0];
  return play(id, [...link(...g.cards), ...guess(g.rivals[0])]);
}
