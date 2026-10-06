import { useRef, useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import type { TileState } from '../engine/types.ts';
import { ShuffleIcon } from './icons.tsx';
import { hitTile, samplesBetween, slotCenter, TILE } from './wheelGeometry.ts';
import type { Point } from './wheelGeometry.ts';

/*
 * The 8-tile letter wheel.
 *
 * Geometry is in percent of the (square) wheel box, so it scales with CSS.
 * Slot k sits clockwise from 12 o'clock; `order[k]` is the tile id shown there.
 *
 * Input:
 * - Swipe: press a tile, drag across others. Pointer capture keeps the drag
 *   alive outside the wheel, moves are sampled along the segment so fast
 *   drags cannot skip a tile, and entering the previous tile backs up.
 *   Release submits (the reducer discards anything that is not a valid word).
 * - Tap: press and release on one tile appends it; tapping the last letter
 *   removes it.
 * - Keyboard / assistive tech: tiles are real buttons. Their click handler
 *   only runs when no pointer gesture just handled the same press.
 */

interface Gesture {
  pointerId: number;
  startTile: number;
  startWasLast: boolean;
  lastHit: number;
  moved: boolean;
  last: Point;
  rect: DOMRect;
}

export interface WheelProps {
  wheel: string;
  order: readonly number[];
  input: readonly number[];
  states: ReadonlyMap<string, TileState>;
  disabled: boolean;
  shake: number;
  shuffleCount: number;
  onPress: (tile: number) => void;
  onDrag: (tile: number) => void;
  onSwipeEnd: () => void;
  onSwipeCancel: () => void;
  onShuffle: () => void;
}

export function Wheel(props: WheelProps) {
  const { wheel, order, input, states, disabled, shake, shuffleCount } = props;
  const boxRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastPointerUp = useRef(-Infinity);
  const [pointer, setPointer] = useState<Point | null>(null);

  const slotOfTile = new Map(order.map((tile, slot) => [tile, slot]));

  const toPoint = (e: { clientX: number; clientY: number }, rect: DOMRect): Point => ({
    x: ((e.clientX - rect.left) / rect.width) * 100,
    y: ((e.clientY - rect.top) / rect.height) * 100,
  });

  const onTilePointerDown = (e: PointerEvent<HTMLButtonElement>, tile: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    // Always keep focus where it is (so physical Enter still submits) and stop
    // text selection, even for presses that start no gesture.
    e.preventDefault();
    lastPointerUp.current = e.timeStamp; // the click that follows is ours, not a keyboard press
    if (disabled || !boxRef.current) return;
    if (gesture.current) return; // a second finger never hijacks the swipe in progress
    const at = input.indexOf(tile);
    const isLast = at !== -1 && at === input.length - 1;
    if (at !== -1 && !isLast) return; // an earlier letter: not a valid start

    const rect = boxRef.current.getBoundingClientRect();
    try {
      boxRef.current.setPointerCapture(e.pointerId);
    } catch {
      // Capture is an enhancement; the drag still works inside the wheel.
    }
    gesture.current = {
      pointerId: e.pointerId,
      startTile: tile,
      startWasLast: isLast,
      lastHit: tile,
      moved: false,
      last: toPoint(e, rect),
      rect,
    };
    if (at === -1) props.onPress(tile); // show the letter immediately
    setPointer(toPoint(e, rect));
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    const p = toPoint(e, g.rect);
    for (const q of samplesBetween(g.last, p)) {
      const tile = hitTile(q, order);
      if (tile !== null && tile !== g.lastHit) {
        g.lastHit = tile;
        g.moved = true;
        props.onDrag(tile);
      }
    }
    g.last = p;
    setPointer(p);
  };

  const endGesture = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    gesture.current = null;
    lastPointerUp.current = e.timeStamp;
    setPointer(null);
    try {
      boxRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Already released.
    }
    if (g.moved) {
      if (cancelled) props.onSwipeCancel();
      else props.onSwipeEnd();
    } else if (!cancelled && g.startWasLast) {
      props.onPress(g.startTile); // tap on the last letter removes it
    }
  };

  const onTileClick = (e: MouseEvent<HTMLButtonElement>, tile: number) => {
    // detail === 0: keyboard activation. Otherwise a click within a moment of
    // a pointer press or release was already handled by the pointer code.
    if (e.detail !== 0 && e.timeStamp - lastPointerUp.current < 1500) return;
    if (!disabled) props.onPress(tile);
  };

  // Trace line through the selected tiles, plus the live segment to the pointer.
  const path = input
    .map((tile) => slotOfTile.get(tile))
    .filter((slot): slot is number => slot !== undefined)
    .map((slot) => slotCenter(slot, order.length));
  if (pointer && path.length > 0) path.push(pointer);
  const points = path.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');

  const shakeClass = shake === 0 ? '' : shake % 2 ? ' shake-a' : ' shake-b';

  return (
    <div
      ref={boxRef}
      className={`wheel${shakeClass}`}
      data-disabled={disabled || undefined}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => endGesture(e, false)}
      onPointerCancel={(e) => endGesture(e, true)}
      onLostPointerCapture={(e) => endGesture(e, false)}
    >
      <svg className="wheel-trace" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        {path.length > 1 && <polyline points={points} />}
        {path.length > 0 && <circle cx={path[0].x} cy={path[0].y} r="3" />}
      </svg>
      <div className="wheel-tiles" role="group" aria-label="Letter wheel">
        {order.map((tile, slot) => {
          const letter = wheel[tile];
          const c = slotCenter(slot, order.length);
          const state = states.get(letter) ?? 'unknown';
          const at = input.indexOf(tile);
          const stateText =
            state === 'correct'
              ? ', correct'
              : state === 'present'
                ? ', in word'
                : state === 'absent'
                  ? ', not in word'
                  : '';
          return (
            <button
              key={`${tile}-${shuffleCount}`}
              type="button"
              className="wheel-tile"
              data-tile={tile}
              data-letter={letter}
              data-state={state}
              data-used={at !== -1 || undefined}
              aria-pressed={at !== -1}
              aria-label={`${letter}${stateText}`}
              aria-disabled={disabled || undefined}
              style={{
                left: `${c.x - TILE / 2}%`,
                top: `${c.y - TILE / 2}%`,
                width: `${TILE}%`,
                height: `${TILE}%`,
                ['--i' as string]: slot,
              }}
              onPointerDown={(e) => onTilePointerDown(e, tile)}
              onClick={(e) => onTileClick(e, tile)}
            >
              <span className="wheel-letter" aria-hidden="true">
                {letter}
              </span>
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="wheel-shuffle"
        aria-label="Shuffle letters"
        title="Shuffle letters"
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) props.onShuffle();
        }}
      >
        <ShuffleIcon />
      </button>
    </div>
  );
}
