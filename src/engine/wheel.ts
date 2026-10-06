import type { GuessRow, LetterState, TileState } from './types.ts';
import { WORD_LENGTH } from './types.ts';

/**
 * Can `word` be spelled from `wheel` using each tile at most once?
 * Treats both as letter multisets, so duplicate letters need duplicate tiles.
 */
export function canForm(word: string, wheel: string): boolean {
  const pool = new Map<string, number>();
  for (const ch of wheel.toUpperCase()) pool.set(ch, (pool.get(ch) ?? 0) + 1);
  for (const ch of word.toUpperCase()) {
    const left = pool.get(ch) ?? 0;
    if (left === 0) return false;
    pool.set(ch, left - 1);
  }
  return true;
}

/** Does the wheel's display order spell `word` as a contiguous run, wrapping around? */
export function wheelSpells(wheel: string, word: string): boolean {
  const w = wheel.toUpperCase();
  const target = word.toUpperCase();
  if (target.length > w.length) return false;
  const doubled = w + w.slice(0, target.length - 1);
  return doubled.includes(target);
}

const RANK: Record<LetterState, number> = { unknown: 0, absent: 1, present: 2, correct: 3 };

/**
 * Best known state per letter across guesses, like Wordle's keyboard:
 * correct > present > absent > unknown. Letters never guessed are absent from the map.
 */
export function letterStates(guesses: readonly GuessRow[]): Map<string, TileState> {
  const states = new Map<string, TileState>();
  for (const { word, score } of guesses) {
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      const next = score[i];
      const prev = states.get(ch);
      if (prev === undefined || RANK[next] > RANK[prev]) states.set(ch, next);
    }
  }
  return states;
}

/** State for one letter, defaulting to `unknown`. */
export function letterState(states: ReadonlyMap<string, TileState>, letter: string): LetterState {
  return states.get(letter.toUpperCase()) ?? 'unknown';
}

/** Spell the word made by a sequence of tile ids. */
export function spell(wheel: string, input: readonly number[]): string {
  return input.map((id) => wheel[id]).join('');
}

/**
 * Tap semantics: an unused tile is appended (up to 5 letters); tapping the
 * last-used tile removes it; any other used tile is ignored.
 */
export function pressTile(input: readonly number[], tile: number, wheelSize: number): number[] {
  if (!isTile(tile, wheelSize)) return input.slice();
  const at = input.indexOf(tile);
  if (at === -1) return input.length < WORD_LENGTH ? [...input, tile] : input.slice();
  if (at === input.length - 1) return input.slice(0, -1);
  return input.slice();
}

/**
 * Swipe semantics: entering an unused tile appends it (up to 5 letters);
 * dragging back onto the previous tile un-selects the last one; anything else is ignored.
 */
export function dragTile(input: readonly number[], tile: number, wheelSize: number): number[] {
  if (!isTile(tile, wheelSize)) return input.slice();
  const at = input.indexOf(tile);
  if (at === -1) return input.length < WORD_LENGTH ? [...input, tile] : input.slice();
  if (at === input.length - 2) return input.slice(0, -1);
  return input.slice();
}

/**
 * Physical keyboard: use an unused tile showing `letter`, preferring the
 * earliest one in display order. Returns null if no such tile is free.
 */
export function tileForLetter(
  wheel: string,
  input: readonly number[],
  letter: string,
  displayOrder: readonly number[],
): number | null {
  const ch = letter.toUpperCase();
  for (const id of displayOrder) {
    if (wheel[id] === ch && !input.includes(id)) return id;
  }
  return null;
}

function isTile(tile: number, wheelSize: number): boolean {
  return Number.isInteger(tile) && tile >= 0 && tile < wheelSize;
}
