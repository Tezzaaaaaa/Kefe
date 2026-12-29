import * as React from 'react';

/**
 * Aggressive, frame-rate-independent viewport scrolling for native HTML drag operations.
 * The quadratic edge curve gives precise control in the centre and rapid movement at the edges.
 */
export function useDragAutoScroll() {
  const active = React.useRef(false);
  const pointerY = React.useRef<number | null>(null);
  const frame = React.useRef<number | null>(null);
  const previousTime = React.useRef(0);

  const tick = React.useCallback((time: number) => {
    if (!active.current) {
      frame.current = null;
      return;
    }

    const y = pointerY.current;
    if (y !== null) {
      const edgeSize = Math.min(160, window.innerHeight * 0.2);
      const topDistance = Math.max(0, edgeSize - y);
      const bottomDistance = Math.max(0, y - (window.innerHeight - edgeSize));
      const direction = topDistance > 0 ? -1 : bottomDistance > 0 ? 1 : 0;
      const penetration = Math.max(topDistance, bottomDistance) / edgeSize;
      const maxSpeed = 1900;
      const speed = direction * maxSpeed * Math.pow(Math.min(1, penetration), 2);
      const elapsed = previousTime.current ? Math.min(32, time - previousTime.current) : 16;
      if (speed !== 0) window.scrollBy(0, speed * elapsed / 1000);
    }

    previousTime.current = time;
    frame.current = window.requestAnimationFrame(tick);
  }, []);

  const start = React.useCallback((clientY: number) => {
    pointerY.current = clientY;
    active.current = true;
    previousTime.current = 0;
    if (frame.current === null) frame.current = window.requestAnimationFrame(tick);
  }, [tick]);

  const update = React.useCallback((clientY: number) => {
    pointerY.current = clientY;
  }, []);

  const stop = React.useCallback(() => {
    active.current = false;
    pointerY.current = null;
    previousTime.current = 0;
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  React.useEffect(() => stop, [stop]);

  return { start, update, stop };
}
