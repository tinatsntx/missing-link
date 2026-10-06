import { useRef, useState } from 'react';
import type { RefObject } from 'react';
import { formatCountdown, formatPuzzleNumber, msUntilLocalMidnight, puzzleNumberForDate } from '../engine/daily.ts';
import type { ResultSummary } from '../engine/game.ts';
import type { StatsSummary } from '../engine/stats.ts';
import { useNow } from './hooks.ts';
import { ShareIcon } from './icons.tsx';
import { shareText } from './share.ts';
import type { ShareOutcome } from './share.ts';

export interface ResultsProps {
  number: number;
  epoch: string;
  todayNumber: number;
  summary: ResultSummary;
  stats: StatsSummary;
  share: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
  announce: (text: string) => void;
}

function headline(s: ResultSummary): string {
  if (s.solvedClean === 4 && s.wrongLinks === 0) return 'Flawless';
  if (s.solvedClean === 4) return 'Every word, no help';
  if (s.assisted === 0) return 'All four found';
  return 'Puzzle complete';
}

export function Results({
  number,
  epoch,
  todayNumber,
  summary,
  stats,
  share,
  headingRef,
  onBack,
  announce,
}: ResultsProps) {
  const now = useNow(1000);
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const previewRef = useRef<HTMLPreElement>(null);
  const resetTimer = useRef<number | undefined>(undefined);
  const rolledOver = puzzleNumberForDate(now, epoch) > todayNumber;

  const onShare = async () => {
    const result = await shareText(share);
    setOutcome(result);
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setOutcome(null), 2500);
    if (result === 'copied') announce('Copied to clipboard');
    if (result === 'failed') {
      announce('Could not copy. Select the result text to copy it yourself.');
      const sel = window.getSelection();
      if (sel && previewRef.current) {
        sel.selectAllChildren(previewRef.current);
      }
    }
  };

  const shareLabel =
    outcome === 'copied' ? 'Copied' : outcome === 'shared' ? 'Shared' : outcome === 'failed' ? 'Copy failed' : 'Share';

  return (
    <section className="results" aria-labelledby="results-title">
      <h2 id="results-title" ref={headingRef} tabIndex={-1}>
        <span className="results-number">Missing Link #{formatPuzzleNumber(number)}</span>
        <span className="results-headline">{headline(summary)}</span>
      </h2>

      <dl className="tally-sheet">
        <div>
          <dt>Solved without help</dt>
          <dd data-testid="stat-clean">
            {summary.solvedClean}
            <small>/4</small>
          </dd>
        </div>
        <div>
          <dt>Word guesses</dt>
          <dd data-testid="stat-guesses">{summary.totalGuesses}</dd>
        </div>
        <div>
          <dt>Wrong links</dt>
          <dd data-testid="stat-wrong">{summary.wrongLinks}</dd>
        </div>
        <div>
          <dt>Hints used</dt>
          <dd data-testid="stat-hints">{summary.hintsUsed}</dd>
        </div>
      </dl>

      <figure className="share-card">
        <figcaption className="sr-only">Share preview</figcaption>
        <pre ref={previewRef} data-testid="share-text">
          {share}
        </pre>
      </figure>

      <div className="share-row">
        <button type="button" className="btn btn-primary share-button" onClick={onShare} data-testid="share-button">
          <ShareIcon />
          <span aria-live="polite">{shareLabel}</span>
        </button>
      </div>
      {outcome === 'failed' && (
        <p className="share-help">Your browser blocked copying. The result above is selected so you can copy it.</p>
      )}

      <p className="countdown">
        {rolledOver ? (
          <a href={typeof location === 'undefined' ? '.' : location.pathname}>Today’s puzzle is ready</a>
        ) : (
          <>
            Next puzzle in{' '}
            <time data-testid="countdown" dateTime={`PT${Math.ceil(msUntilLocalMidnight(now) / 1000)}S`}>
              {formatCountdown(msUntilLocalMidnight(now))}
            </time>
          </>
        )}
      </p>

      <dl className="lifetime">
        <div>
          <dt>Played</dt>
          <dd>{stats.played}</dd>
        </div>
        <div>
          <dt>No assists</dt>
          <dd>{stats.cleanCompletions}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>{stats.currentStreak}</dd>
        </div>
        <div>
          <dt>Best streak</dt>
          <dd>{stats.maxStreak}</dd>
        </div>
      </dl>

      <button type="button" className="btn btn-quiet results-back" onClick={onBack}>
        View the board
      </button>
    </section>
  );
}
