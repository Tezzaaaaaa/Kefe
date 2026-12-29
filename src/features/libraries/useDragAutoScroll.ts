import * as React from 'react';

/** Fast, frame-rate-independent auto-scroll for the app's actual scroll container. */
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
    const scroller = document.getElementById('main') as HTMLElement | null;
    if (y !== null && scroller) {
      const rect = scroller.getBoundingClientRect();
      const edgeSize = Math.min(180, rect.height * 0.24);
      const topDistance = Math.max(0, edgeSize - (y - rect.top));
      const bottomDistance = Math.max(0, (y - rect.top) - (rect.height - edgeSize));
      const direction = topDistance > 0 ? -1 : bottomDistance > 0 ? 1 : 0;
      const penetration = Math.max(topDistance, bottomDistance) / edgeSize;
      const maxSpeed = 2400;
      const speed = direction * maxSpeed * Math.pow(Math.min(1, penetration), 2);
      const elapsed = previousTime.current ? Math.min(32, time - previousTime.current) : 16;
      if (speed !== 0) scroller.scrollTop += speed * elapsed / 1000;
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
