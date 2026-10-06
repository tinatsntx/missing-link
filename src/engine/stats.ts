/**
 * Local player stats. Results are keyed by puzzle number, so the derived
 * numbers (played, streaks) can always be recomputed and never double count.
 */
export interface Stats {
  v: 1;
  /** Puzzle number → whether it was completed without any assisted group. */
  results: Record<string, { clean: boolean }>;
}

export interface StatsSummary {
  played: number;
  /** Completed without any assisted group (hints are allowed). */
  cleanCompletions: number;
  currentStreak: number;
  maxStreak: number;
}

export function emptyStats(): Stats {
  return { v: 1, results: {} };
}

/** Accept stored stats if they look right; otherwise start empty. */
export function parseStats(raw: unknown): Stats {
  if (typeof raw !== 'object' || raw === null) return emptyStats();
  const { v, results } = raw as { v?: unknown; results?: unknown };
  if (v !== 1 || typeof results !== 'object' || results === null || Array.isArray(results)) {
    return emptyStats();
  }
  const clean: Stats['results'] = {};
  for (const [key, value] of Object.entries(results as Record<string, unknown>)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    if (typeof value !== 'object' || value === null) continue;
    clean[key] = { clean: (value as { clean?: unknown }).clean === true };
  }
  return { v: 1, results: clean };
}

/** Record a completed puzzle. Only the first completion of a number counts. */
export function recordResult(stats: Stats, number: number, clean: boolean): Stats {
  const key = String(number);
  if (stats.results[key]) return stats;
  return { v: 1, results: { ...stats.results, [key]: { clean } } };
}

export function hasResult(stats: Stats, number: number): boolean {
  return Boolean(stats.results[String(number)]);
}

/**
 * The streak counts consecutive puzzle days completed. It stays alive through
 * today if yesterday was completed, and drops to 0 once a day is missed.
 */
export function summarizeStats(stats: Stats, todayNumber: number): StatsSummary {
  const numbers = Object.keys(stats.results).map(Number);
  const done = new Set(numbers);

  const runEndingAt = (n: number): number => {
    let run = 0;
    while (done.has(n - run)) run++;
    return run;
  };

  let currentStreak = 0;
  if (done.has(todayNumber)) currentStreak = runEndingAt(todayNumber);
  else if (done.has(todayNumber - 1)) currentStreak = runEndingAt(todayNumber - 1);

  let maxStreak = 0;
  for (const n of numbers) {
    if (!done.has(n + 1)) maxStreak = Math.max(maxStreak, runEndingAt(n));
  }

  return {
    played: numbers.length,
    cleanCompletions: Object.values(stats.results).filter((r) => r.clean).length,
    currentStreak,
    maxStreak,
  };
}
