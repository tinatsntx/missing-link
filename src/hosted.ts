import { api } from './community.ts';
import type { Profile } from './community.ts';
import { dateForPuzzleNumber, resolvePuzzle } from './engine/daily.ts';
import { isComplete, isFinished, summarize } from './engine/game.ts';
import { parseRun, puzzleFingerprint } from './engine/run.ts';
import { parseStats, recordResult } from './engine/stats.ts';
import type { Puzzle } from './engine/types.ts';
import type { PlayView } from './hosted-types.ts';
import { KEYS, storage } from './storage.ts';
import type { Boot } from './ui/boot.ts';

declare const PUZZLE_EPOCH: string;

/** Hosted startup has no import path to the private puzzle bank or dictionary. */
export async function bootHosted(search: string, now: Date): Promise<Boot> {
  const resolved = resolvePuzzle(search, now, { version: 1, epoch: PUZZLE_EPOCH, puzzles: [{ id: 1, groups: [] }] });
  const { number, reset } = resolved;
  const daily = await api<PlayView & { ranked: boolean }>(`/api/puzzle?n=${number}`);
  // Account features remain optional; an outage must not strand guest gameplay.
  const profile = await api<Profile>('/api/profile').catch(() => ({ signedIn: false }));
  let saved: unknown = reset ? null : storage.getJSON(KEYS.game(number));
  let savedRun: unknown = reset ? null : storage.getJSON(KEYS.run(number));
  let revision = 0, cloudNotice = '';
  if (profile.signedIn) {
    const cloud = await api<{ game?: unknown; run?: unknown; revision: number; updatedAt?: number }>(`/api/progress?n=${number}`);
    revision = cloud.revision;
    if (!reset && cloud.game && (cloud.updatedAt ?? 0) > Number(storage.get(KEYS.updatedAt(number)) ?? 0)) {
      saved = cloud.game; savedRun = cloud.run;
      cloudNotice = 'Your saved progress is ready on this device.';
    }
  }
  const cached = storage.getJSON(KEYS.puzzle(number)) as Puzzle | null;
  const oldFingerprint = savedRun && typeof savedRun === 'object' && 'fingerprint' in savedRun
    ? savedRun.fingerprint : saved && cached?.groups ? puzzleFingerprint(cached) : null;
  const view = saved ? await api<PlayView>('/api/play', {
    number, fingerprint: oldFingerprint ?? daily.fingerprint, game: saved,
    token: savedRun && typeof savedRun === 'object' && 'token' in savedRun ? savedRun.token : null,
  }) : daily;
  const ctx = { puzzle: view.puzzle, validWords: new Set<string>() };
  let retry: { key: string; id: string } | null = null;
  const remote: NonNullable<Boot['remote']> = {
    fingerprint: view.fingerprint, rows: view.rows, groupKeys: view.groupKeys,
    async play(state, action, token) {
      const key = JSON.stringify({ state, action, token });
      if (retry?.key !== key) retry = { key, id: crypto.randomUUID() };
      const next = await api<PlayView>('/api/play', { number, fingerprint: remote.fingerprint, game: state, action, token, moveId: retry.id });
      retry = null;
      // Keep the context identity stable for the tracker and event callbacks.
      Object.assign(ctx.puzzle, next.puzzle);
      remote.rows = next.rows;
      remote.groupKeys = next.groupKeys;
      return { state: next.state, events: next.events };
    },
  };
  let run = parseRun(savedRun, ctx.puzzle, view.fingerprint);
  if (run && run.finishedAt === null && isComplete(view.state, ctx.puzzle)) {
    run = { ...run, finishedAt: view.finishedAt ?? Date.now() };
  }
  let stats = parseStats(storage.getJSON(KEYS.stats));
  if (isFinished(view.state, ctx.puzzle)) stats = recordResult(stats, number, summarize(view.state).assisted === 0);
  // Only replace an old cache after the server successfully validates its progress.
  // Keep game/run/stat keys, timestamps and session tokens; remove cached solutions.
  storage.remove(KEYS.puzzle(number));
  storage.setJSON(KEYS.game(number), view.state);
  storage.setJSON(KEYS.run(number), run);
  storage.setJSON(KEYS.stats, stats);
  if (reset) {
    storage.remove(KEYS.updatedAt(number));
    const url = new URL(window.location.href);
    url.searchParams.delete('reset');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }
  return {
    number, todayNumber: resolved.todayNumber, epoch: PUZZLE_EPOCH,
    date: dateForPuzzleNumber(number, PUZZLE_EPOCH), ctx, state: view.state, stats,
    seenHelp: storage.get(KEYS.seenHelp) === '1', highContrast: storage.get(KEYS.highContrast) === '1',
    run, hosted: true, ranked: daily.ranked && number === resolved.todayNumber && view.fingerprint === daily.fingerprint,
    profile: profile as Profile, revision, cloudNotice, reset, remote,
  };
}
