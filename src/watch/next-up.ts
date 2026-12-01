/** «Наступна серія» і «Наступний сезон» поверх плеєра — стан і відлік (з watch-block.tsx). */
import { useRef, useState } from 'react';
import { NEXT_COUNTDOWN } from './watch-store';
import type { EdInfo } from './types';

type NextUpOpts = {
  /** Поріг зарахування поточної серії. */
  ed: EdInfo | null;
  /** Відлік і самостійний перехід (WatchPrefs.nextCountdown). */
  countdown: boolean;
  /** Чи є в команди серія після n. */
  canNext: (n: number) => boolean;
  /** n — остання серія сезону і в тайтлу є продовження. */
  isLast: (n: number) => boolean;
  go: (n: number) => void;
};

/** tick викликається з onTime плеєра, а той може тримати старе замикання — тому актуальні opts беремо з ref. */
export function useNextUp(opts: NextUpOpts) {
  const o = useRef(opts);
  o.current = opts;
  // «Наступна серія» поверх плеєра: з порогу зарахування (початок ендингу) до кінця серії.
  // left — секунд до самостійного переходу (лише з відліком; рахуємо за позицією відео — пауза зупиняє відлік).
  const [next, setNext] = useState<{ ep: number; left: number | null } | null>(null);
  // «Наступний сезон ▶» — з порогу зарахування останньої серії сезону (за Hikka), якщо в тайтлу є продовження.
  const [season, setSeason] = useState(0);
  const t0 = useRef(new Map<number, number>());
  const off = useRef(new Set<number>());
  const fired = useRef(new Set<number>());

  // Від порогу зарахування; перемотали назад нижче порогу — відлік спочатку.
  const tick = (ep: number, tt: number) => {
    const { ed: thr, countdown, canNext, isLast, go } = o.current;
    let nx: { ep: number; left: number | null } | null = null;
    if (thr && thr.ep === ep && tt >= thr.next && canNext(ep) && !off.current.has(ep)) {
      let left: number | null = null;
      if (countdown && thr.auto) {
        const start = t0.current.get(ep) ?? tt;
        t0.current.set(ep, start);
        left = Math.max(0, NEXT_COUNTDOWN - (tt - start));
        if (left === 0 && !fired.current.has(ep)) {
          fired.current.add(ep);
          setTimeout(() => go(ep + 1));
        }
      }
      nx = { ep, left };
    } else if (thr && thr.ep === ep && tt < thr.next) {
      t0.current.delete(ep);
      fired.current.delete(ep);
    }
    setNext((x) => (x?.ep === nx?.ep && x?.left === nx?.left ? x : nx));
    setSeason(thr && thr.ep === ep && tt >= thr.next && isLast(ep) ? ep : 0);
  };
  /** «×» — не перемикати, дивитися серію до кінця. */
  const dismiss = (ep: number) => {
    off.current.add(ep);
    setNext(null);
  };
  return { next, season, tick, dismiss };
}
