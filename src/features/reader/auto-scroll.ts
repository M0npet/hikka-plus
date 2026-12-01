/** Автопрокрутка стрічки (з reader.tsx). */
import { useEffect, type RefObject } from 'react';

/** Плавно, з урахуванням дробових пікселів; палець на екрані (holdRef) — пауза. Дійшли до кінця — пауза й панелі,
 *  крім випадку, коли наступний розділ стрічки ще вантажиться (waitMore). */
export function useAutoScroll({
  on,
  speed,
  scrollRef,
  holdRef,
  waitMore,
  setAuto,
  setBarsHidden,
}: {
  on: boolean;
  /** Пікселів за секунду. */
  speed: number;
  scrollRef: RefObject<HTMLElement | null>;
  holdRef: RefObject<boolean>;
  waitMore: boolean;
  setAuto: (a: 'pause') => void;
  setBarsHidden: (v: boolean) => void;
}) {
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const el = scrollRef.current;
      if (el && !holdRef.current) {
        acc += speed * dt;
        const d = Math.floor(acc);
        if (d >= 1) {
          acc -= d;
          el.scrollTop += d;
        }
        const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
        if (atEnd && !waitMore) {
          setAuto('pause');
          setBarsHidden(false);
        }
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, speed, waitMore, scrollRef, holdRef, setAuto, setBarsHidden]);
}
