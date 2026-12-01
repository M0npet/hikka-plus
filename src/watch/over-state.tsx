/** Стан кнопок поверх плеєра: позиція відтворення, «Пропустити» і анімація зникання. */
import { cloneElement, useEffect, useRef, useState, type ReactElement } from 'react';
import type { Seg } from './skip-marks';
import type { MarksInfo } from './watch-root';

/** Значення, що зникає, ще ms мілісекунд лишається на екрані (анімація зникання); друге — «зараз ховається». */
export function useLeave<T>(v: T | null, ms: number): [T | null, boolean] {
  const keep = useRef<T | null>(null);
  const [, tick] = useState(0);
  if (v != null) keep.current = v;
  const on = v != null;
  useEffect(() => {
    if (on || keep.current == null) return;
    const t = window.setTimeout(() => {
      keep.current = null;
      tick((x) => x + 1);
    }, ms);
    return () => clearTimeout(t);
  }, [on, ms]);
  return [v ?? keep.current, !on && keep.current != null];
}

/** Кнопки поверх плеєра: поки ховаються — останній вигляд із класом `hp-watch__over--out`. */
export function Leaving({ ms, children }: { ms: number; children: ReactElement<{ className: string }> | null }) {
  const [view, out] = useLeave(children, ms);
  return view && out ? cloneElement(view, { className: `${view.props.className} hp-watch__over--out` }) : view;
}

/* ---------- Позиція й «Пропустити» ---------- */

export type Pos = { ep: number; t: number; d: number };
export type PosStore = { get: () => Pos | null; set: (p: Pos) => void };
export type SkipState = { kind: 'op' | 'ed'; seg: Seg };

export function createPosStore(): PosStore {
  let cur: Pos | null = null;
  return {
    get: () => cur,
    set(p) {
      cur = p;
    },
  };
}

/** Чи зараз опенінг/ендинг (до кінця шматка лишилося > 2 с) — для кнопки «Пропустити». */
export function skipAt(mk: MarksInfo | null, t: number): SkipState | null {
  for (const kind of ['op', 'ed'] as const) {
    const seg = mk?.m[kind];
    if (seg && t >= seg.s && t < seg.e - 2) return { kind, seg };
  }
  return null;
}
