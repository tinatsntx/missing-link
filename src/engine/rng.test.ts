import { describe, expect, it } from 'vitest';
import { hashString, mulberry32, seededShuffle, seededShuffleChanged, shuffleWith } from './rng.ts';

describe('mulberry32', () => {
  it('is deterministic for a seed and stays in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('gives different streams for different seeds', () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe('hashString', () => {
  it('is stable and spreads nearby keys', () => {
    expect(hashString('missing-link#1')).toBe(hashString('missing-link#1'));
    expect(hashString('missing-link#1')).not.toBe(hashString('missing-link#2'));
    expect(hashString('')).toBe(0x811c9dc5);
  });
});

describe('seeded shuffle', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];

  it('returns the same order for the same seed (determinism)', () => {
    expect(seededShuffle(items, 7)).toEqual(seededShuffle(items, 7));
    expect(seededShuffle(items, 123456)).toEqual(seededShuffle(items, 123456));
  });

  it('is a permutation and does not mutate the input', () => {
    const copy = items.slice();
    const out = seededShuffle(items, 99);
    expect(items).toEqual(copy);
    expect([...out].sort()).toEqual(copy);
  });

  it('gives different orders for different seeds', () => {
    const orders = new Set(Array.from({ length: 20 }, (_, s) => seededShuffle(items, s).join('')));
    expect(orders.size).toBeGreaterThan(15);
  });

  it('shuffleWith uses the supplied random source', () => {
    // random() = 0 always swaps i with 0: a fixed, checkable rotation pattern.
    expect(shuffleWith([1, 2, 3, 4], () => 0)).toEqual([2, 3, 4, 1]);
    expect(shuffleWith([], () => 0)).toEqual([]);
  });

  it('seededShuffleChanged never returns the original order', () => {
    for (let seed = 0; seed < 200; seed++) {
      const two = seededShuffleChanged(['X', 'Y'], seed);
      expect(two).toEqual(['Y', 'X']);
      const many = seededShuffleChanged(items, seed);
      expect(many.join('')).not.toBe(items.join(''));
    }
  });

  it('seededShuffleChanged leaves single-valued arrays alone', () => {
    expect(seededShuffleChanged(['A'], 3)).toEqual(['A']);
    expect(seededShuffleChanged(['A', 'A'], 3)).toEqual(['A', 'A']);
    expect(seededShuffleChanged([], 3)).toEqual([]);
  });
});
