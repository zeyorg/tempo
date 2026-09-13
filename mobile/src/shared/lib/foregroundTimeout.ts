import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * Like setTimeout, but only counts foreground time. If the app backgrounds
 * before `delayMs` elapses, the in-flight timer is cancelled and a fresh
 * `delayMs` window starts from the next foreground return -- background time
 * is never silently credited toward the delay.
 *
 * For an auto-advancing celebration/reward screen, this is the difference
 * between "the user always gets the full intended view of what they earned"
 * and "backgrounding at the wrong moment silently consumes the whole
 * sequence" (F-085).
 */
export function useForegroundTimeout(callback: () => void, delayMs: number, active: boolean): void {
  const callbackRef = useRef(callback);
  useEffect(() => { callbackRef.current = callback; }, [callback]);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const start = () => {
      if (AppState.currentState !== 'active') return;
      timer = setTimeout(() => callbackRef.current(), delayMs);
    };
    const stop = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
    start();
    const sub = AppState.addEventListener('change', next => {
      stop();
      if (next === 'active') start();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [delayMs, active]);
}
