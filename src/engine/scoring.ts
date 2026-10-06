import type { TileState } from './types.ts';

/**
 * Wordle scoring with correct duplicate-letter handling (SPEC §5).
 *
 * Pass 1 marks exact matches and consumes those letters from the answer's pool.
 * Pass 2 walks the remaining positions left to right: a letter is `present`
 * only while the pool still has a copy of it; otherwise it is `absent`.
 */
export function scoreGuess(guess: string, answer: string): TileState[] {
  const g = guess.toUpperCase();
  const a = answer.toUpperCase();
  if (g.length !== a.length) {
    throw new Error(`scoreGuess: length mismatch (${g.length} vs ${a.length})`);
  }

  const result: TileState[] = new Array<TileState>(g.length).fill('absent');
  const remaining = new Map<string, number>();

  // Pass 1: exact matches. Only unmatched answer letters go into the pool.
  for (let i = 0; i < g.length; i++) {
    if (g[i] === a[i]) {
      result[i] = 'correct';
    } else {
      remaining.set(a[i], (remaining.get(a[i]) ?? 0) + 1);
    }
  }

  // Pass 2: right letter, wrong spot, while copies remain.
  for (let i = 0; i < g.length; i++) {
    if (result[i] === 'correct') continue;
    const left = remaining.get(g[i]) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      remaining.set(g[i], left - 1);
    }
  }

  return result;
}

/** Human wording for screen readers, e.g. "in word, wrong spot". */
export function describeTile(state: TileState): string {
  switch (state) {
    case 'correct':
      return 'correct';
    case 'present':
      return 'in word, wrong spot';
    case 'absent':
      return 'not in word';
  }
}

/** "S correct, H not in word, …" for one scored guess. */
export function describeScore(word: string, score: readonly TileState[]): string {
  return score.map((s, i) => `${word[i]} ${describeTile(s)}`).join(', ');
}
