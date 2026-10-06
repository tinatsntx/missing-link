// Wheel geometry in percent of the square wheel box, so it scales with CSS.

export const TILE = 23; // tile size, % of wheel
export const RADIUS = 36.5; // centre-to-tile-centre distance, %
export const HIT = TILE * 0.42; // swipe hit radius, smaller than the tile to keep diagonals clean
export const SAMPLE_STEP = 2; // % between interpolated samples on a fast drag

export interface Point {
  x: number;
  y: number;
}

/** Centre of slot k, clockwise from 12 o'clock. */
export function slotCenter(slot: number, slots = 8): Point {
  const a = (slot / slots) * Math.PI * 2;
  return { x: 50 + RADIUS * Math.sin(a), y: 50 - RADIUS * Math.cos(a) };
}

/** Points every SAMPLE_STEP along the segment from a (exclusive) to b (inclusive). */
export function samplesBetween(a: Point, b: Point): Point[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SAMPLE_STEP));
  return Array.from({ length: steps }, (_, i) => ({
    x: a.x + ((b.x - a.x) * (i + 1)) / steps,
    y: a.y + ((b.y - a.y) * (i + 1)) / steps,
  }));
}

/** Tile id under point p, or null. `order[k]` is the tile in slot k. */
export function hitTile(p: Point, order: readonly number[]): number | null {
  for (let slot = 0; slot < order.length; slot++) {
    const c = slotCenter(slot, order.length);
    if (Math.hypot(p.x - c.x, p.y - c.y) <= HIT) return order[slot];
  }
  return null;
}
