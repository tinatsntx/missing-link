// Player-facing wording. Pure functions so the exact text is unit-tested and
// shared by toasts and the screen-reader live region.
import { describeScore } from '../engine/scoring.ts';
import type { InvalidReason, LinkResult, TileState } from '../engine/types.ts';
import { MAX_GUESSES } from '../engine/types.ts';

const lower = (cards: readonly string[]) => cards.map((c) => c.toLowerCase()).join(', ');

/** Short visible toast for a link attempt. */
export function linkToast(result: LinkResult): string {
  switch (result) {
    case 'correct':
      return 'Linked!';
    case 'oneAway':
      return 'One away…';
    case 'wrong':
      return 'Not a group';
    case 'alreadyTried':
      return 'Already tried';
  }
}

/** Screen-reader announcement for a link attempt. */
export function linkAnnouncement(result: LinkResult, cards: readonly string[]): string {
  switch (result) {
    case 'correct':
      return `Linked: ${lower(cards)}. Now find the missing five-letter word.`;
    case 'oneAway':
      return 'One away';
    case 'wrong':
      return 'Not a group';
    case 'alreadyTried':
      return 'Already tried. That trio does not count again.';
  }
}

export function autoLinkAnnouncement(cards: readonly string[]): string {
  return `Last group linked automatically: ${lower(cards)}. Find the missing five-letter word.`;
}

export function invalidGuessMessage(reason: InvalidReason): string {
  switch (reason) {
    case 'length':
      return 'Needs 5 letters';
    case 'wheel':
      return "Use the wheel's letters";
    case 'dictionary':
      return 'Not in word list';
    case 'repeat':
      return 'Already guessed';
  }
}

export function rivalMessage(word: string): string {
  return `${word} fits the link — but it's not the missing word.`;
}

/** "Guess 2 of 6: S correct, H not in word, …" */
export function guessAnnouncement(row: number, word: string, score: readonly TileState[]): string {
  return `Guess ${row + 1} of ${MAX_GUESSES}: ${describeScore(word, score)}`;
}

export function solvedAnnouncement(answer: string, guesses: number, category: string, explain: string): string {
  const tries = guesses === 1 ? '1 guess' : `${guesses} guesses`;
  return `Solved in ${tries}! The missing word is ${answer}. The link: ${category}. ${explain}`;
}

export function assistedAnnouncement(answer: string, category: string): string {
  return `Out of guesses. The missing word was ${answer}. The link: ${category}.`;
}

export function hintAnnouncement(category: string): string {
  return `The link is: ${category}`;
}

export function rejectedLetterAnnouncement(letter: string, onWheel: boolean): string {
  return onWheel ? `No unused ${letter} on the wheel` : `${letter} is not on the wheel`;
}

/** Accessible label for one scored tile, e.g. "S, in word, wrong spot". */
export function tileLabel(letter: string, state: TileState): string {
  switch (state) {
    case 'correct':
      return `${letter}, correct`;
    case 'present':
      return `${letter}, in word, wrong spot`;
    case 'absent':
      return `${letter}, not in word`;
  }
}

/** "1 wrong link", "3 wrong links". */
export function mistakesLabel(n: number): string {
  return n === 1 ? '1 wrong link' : `${n} wrong links`;
}
