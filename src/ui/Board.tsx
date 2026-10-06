import type { RefObject } from 'react';
import { canLink, mistakes, unlinkedCards } from '../engine/game.ts';
import type { Action, GameState, GroupProgress, Puzzle } from '../engine/types.ts';
import { useFitText } from './hooks.ts';
import { BulbIcon, ShuffleIcon } from './icons.tsx';
import { mistakesLabel } from './messages.ts';

export interface BoardProps {
  puzzle: Puzzle;
  state: GameState;
  /** Cards to shake after a wrong link, with a counter to restart the animation. */
  shake: { id: number; cards: readonly string[] };
  /** Group index that just finished: its row flips to color. */
  flipGroup: number | null;
  inert: boolean;
  finished: boolean;
  dispatch: (action: Action) => void;
  onShuffle: () => void;
  onShowResults: () => void;
  cardsRef: RefObject<HTMLDivElement | null>;
}

export function Board({
  puzzle,
  state,
  shake,
  flipGroup,
  inert,
  finished,
  dispatch,
  onShuffle,
  onShowResults,
  cardsRef,
}: BoardProps) {
  const free = unlinkedCards(state, puzzle);
  const wrong = mistakes(state);
  const shakeClass = shake.id % 2 ? 'shake-a' : 'shake-b';
  const columns = free.length === 12 ? 4 : 3;
  const longest = Math.max(4, ...free.map((c) => c.length));
  useFitText(cardsRef, '.card-word', `${free.join(',')}|${columns}`, 26);

  return (
    <section className="board" aria-labelledby="board-title" inert={inert}>
      <h2 id="board-title" className="board-title" tabIndex={-1}>
        {finished
          ? 'All four linked'
          : state.groups.length === 0
            ? 'Find three words that share a link'
            : 'Find the next three'}
      </h2>

      {state.groups.length > 0 && (
        <ol className="rows" aria-label="Linked groups">
          {state.groups.map((p) => (
            <LinkedRow key={p.group} puzzle={puzzle} progress={p} flip={flipGroup === p.group} />
          ))}
        </ol>
      )}

      {free.length > 0 && (
        <div
          ref={cardsRef}
          className="cards"
          role="group"
          aria-label="Words"
          style={{ ['--cols' as string]: columns, ['--len' as string]: longest }}
          tabIndex={-1}
        >
          {free.map((card) => {
            const selected = state.selected.includes(card);
            const shaking = shake.id > 0 && shake.cards.includes(card);
            return (
              <button
                key={card}
                type="button"
                className={`card${shaking ? ` ${shakeClass}` : ''}`}
                aria-pressed={selected}
                data-card={card}
                onClick={() => dispatch({ type: 'card/toggle', card })}
              >
                <span className="card-word">{card}</span>
              </button>
            );
          })}
        </div>
      )}

      {!finished && free.length > 0 && (
        <>
          <p className="mistakes" data-testid="mistakes" data-count={wrong}>
            <span className="mistakes-label">{wrong === 0 ? 'No wrong links yet' : 'Wrong links'}</span>
            <span className="tally" aria-hidden="true">
              {wrong === 0 ? null : (
                <>
                  {tallyGroups(Math.min(wrong, 15)).map((n, g) => (
                    <span key={g} className="tally-group" data-full={n === 5 || undefined}>
                      {Array.from({ length: Math.min(n, 4) }, (_, i) => (
                        <span key={i} className="tally-mark" />
                      ))}
                    </span>
                  ))}
                  {wrong > 15 && <span className="tally-more">+{wrong - 15}</span>}
                </>
              )}
            </span>
            <span className="sr-only">{mistakesLabel(wrong)}</span>
          </p>
          <div className="controls">
            <button type="button" className="btn" onClick={onShuffle}>
              <ShuffleIcon />
              Shuffle
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => dispatch({ type: 'card/deselectAll' })}
              aria-disabled={state.selected.length === 0 || undefined}
            >
              Deselect all
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => dispatch({ type: 'link' })}
              aria-disabled={!canLink(state) || undefined}
              data-testid="link-button"
            >
              Link
            </button>
          </div>
        </>
      )}

      {finished && (
        <div className="board-done">
          <button type="button" className="btn btn-primary" onClick={onShowResults}>
            See results
          </button>
        </div>
      )}
    </section>
  );
}

/** Split a count into five-bar gates: 7 → [5, 2]. */
function tallyGroups(n: number): number[] {
  const groups: number[] = [];
  for (let left = n; left > 0; left -= 5) groups.push(Math.min(5, left));
  return groups;
}

function LinkedRow({ puzzle, progress, flip }: { puzzle: Puzzle; progress: GroupProgress; flip: boolean }) {
  const group = puzzle.groups[progress.group];
  if (progress.status === 'solving') {
    return (
      <li className="row row-locked" data-group={progress.group}>
        <span className="row-words">{group.cards.join(', ')}</span>
        <span className="row-pending">
          {progress.auto ? 'Linked automatically. ' : 'Linked. '}Find the missing word.
        </span>
      </li>
    );
  }
  const assisted = progress.status === 'assisted';
  return (
    <li
      className={`row row-done${flip ? ' flip' : ''}`}
      data-group={progress.group}
      data-difficulty={group.difficulty}
      data-status={progress.status}
    >
      <p className="row-category">
        {group.category}
        {progress.hinted && (
          <span className="row-flag" title="Link revealed">
            <BulbIcon />
            <span className="sr-only">(link revealed)</span>
          </span>
        )}
      </p>
      <p className="row-words">
        {group.cards.join(', ')}, <strong className={assisted ? 'row-answer assisted' : 'row-answer'}>{group.answer}</strong>
        {assisted && <span className="row-note"> (revealed)</span>}
      </p>
      <p className="row-explain">{group.explain}</p>
    </li>
  );
}
