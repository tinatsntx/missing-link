import { describe, expect, it } from 'vitest';
import { newGame, transition } from '../src/engine/game.ts';
import { bank, validWords } from './data.ts';
import { restorePlay } from './play.ts';

describe('legacy progress validation', () => {
  it('preserves order, selection, wheel shuffle, input, hint and guesses exactly', () => {
    const ctx = { puzzle: bank.puzzles[0], validWords };
    let state = newGame(ctx.puzzle, 1);
    for (const card of ctx.puzzle.groups[0].cards) state = transition(ctx, state, { type: 'card/toggle', card }).state;
    state = transition(ctx, state, { type: 'link' }).state;
    state = transition(ctx, state, { type: 'hint' }).state;
    state = transition(ctx, state, { type: 'wheel/shuffle', seed: 345 }).state;
    state = transition(ctx, state, { type: 'input/type', letter: 'S' }).state;
    expect(restorePlay(state, ctx, 1)).toEqual(state);
  });
});
