// Bundled game data. Vite inlines both files into the single-file build.
import puzzlesJson from '../data/puzzles.json';
import extendedJson from '../data/extended-bank.json';
import wordListText from '../data/words5.txt?raw';
import type { PuzzleFile } from './engine/types.ts';
import { buildValidWords } from './engine/words.ts';
import { expandBank } from './engine/bank.ts';
import type { ExtendedBank } from './engine/bank.ts';

export const puzzleFile = expandBank(puzzlesJson as PuzzleFile, extendedJson as ExtendedBank);

/** Built once at startup (SPEC §3.2). */
export const validWords: ReadonlySet<string> = buildValidWords(wordListText, puzzleFile.puzzles);
