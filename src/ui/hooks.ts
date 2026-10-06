import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { RefObject } from 'react';

/** Live result of a CSS media query (false when matchMedia is unavailable). */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false);
  return useSyncExternalStore(subscribe, get, () => false);
}

export function useReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/** setTimeout that is cleared automatically when the component unmounts. */
export function useTimers() {
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const set = timers.current;
    return () => {
      for (const id of set) window.clearTimeout(id);
      set.clear();
    };
  }, []);
  return useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
    return id;
  }, []);
}

/** Current time, ticking every `intervalMs`. */
export function useNow(intervalMs: number): Date {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const id = window.setInterval(onChange, intervalMs);
      return () => window.clearInterval(id);
    },
    [intervalMs],
  );
  // Snapshot is rounded to the interval so React sees a stable value between ticks.
  const get = () => Math.floor(Date.now() / intervalMs) * intervalMs;
  const ms = useSyncExternalStore(subscribe, get, get);
  return new Date(ms);
}

/**
 * Fit words to their cards the way printed puzzle grids do: every word gets
 * one shared base size (proportional to the card, at most `maxPx`), and only
 * words too wide for that base shrink, each just enough to fit on one line.
 * Measured rather than estimated, so wide letters (W, M) and fallback fonts
 * are handled. Re-runs when `key` changes, on resize and when fonts load.
 * The result goes in each element's `--fit-size` custom property.
 */
export function useFitText(ref: RefObject<HTMLElement | null>, selector: string, key: string, maxPx: number) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    let frame = 0;
    const PROBE = 40;
    const fit = () => {
      for (const item of root.querySelectorAll<HTMLElement>(selector)) {
        const box = item.parentElement;
        if (!box || box.clientWidth === 0) continue; // hidden: refit when shown
        const cs = getComputedStyle(box);
        const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 6;
        const base = Math.min(maxPx, box.clientWidth * 0.23);
        item.style.fontSize = `${PROBE}px`;
        item.style.width = 'max-content';
        const natural = item.getBoundingClientRect().width / PROBE;
        item.style.fontSize = '';
        item.style.width = '';
        const size = natural > 0 ? Math.min(base, avail / natural) : base;
        item.style.setProperty('--fit-size', `${Math.max(9, Math.floor(size * 4) / 4)}px`);
      }
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(root);
    const fonts = document.fonts;
    fonts?.ready.then(schedule).catch(() => {});
    fonts?.addEventListener?.('loadingdone', schedule);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      fonts?.removeEventListener?.('loadingdone', schedule);
    };
  }, [ref, selector, key, maxPx]);
}
