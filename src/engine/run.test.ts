import { describe, expect, it } from 'vitest';
import { ctxFor } from './__fixtures__/data.ts';
import { isComplete, newGame, transition } from './game.ts';
import { elapsedMs, formatElapsed, parseRun, playMetrics, puzzleFingerprint, rankDivision, recordMove, replayRun, startRun } from './run.ts';
import type { ReplayStep } from './run.ts';
import type { Action } from './types.ts';

const ctx = ctxFor(1), puzzle = ctx.puzzle;
export function transcript(hinted = false): ReplayStep[] {
  const steps: ReplayStep[] = [];
  puzzle.groups.forEach((g, i) => {
    if (i < 3) steps.push({ kind: 'link', cards: g.cards });
    if (hinted && i === 0) steps.push({ kind: 'hint' });
    steps.push({ kind: 'guess', word: g.answer });
    if (i < 3) steps.push({ kind: 'close' });
  });
  return steps;
}

describe('timing and replay', () => {
  it('restores hosted run identity without needing the hidden answer-bearing puzzle', () => {
    const run = startRun(puzzle, 1000);
    expect(parseRun(run, { id: puzzle.id, groups: [] }, run.fingerprint)).toEqual(run);
  });
  it('persists wall time, clamps clock rollback, freezes completion and formats hours', () => {
    const run = startRun(puzzle, 1000);
    expect(elapsedMs(null, 5000)).toBeNull(); expect(elapsedMs(run, 5000)).toBe(4000);
    expect(elapsedMs(run, 0)).toBe(0); expect(elapsedMs({ ...run, finishedAt: 62000 }, 1000000)).toBe(61000);
    expect(formatElapsed(null)).toBe('—'); expect(formatElapsed(-1)).toBe('0:00');
    expect(formatElapsed(61000)).toBe('1:01'); expect(formatElapsed(3661000)).toBe('1:01:01');
    expect(puzzleFingerprint({ ...puzzle, id: 99 })).toBe(puzzleFingerprint(puzzle));
  });
  it('records accepted events and stops the clock on the final answer', () => {
    let state = newGame(puzzle, 1), run = startRun(puzzle, 1000);
    const move = (action: Action) => {
      const result = transition(ctx, state, action);
      if (result.state !== state) run = recordMove(run, action, result.events, result.state, puzzle, 5000);
      state = result.state;
    };
    for (const step of transcript(true)) {
      if (step.kind === 'link') { for (const card of step.cards) move({ type: 'card/toggle', card }); move({ type: 'link' }); }
      if (step.kind === 'guess') { for (const letter of step.word) move({ type: 'input/type', letter }); move({ type: 'guess/submit' }); }
      if (step.kind === 'hint') move({ type: 'hint' });
      if (step.kind === 'close') move({ type: 'panel/close' });
    }
    expect(run.steps).toEqual(transcript(true)); expect(run.finishedAt).toBe(5000);
    expect(isComplete(state, puzzle)).toBe(true);
    expect(recordMove(run, { type: 'card/shuffle', seed: 1 }, [], state, puzzle, 9000)).toBe(run);
    const fresh = startRun(puzzle, 0);
    expect(recordMove(fresh, { type: 'link' }, [{ type: 'link', cards: ['BASS','HARP','VOTE'], result: 'alreadyTried' }], newGame(puzzle, 1), puzzle, 500).steps).toEqual([]);
    expect(replayRun(ctx, 1, run.steps)?.groups).toEqual(state.groups);
  });
  it('derives divisions and anonymous counts without words', () => {
    const state = replayRun(ctx, 1, transcript())!;
    expect(rankDivision(state)).toBe('unassisted');
    expect(rankDivision(replayRun(ctx, 1, transcript(true))!)).toBe('helped');
    expect(rankDivision({ ...state, groups: state.groups.map(g => ({ ...g, status: 'assisted' })) })).toBe('helped');
    const metrics = playMetrics(state, puzzle);
    expect(metrics.complete).toBe(true); expect(metrics.groups).toHaveLength(4);
    expect(metrics.groups[0]).toMatchObject({ guesses: 1, hinted: false, assisted: false, complete: true });
    expect(JSON.stringify(metrics)).not.toContain('SHARK');
    const active = replayRun(ctx, 1, [{ kind: 'link', cards: puzzle.groups[0].cards }])!;
    expect(playMetrics(active, puzzle).groups[0].complete).toBe(false);
  });
  it('rejects forged, impossible, repeated and post-completion steps', () => {
    const invalid: unknown[] = [null, {}, Array(1001).fill({ kind: 'hint' }), [null], [{ kind: 'unknown' }],
      [{ kind: 'guess', word: 'SHARK' }], [{ kind: 'close' }], [{ kind: 'hint' }],
      [{ kind: 'link', cards: ['FAKE','FAKE','FAKE'] }], [{ kind: 'link', cards: ['NOTACARD','BOGUS','FAKE'] }],
      [{ kind: 'link', cards: ['BASS','PERCH'] }], [{ kind: 'guess', word: 'shark' }],
      [{ kind: 'link', cards: ['BASS','PERCH',null] }],
      [{ kind: 'link', cards: puzzle.groups[0].cards }, { kind: 'link', cards: puzzle.groups[1].cards }],
      [{ kind: 'link', cards: puzzle.groups[0].cards }, { kind: 'guess', word: 'XXXXX' }],
      [{ kind: 'link', cards: puzzle.groups[0].cards }, { kind: 'hint' }, { kind: 'hint' }],
      [{ kind: 'link', cards: ['BASS','HARP','VOTE'] }, { kind: 'link', cards: ['VOTE','HARP','BASS'] }],
      [...transcript(), { kind: 'close' }]];
    for (const steps of invalid) expect(replayRun(ctx, 1, steps)).toBeNull();
    expect(replayRun(ctx, 1, [{ kind: 'link', cards: ['BASS','HARP','VOTE'] }])?.attempts[0].correct).toBe(false);
  });
  it('rejects malformed persisted metadata', () => {
    const run = startRun(puzzle, 1000);
    expect(parseRun(run, puzzle)).toEqual(run);
    expect(parseRun({ ...run, token: 'a'.repeat(64), finishedAt: 2000, steps: transcript() }, puzzle)).not.toBeNull();
    const invalid: unknown[] = [null, 2, { ...run, fingerprint: 'no' }, { ...run, startedAt: NaN }, { ...run, startedAt: -1 },
      { ...run, finishedAt: NaN }, { ...run, finishedAt: 10 }, { ...run, steps: null }, { ...run, steps: Array(1001).fill({ kind: 'hint' }) },
      { ...run, token: 2 }, { ...run, token: 'no' }, { ...run, steps: [{ kind: 'guess', word: 3 }] }, { ...run, steps: [{ kind: 'link', cards: 'BASS' }] }];
    for (const input of invalid) expect(parseRun(input, puzzle)).toBeNull();
    expect(parseRun({ ...run, steps: [{ kind: 'close' }, { kind: 'hint' }, { kind: 'link', cards: ['BASS','PERCH','SOLE'] }] }, puzzle)).not.toBeNull();
  });
});
