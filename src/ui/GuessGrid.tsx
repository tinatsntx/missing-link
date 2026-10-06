import type { GuessRow } from '../engine/types.ts';
import { MAX_GUESSES, WORD_LENGTH } from '../engine/types.ts';
import { tileLabel } from './messages.ts';

export interface GuessGridProps {
  rows: readonly GuessRow[];
  /** Letters being built in the next row, when still solving. */
  current: string | null;
  /** Row currently flipping (gets the staggered reveal animation). */
  revealRow: number | null;
  /** Row that bounces when the answer is found. */
  winRow: number | null;
  /** Increments to shake the current row after an invalid guess. */
  shake: number;
}

export function GuessGrid({ rows, current, revealRow, winRow, shake }: GuessGridProps) {
  const shakeClass = shake === 0 ? '' : shake % 2 ? ' shake-a' : ' shake-b';
  return (
    <div className="grid" role="list" aria-label={`Guesses: ${rows.length} of ${MAX_GUESSES} used`}>
      {Array.from({ length: MAX_GUESSES }, (_, r) => {
        const row = rows[r];
        if (row) {
          const cls = `grid-row${r === revealRow ? ' revealing' : ''}${r === winRow ? ' won' : ''}`;
          return (
            <div key={r} className={cls} role="listitem" aria-label={`Guess ${r + 1}: ${row.word}`} data-row={r}>
              {[...row.word].map((letter, i) => (
                <span
                  key={i}
                  className="grid-tile"
                  role="img"
                  data-state={row.score[i]}
                  aria-label={tileLabel(letter, row.score[i])}
                  style={{ ['--i' as string]: i }}
                >
                  <span aria-hidden="true">{letter}</span>
                </span>
              ))}
            </div>
          );
        }
        if (current !== null && r === rows.length) {
          const letters = current.padEnd(WORD_LENGTH, ' ');
          return (
            <div
              key={r}
              className={`grid-row current${shakeClass}`}
              role="listitem"
              aria-label={current ? `Current word: ${[...current].join(' ')}` : 'Current word: empty'}
              data-row={r}
              data-current=""
            >
              {[...letters].map((letter, i) => (
                <span key={i} className="grid-tile" data-state={letter.trim() ? 'filled' : 'empty'} aria-hidden="true">
                  {letter.trim()}
                </span>
              ))}
            </div>
          );
        }
        return (
          <div key={r} className="grid-row" aria-hidden="true" data-row={r}>
            {Array.from({ length: WORD_LENGTH }, (_, i) => (
              <span key={i} className="grid-tile" data-state="empty" />
            ))}
          </div>
        );
      })}
    </div>
  );
}
