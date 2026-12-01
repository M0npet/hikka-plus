/** Масштаб щипком у стрічці манґи/манхви (з reader.tsx). */
import { useLayoutEffect, useRef, useState, type RefObject, type TouchEvent } from 'react';

const MAX_ZOOM = 3;

const touchDist = (e: TouchEvent) => {
  const [a, b] = [e.touches[0]!, e.touches[1]!];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
};

/** enabled — щипок працює (стрічка, не ранобе). holdRef — палець на екрані (автопрокрутка тоді на паузі). */
export function usePinchZoom(scrollRef: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const [zoom, setZoom] = useState(1);
  const holdRef = useRef(false);
  const pinchRef = useRef<{ d0: number; z0: number; cx: number; cy: number; sl: number; st: number } | null>(null);

  // Тримаємо під пальцями ту саму точку.
  useLayoutEffect(() => {
    const p = pinchRef.current;
    const el = scrollRef.current;
    if (!p || !el) return;
    const k = zoom / p.z0;
    el.scrollLeft = (p.sl + p.cx) * k - p.cx;
    el.scrollTop = (p.st + p.cy) * k - p.cy;
  }, [zoom, scrollRef]);

  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    holdRef.current = true;
    if (e.touches.length === 2 && enabled) {
      const el = e.currentTarget;
      const box = el.getBoundingClientRect();
      const [a, b] = [e.touches[0]!, e.touches[1]!];
      pinchRef.current = {
        d0: touchDist(e),
        z0: zoom,
        cx: (a.clientX + b.clientX) / 2 - box.left,
        cy: (a.clientY + b.clientY) / 2 - box.top,
        sl: el.scrollLeft,
        st: el.scrollTop,
      };
    }
  };
  const onTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const p = pinchRef.current;
    if (!p || e.touches.length !== 2) return;
    const z = Math.max(1, Math.min(MAX_ZOOM, (p.z0 * touchDist(e)) / Math.max(1, p.d0)));
    if (Math.abs(z - zoom) > 0.01) setZoom(z);
  };
  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) pinchRef.current = null;
    if (e.touches.length === 0) holdRef.current = false;
  };
  /** Подвійний тап — назад до 1×. */
  const resetZoom = () => {
    pinchRef.current = null;
    setZoom(1);
  };
  return { zoom, holdRef, resetZoom, touch: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd } };
}
