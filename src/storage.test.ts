import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserLocalStorage, createStorage, KEYS, storage } from './storage.ts';
import type { StorageLike } from './storage.ts';

class MapStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

const throwing: StorageLike = {
  getItem() {
    throw new DOMException('denied', 'SecurityError');
  },
  setItem() {
    throw new DOMException('denied', 'SecurityError');
  },
  removeItem() {
    throw new DOMException('denied', 'SecurityError');
  },
};

describe('storage keys', () => {
  it('uses the versioned key names from the spec', () => {
    expect(KEYS.game(1)).toBe('missing-link:v1:game:1');
    expect(KEYS.stats).toBe('missing-link:v1:stats');
    expect(KEYS.seenHelp).toBe('missing-link:v1:seen-help');
    expect(KEYS.run(3)).toBe('missing-link:v1:run:3');
    expect(KEYS.puzzle(3)).toBe('missing-link:v1:puzzle:3');
    expect(KEYS.updatedAt(3)).toBe('missing-link:v1:updated:3');
  });
});

describe('createStorage', () => {
  it('reads and writes through to a working backend', () => {
    const backend = new MapStorage();
    const s = createStorage(() => backend);
    s.set('a', '1');
    expect(backend.getItem('a')).toBe('1');
    expect(s.get('a')).toBe('1');
    backend.setItem('b', '2');
    expect(s.get('b')).toBe('2');
    s.remove('a');
    expect(s.get('a')).toBeNull();
    expect(backend.getItem('a')).toBeNull();
    expect(s.persistent).toBe(true);
  });

  it('falls back to memory when every call throws', () => {
    const s = createStorage(() => throwing);
    expect(s.get('missing')).toBeNull();
    s.set('k', 'v');
    expect(s.get('k')).toBe('v');
    s.remove('k');
    expect(s.get('k')).toBeNull();
    expect(s.persistent).toBe(false);
  });

  it('falls back to memory when merely touching localStorage throws', () => {
    const s = createStorage(() => {
      throw new DOMException('sandboxed', 'SecurityError');
    });
    expect(s.persistent).toBe(false);
    s.setJSON('game', { a: 1 });
    expect(s.getJSON('game')).toEqual({ a: 1 });
  });

  it('falls back to memory when there is no localStorage at all', () => {
    const s = createStorage(() => null);
    s.set('x', 'y');
    expect(s.get('x')).toBe('y');
    expect(s.persistent).toBe(false);
  });

  it('keeps working in memory after a quota error mid-session', () => {
    const backend = new MapStorage();
    let full = false;
    const flaky: StorageLike = {
      getItem: (k) => backend.getItem(k),
      setItem: (k, v) => {
        if (full) throw new DOMException('full', 'QuotaExceededError');
        backend.setItem(k, v);
      },
      removeItem: (k) => backend.removeItem(k),
    };
    const s = createStorage(() => flaky);
    s.set('a', '1');
    full = true;
    s.set('a', '2');
    expect(s.persistent).toBe(false);
    expect(s.get('a')).toBe('2'); // the newest value, from memory
    expect(s.get('never-written')).toBeNull();
    s.remove('a');
    expect(s.get('a')).toBeNull();
  });

  it('treats a throwing read as a failure', () => {
    const s = createStorage(() => ({ ...new MapStorage(), getItem: throwing.getItem, setItem() {}, removeItem() {} }));
    expect(s.get('x')).toBeNull();
    expect(s.persistent).toBe(false);
  });

  it('treats a throwing remove as a failure', () => {
    const backend = new MapStorage();
    const s = createStorage(() => ({
      getItem: (k: string) => backend.getItem(k),
      setItem: (k: string, v: string) => backend.setItem(k, v),
      removeItem: throwing.removeItem,
    }));
    s.remove('x');
    expect(s.persistent).toBe(false);
  });

  it('returns null for corrupt JSON and skips unserialisable values', () => {
    const backend = new MapStorage();
    backend.setItem('bad', '{not json');
    const s = createStorage(() => backend);
    expect(s.getJSON('bad')).toBeNull();
    expect(s.getJSON('absent')).toBeNull();
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    s.setJSON('cyclic', cyclic);
    expect(s.get('cyclic')).toBeNull();
  });
});

describe('browserLocalStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns null outside a browser', () => {
    expect(browserLocalStorage()).toBeNull();
  });

  it('returns window.localStorage, and a throwing getter makes storage memory-only', () => {
    const backend = new MapStorage();
    vi.stubGlobal('window', { localStorage: backend });
    expect(browserLocalStorage()).toBe(backend);
    vi.stubGlobal('window', {
      get localStorage(): StorageLike {
        throw new DOMException('sandboxed', 'SecurityError');
      },
    });
    const s = createStorage(browserLocalStorage);
    expect(s.persistent).toBe(false);
    s.set('k', 'v');
    expect(s.get('k')).toBe('v');
  });
});

describe('default instance', () => {
  it('runs without window (Node) using memory only', () => {
    storage.set('missing-link:v1:test', 'ok');
    expect(storage.get('missing-link:v1:test')).toBe('ok');
    expect(storage.persistent).toBe(false);
  });
});
