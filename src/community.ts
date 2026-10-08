import { isComplete, isFinished, newGame, restoreGame, summarize } from './engine/game.ts';
import { recordResult } from './engine/stats.ts';
import { parseRun, playMetrics, puzzleFingerprint, recordMove, startRun } from './engine/run.ts';
import type { Run } from './engine/run.ts';
import type { Action, GameEvent, GameState, Puzzle } from './engine/types.ts';
import { validatePuzzleFile } from './engine/validate.ts';
import { KEYS, storage } from './storage.ts';
import type { Boot } from './ui/boot.ts';

export interface HistoryRow { number: number; elapsedMs: number; division: string; guesses: number; wrongLinks: number }
export interface Profile { signedIn: boolean; nickname?: string; history?: HistoryRow[]; personalBestMs?: number | null }
export interface LeaderRow { nickname: string; elapsedMs: number; guesses: number; wrongLinks: number; member: number }

export const ONLINE = location.protocol === 'http:' || location.protocol === 'https:';

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, input?: unknown): Promise<T> {
  if (!ONLINE) throw new Error('Online features need the published game. Your puzzle works offline.');
  const response = await fetch(path, { method: input === undefined ? 'GET' : 'POST',
    headers: input === undefined ? {} : { 'Content-Type': 'application/json' },
    ...(input === undefined ? {} : { body: JSON.stringify(input) }), signal: AbortSignal.timeout(5000) });
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Community features are available on the published game.');
  const data = await response.json() as { error?: string };
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'Online features are temporarily unavailable. Try again.');
  return data as T;
}

/** Optional hosted startup; the complete offline game never depends on these requests. */
export async function hostedBoot(initial: Boot): Promise<Boot> {
  if (!ONLINE) return initial;
  try {
    const [daily, profile] = await Promise.all([
      api<{ puzzle: Puzzle; fingerprint: string; ranked: boolean }>(`/api/puzzle?n=${initial.number}`),
      api<Profile>('/api/profile'),
    ]);
    const report = validatePuzzleFile({ version: 1, epoch: initial.epoch, puzzles: [{ ...daily.puzzle, id: 1 }] }, []);
    if (report.errors.length || daily.fingerprint !== puzzleFingerprint(daily.puzzle)) return initial;
    let puzzle = daily.puzzle;
    // A run that started offline retains its original clues when reconnecting.
    const cached = storage.getJSON(KEYS.puzzle(initial.number)) as Puzzle | null;
    if (cached && storage.get(KEYS.game(initial.number)) && initial.run && initial.run.fingerprint !== daily.fingerprint) puzzle = cached;
    const ctx = { ...initial.ctx, puzzle };
    let state = restoreGame(storage.getJSON(KEYS.game(initial.number)), ctx, initial.number) ?? newGame(puzzle, initial.number);
    let run = parseRun(storage.getJSON(KEYS.run(initial.number)), puzzle);
    let revision = 0;
    let cloudNotice = '';
    if (profile.signedIn) {
      const cloud = await api<{ game?: unknown; run?: unknown; revision: number; updatedAt?: number }>(`/api/progress?n=${initial.number}`);
      revision = cloud.revision;
      const restored = restoreGame(cloud.game, ctx, initial.number);
      const localAt = Number(storage.get(KEYS.updatedAt(initial.number)) ?? 0);
      if (restored && (cloud.updatedAt ?? 0) > localAt && !initial.reset) {
        state = restored; run = parseRun(cloud.run, puzzle);
        storage.setJSON(KEYS.game(initial.number), state);
        storage.setJSON(KEYS.run(initial.number), run);
        cloudNotice = 'Your saved progress is ready on this device.';
      }
    }
    storage.setJSON(KEYS.puzzle(initial.number), puzzle);
    const stats = isFinished(state, puzzle) ? recordResult(initial.stats, initial.number, summarize(state).assisted === 0) : initial.stats;
    storage.setJSON(KEYS.stats, stats);
    return { ...initial, ctx, state, run, stats, profile, revision, cloudNotice, hosted: true,
      ranked: daily.ranked && initial.number === initial.todayNumber && puzzleFingerprint(puzzle) === daily.fingerprint };
  } catch { return initial; }
}

interface TrackerOptions { boot: Boot; onRun: (run: Run) => void; onStatus: (message: string) => void }

