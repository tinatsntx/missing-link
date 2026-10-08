import type { RefObject } from 'react';
import { guessRows } from '../engine/game.ts';
import type { Action, Group, GroupProgress, GuessRow } from '../engine/types.ts';
import { MAX_GUESSES, WORD_LENGTH } from '../engine/types.ts';
import { letterStates, spell } from '../engine/wheel.ts';
import { GuessGrid } from './GuessGrid.tsx';
import { BulbIcon, DeleteIcon, EnterIcon, LinkGlyph } from './icons.tsx';
import { Wheel } from './Wheel.tsx';

export interface PanelUi {
  /** Row whose flip animation is running, if any. */
  revealRow: number | null;
  /** Row that bounces after a solve. */
  winRow: number | null;
  shakeRow: number;
  shakeWheel: number;
  shuffleCount: number;
  /** True right after a live solve: the slot gets its stamp animation. */
  stamp: boolean;
}

export interface SolvePanelProps {
  group: Group;
  progress: GroupProgress;
  scoredRows?: GuessRow[];
  input: readonly number[];
  wheelOrder: readonly number[];
  ui: PanelUi;
  /** Text for the button that leaves a finished panel. */
  closeLabel: string;
  dispatch: (action: Action) => void;
  onShuffleWheel: () => void;
  onClose: () => void;
  headingRef: RefObject<HTMLHeadingElement | null>;
  continueRef: RefObject<HTMLButtonElement | null>;
}

export function SolvePanel({
  group,
  progress,
  scoredRows,
  input,
  wheelOrder,
  ui,
  closeLabel,
  dispatch,
  onShuffleWheel,
  onClose,
  headingRef,
  continueRef,
}: SolvePanelProps) {
  const revealing = ui.revealRow !== null;
  // Until the last row has finished flipping, keep showing the solving view.
  const finished = progress.status !== 'solving' && !revealing;
  const solved = finished && progress.status === 'solved';
  const assisted = finished && progress.status === 'assisted';

  const rows = scoredRows ?? guessRows(progress, group);
  // The wheel's colors update once a row has finished flipping, like Wordle's keyboard.
  const shownRows = ui.revealRow === null ? rows : rows.slice(0, ui.revealRow);
  const states = letterStates(shownRows);
  const current = progress.status === 'solving' ? spell(group.wheel, input) : null;
  const left = MAX_GUESSES - progress.guesses.length;
  const showClue = progress.hinted || finished;
  const slotLetters = finished ? group.answer : '';

  return (
    <section className="panel" aria-labelledby="panel-title" data-status={finished ? progress.status : 'solving'}>
      <h2 id="panel-title" className="equation" ref={headingRef} tabIndex={-1}>
        <span className="sr-only">
          {`${group.cards.join(', ')}, and ${finished ? group.answer : 'a missing five-letter word'}`}
        </span>
        <span className="equation-visual" aria-hidden="true">
          <span className="eq-words">
            {group.cards.map((card, i) => (
              <span key={card} className="eq-part">
                {i > 0 && <LinkGlyph className="eq-link" />}
                <span className="eq-word">{card}</span>
              </span>
            ))}
          </span>
          <span className="eq-missing">
            <LinkGlyph className="eq-link eq-link-down" />
            <span
              className={`slot${ui.stamp && solved ? ' stamp' : ''}`}
              data-state={solved ? 'solved' : assisted ? 'revealed' : 'empty'}
              data-difficulty={group.difficulty}
            >
              {Array.from({ length: WORD_LENGTH }, (_, i) => (
                <span key={i} className="slot-cell">
                  {slotLetters[i] ?? ''}
                </span>
              ))}
            </span>
          </span>
        </span>
      </h2>

      <div className="clue-row">
        {showClue ? (
          <p className="clue" data-testid="clue">
            <BulbIcon className="clue-icon" />
            <span>
              The link: <strong>{group.category}</strong>
            </span>
          </p>
        ) : (
          <button
            type="button"
            className="btn btn-quiet clue-button"
            onClick={() => {
              if (!revealing) dispatch({ type: 'hint' });
            }}
          >
            <BulbIcon />
            Reveal the link
          </button>
        )}
        {!finished && (
          <p className="guesses-left">
            {left === 1 ? '1 guess left' : `${left} guesses left`}
          </p>
        )}
      </div>

      {progress.auto && !finished && progress.guesses.length === 0 && (
        <p className="auto-note">These three were the only ones left, so they linked themselves.</p>
      )}

      <GuessGrid rows={rows} current={current} revealRow={ui.revealRow} winRow={ui.winRow} shake={ui.shakeRow} />

      {finished ? (
        <div className="outcome" data-difficulty={group.difficulty} data-status={progress.status}>
          <p className="outcome-title">
            {solved
              ? progress.guesses.length === 1
                ? 'Solved in 1 guess'
                : `Solved in ${progress.guesses.length} guesses`
              : 'Out of guesses'}
          </p>
          <p className="outcome-category">{group.category}</p>
          <p className="outcome-words">
            {group.cards.join(', ')}, <strong>{group.answer}</strong>
          </p>
          <p className="outcome-explain">{group.explain}</p>
          <button type="button" className="btn btn-primary" ref={continueRef} onClick={onClose}>
            {closeLabel}
          </button>
        </div>
      ) : (
        <div className="wheel-row">
          <button
            type="button"
            className="btn key-button"
            onClick={() => {
              if (!revealing) dispatch({ type: 'input/delete' });
            }}
          >
            <DeleteIcon />
            <span>Delete</span>
          </button>
          <Wheel
            wheel={group.wheel}
            order={wheelOrder}
            input={input}
            states={states}
            disabled={revealing || progress.status !== 'solving'}
            shake={ui.shakeWheel}
            shuffleCount={ui.shuffleCount}
            onPress={(tile) => dispatch({ type: 'input/press', tile })}
            onDrag={(tile) => dispatch({ type: 'input/drag', tile })}
            onSwipeEnd={() => dispatch({ type: 'guess/submit', discardInvalid: true })}
            onSwipeCancel={() => dispatch({ type: 'input/clear' })}
            onShuffle={onShuffleWheel}
          />
          <button
            type="button"
            className="btn key-button key-enter"
            onClick={() => {
              if (!revealing) dispatch({ type: 'guess/submit' });
            }}
          >
            <EnterIcon />
            <span>Enter</span>
          </button>
        </div>
      )}
    </section>
  );
}
