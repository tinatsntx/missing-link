import type { Puzzle } from './types.ts';

/** Parse the newline-separated word list into uppercase words (CRLF-safe). */
export function parseWordList(listText: string): string[] {
  // Production packs fixed-width words to keep the single file under 400 KB.
  if (/^[a-zA-Z]+$/.test(listText) && listText.length > 5 && listText.length % 5 === 0) {
    return listText.toUpperCase().match(/.{5}/g)!;
  }
  const words: string[] = [];
  for (const line of listText.split(/\r?\n/)) {
    const word = line.trim();
    if (word) words.push(word.toUpperCase());
  }
  return words;
}

/**
 * Valid guesses = the word list ∪ every answer and rival in the puzzles (SPEC §3.2).
 * Answers and rivals are always valid even when the list lacks them (e.g. APRIL).
 */
export function buildValidWords(listText: string, puzzles: readonly Puzzle[]): Set<string> {
  const valid = new Set(parseWordList(listText));
  for (const puzzle of puzzles) {
    for (const group of puzzle.groups) {
      valid.add(group.answer.toUpperCase());
      for (const rival of group.rivals) valid.add(rival.toUpperCase());
    }
  }
  return valid;
}