/** Browser persistence/network adapter; all timing, transcripts and outcomes use engine functions. */
export class RunTracker {
  run: Run | null;
  state: GameState;
  consent: boolean;
  verifiedMs: number | null = null;
  private starting: Promise<void> | null = null;
  private finishing: Promise<void> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private cloudPending = false;
  private cloudDirty = false;
  private cloudBlocked = false;
  private telemetryQueue: Promise<unknown> = Promise.resolve();
  private revision: number;
  constructor(private options: TrackerOptions) {
    this.run = options.boot.run; this.state = options.boot.state;
    this.consent = storage.get(KEYS.consent) === '1'; this.revision = options.boot.revision;
  }
  private publish(run: Run) {
    this.run = run;
    storage.setJSON(KEYS.run(this.options.boot.number), run);
    this.options.onRun(run);
  }
  observe(action: Action, events: GameEvent[], next: GameState) {
    const { boot } = this.options;
    const firstMove = action.type === 'card/toggle' || action.type === 'link' || action.type.startsWith('input/');
    if (!this.run && firstMove && !isComplete(next, boot.ctx.puzzle)) {
      this.publish({ ...startRun(boot.ctx.puzzle, Date.now()), fingerprint: boot.remote?.fingerprint ?? puzzleFingerprint(boot.ctx.puzzle) });
      // Old/local state without a complete transcript is a practice run.
      if (boot.hosted && boot.ranked && boot.state.groups.length === 0 && boot.state.attempts.length === 0) {
        this.starting = api<{ token: string; startedAt: number }>('/api/session', { number: boot.number, fingerprint: boot.remote?.fingerprint ?? puzzleFingerprint(boot.ctx.puzzle) })
          .then(session => {
            if (this.run) this.publish({ ...this.run, token: session.token });
            this.options.onStatus('Online run started. Breaks count toward your time.');
          }).catch(() => { this.options.onStatus('Practice run: an online time could not be started.'); });
      } else if (boot.hosted && !boot.ranked) {
        this.options.onStatus('Practice run: play today’s puzzle for a ranked time.');
      }
    }
    this.state = next;
    if (this.run) this.publish(recordMove(this.run, action, events, next, boot.ctx.puzzle, Date.now()));
    storage.set(KEYS.updatedAt(boot.number), String(Date.now()));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.flush(); }, 700);
    if (this.run?.finishedAt !== null && this.run) void this.finish();
  }
  async sessionToken(): Promise<string | null> {
    await this.starting;
    return this.run?.token ?? null;
  }
  async finish(): Promise<void> {
    if (this.finishing) return this.finishing;
    this.finishing = this.finishNow().finally(() => { this.finishing = null; });
    return this.finishing;
  }
  private async finishNow() {
    await this.starting;
    if (!this.run?.token || this.run.finishedAt === null || this.verifiedMs !== null) return;
    try {
      const result = await api<{ elapsedMs: number }>('/api/finish', { token: this.run.token, steps: this.run.steps });
      this.verifiedMs = result.elapsedMs;
      this.options.onStatus('Time verified. You can post it to the leaderboard.');
      // Trigger a render with the now verified time.
      this.publish({ ...this.run });
      await this.flush();
    } catch (error) { this.options.onStatus(error instanceof Error ? error.message : 'Time could not be verified.'); }
  }
  setConsent(value: boolean) {
    this.consent = value; storage.set(KEYS.consent, value ? '1' : '0');
    if (value) void this.flush();
    else if (this.run?.token) void this.sendTelemetry(false).catch(() => {
      this.options.onStatus('Statistics sharing is off. Contribution removal will retry when online.');
    });
  }
  private sendTelemetry(consent: boolean, feedback?: string): Promise<unknown> {
    const token = this.run?.token;
    this.telemetryQueue = this.telemetryQueue.catch(() => {}).then(() => {
      if (!token || (consent && !this.consent)) return;
      return api('/api/telemetry', { token, consent, ...(consent ? {
        metrics: this.metrics(), feedback,
      } : {}) });
    });
    return this.telemetryQueue;
  }
  private metrics() {
    const metrics = playMetrics(this.state, this.options.boot.ctx.puzzle);
    const remote = this.options.boot.remote;
    if (remote) metrics.groups = metrics.groups.map((g, i) => ({ ...g, key: remote.groupKeys[this.state.groups[i].group] }));
    return metrics;
  }
  async feedback(value: string) {
    if (!this.consent || !this.run?.token) throw new Error('Enable anonymous play statistics to send feedback.');
    await this.sendTelemetry(true, value);
  }
  async flush() {
    await this.starting;
    const { boot } = this.options;
    if (this.run?.token) {
      void this.sendTelemetry(this.consent).catch(() => {});
    }
    if (!boot.profile.signedIn || this.cloudBlocked || !boot.hosted) return;
    if (this.cloudPending) { this.cloudDirty = true; return; }
    this.cloudPending = true;
    try {
      const result = await api<{ revision: number }>('/api/progress', { number: boot.number, game: this.state, run: this.run, revision: this.revision });
      this.revision = result.revision;
      this.options.onStatus('Progress saved to your account.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Cloud save unavailable. Progress is saved on this device.';
      if (message.includes('another device')) this.cloudBlocked = true;
      this.options.onStatus(message);
    } finally {
      this.cloudPending = false;
      if (this.cloudDirty) { this.cloudDirty = false; void this.flush(); }
    }
  }
  clearTimer() { clearTimeout(this.timer); }
}
