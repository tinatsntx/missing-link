import type { LinkAttempt } from '../engine/types.ts';
import { LinkGlyph } from './icons.tsx';

/** Desktop side column while on the board: the links tried so far. */
export function LinkLog({ attempts }: { attempts: readonly LinkAttempt[] }) {
  return (
    <section className="log" aria-labelledby="log-title">
      <h2 id="log-title">Links tried</h2>
      {attempts.length === 0 ? (
        <p className="log-empty">
          Select three words and press Link. A wrong trio counts once; trying it again is free.
        </p>
      ) : (
        <ol className="log-list">
          {attempts.map((a, i) => (
            <li key={i} data-correct={a.correct}>
              <span className="log-mark" aria-hidden="true">
                {a.correct ? <LinkGlyph /> : '✕'}
              </span>
              <span className="log-words">{a.cards.join(', ')}</span>
              <span className="sr-only">{a.correct ? ': linked' : ': not a group'}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="log-foot">Each group has a fourth member. Link three to start spelling it.</p>
    </section>
  );
}
