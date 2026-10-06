/**
 * Safe localStorage wrapper (SPEC §4.3).
 *
 * Every access is wrapped in try/catch: localStorage can be missing, can throw
 * on access (sandboxed frames, some private modes) and can throw on write
 * (quota). When it fails, values live in an in-memory map for the rest of the
 * session, so the game keeps working, just without persistence.
 */

export const KEY_PREFIX = 'missing-link:v1:';
export const KEYS = {
  game: (number: number) => `${KEY_PREFIX}game:${number}`,
  stats: `${KEY_PREFIX}stats`,
  seenHelp: `${KEY_PREFIX}seen-help`,
  highContrast: `${KEY_PREFIX}high-contrast`,
  run: (number: number) => `${KEY_PREFIX}run:${number}`,
  puzzle: (number: number) => `${KEY_PREFIX}puzzle:${number}`,
  updatedAt: (number: number) => `${KEY_PREFIX}updated:${number}`,
  consent: `${KEY_PREFIX}play-statistics`,
} as const;

/** The subset of the Web Storage API we rely on. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SafeStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
  getJSON(key: string): unknown;
  setJSON(key: string, value: unknown): void;
  /** False once the backing store has failed; data then lives only in memory. */
  readonly persistent: boolean;
}

/**
 * Create a wrapper around `resolveBackend()`. The resolver itself may throw
 * (reading `window.localStorage` does in some sandboxes) or return null.
 */
export function createStorage(resolveBackend: () => StorageLike | null | undefined): SafeStorage {
  const memory = new Map<string, string>();
  let backend: StorageLike | null = null;
  let persistent = true;

  try {
    backend = resolveBackend() ?? null;
  } catch {
    backend = null;
  }
  if (!backend) persistent = false;

  const fail = () => {
    persistent = false;
  };

  const storage: SafeStorage = {
    get(key) {
      const cached = memory.get(key);
      if (cached !== undefined) return cached;
      if (!backend || !persistent) return null;
      try {
        return backend.getItem(key);
      } catch {
        fail();
        return null;
      }
    },
    set(key, value) {
      // Always keep the latest value in memory so reads stay consistent even
      // if a later write fails.
      memory.set(key, value);
      if (!backend || !persistent) return;
      try {
        backend.setItem(key, value);
      } catch {
        fail();
      }
    },
    remove(key) {
      memory.delete(key);
      if (!backend || !persistent) return;
      try {
        backend.removeItem(key);
      } catch {
        fail();
      }
    },
    getJSON(key) {
      const text = storage.get(key);
      if (text === null) return null;
      try {
        return JSON.parse(text) as unknown;
      } catch {
        return null;
      }
    },
    setJSON(key, value) {
      let text: string;
      try {
        text = JSON.stringify(value);
      } catch {
        return;
      }
      storage.set(key, text);
    },
    get persistent() {
      return persistent;
    },
  };
  return storage;
}

/** Finds `window.localStorage`. Reading the property itself can throw. */
export function browserLocalStorage(): StorageLike | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

/** The app-wide instance, backed by `window.localStorage` when it works. */
export const storage: SafeStorage = createStorage(browserLocalStorage);
