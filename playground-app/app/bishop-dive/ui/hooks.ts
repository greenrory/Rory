'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/** How long the camera takes to glide a given number of metres. */
export function descentMs(metres: number): number {
  return Math.round(Math.min(2600, Math.max(700, 700 + metres * 1.6)));
}

/**
 * Sizes the app to the visual viewport, so the prompt and answer field stay above an open
 * on-screen keyboard.
 */
export function useViewportVars(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = ref.current;
    const viewport = window.visualViewport;
    if (!element || !viewport) return;
    const update = () => {
      // Only follow the visual viewport for the on-screen keyboard. While the page is
      // pinch-zoomed, keep the layout still and let the browser pan around it.
      if (Math.abs(viewport.scale - 1) > 0.01) {
        element.style.removeProperty('--vv-height');
        element.style.removeProperty('--vv-top');
        return;
      }
      element.style.setProperty('--vv-height', `${Math.round(viewport.height)}px`);
      element.style.setProperty('--vv-top', `${Math.round(viewport.offsetTop)}px`);
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [ref]);
}

/**
 * Counts a number up (or down) to its target in step with the camera. `metresPerUnit`
 * converts the value to metres so score and depth finish together.
 */
export function useCountUp(value: number, reducedMotion: boolean, metresPerUnit = 1): number {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value);

  useEffect(() => {
    const from = shownRef.current;
    if (from === value) return;
    if (reducedMotion) {
      shownRef.current = value;
      const frame = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame);
    }
    const duration = descentMs(Math.abs(value - from) * metresPerUnit);
    const start = performance.now();
    let frame = 0;
    const step = (time: number) => {
      const progress = Math.min(1, (time - start) / duration);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      const next = Math.round(from + (value - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reducedMotion, metresPerUnit]);

  return shown;
}
