// Test fixture: the real shipped puzzle data and word list.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import puzzlesJson from '../../../data/puzzles.json';
import type { GameContext, PuzzleFile } from '../types.ts';
import { buildValidWords } from '../words.ts';

export const puzzleFile = puzzlesJson as PuzzleFile;

export const wordListText = readFileSync(
  fileURLToPath(new URL('../../../data/words5.txt', import.meta.url)),
  'utf8',
);

export const validWords = buildValidWords(wordListText, puzzleFile.puzzles);

export function ctxFor(id: number): GameContext {
  const puzzle = puzzleFile.puzzles.find((p) => p.id === id);
  if (!puzzle) throw new Error(`No puzzle ${id}`);
  return { puzzle, validWords };
}
