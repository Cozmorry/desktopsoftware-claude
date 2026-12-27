import { useEffect, useRef, useState } from 'react';

/** Below this many points a gauge simply shows the new value. */
const SMALL = 3;

/**
 * Whether a gauge should glide to `value` (0-100). Readings arrive every
 * second and mostly differ a little; gliding each time would keep the window
 * painting without a pause, for a movement nobody sees.
 */
export function useGlide(value: number): boolean {
  const last = useRef(value);
  const far = Math.abs(value - last.current) >= SMALL;
  useEffect(() => {
    last.current = value;
  }, [value]);
  return far;
}

/** False for the first frame, so that a gauge can fill up when it appears. */
export function useShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return shown;
}

const REST_AFTER_MS = 20_000;

/**
 * Marks <html> with `data-rest` while nobody uses the window: another one is
 * in front, or nothing was touched for a while. The background holds still
 * then (animations.css).
 */
export function useRest(): void {
  useEffect(() => {
    const root = document.documentElement;
    let timer: number | undefined;
    const rest = () => root.setAttribute('data-rest', '');
    const wake = () => {
      root.removeAttribute('data-rest');
      window.clearTimeout(timer);
      timer = window.setTimeout(rest, REST_AFTER_MS);
    };
    const touched = () => document.hasFocus() && wake();
    const sleep = () => {
      window.clearTimeout(timer);
      rest();
    };
    if (document.hasFocus()) wake();
    else rest();
    const events = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;
    events.forEach((name) => window.addEventListener(name, touched, { passive: true }));
    window.addEventListener('focus', wake);
    window.addEventListener('blur', sleep);
    return () => {
      window.clearTimeout(timer);
      root.removeAttribute('data-rest');
      events.forEach((name) => window.removeEventListener(name, touched));
      window.removeEventListener('focus', wake);
      window.removeEventListener('blur', sleep);
    };
  }, []);
}
