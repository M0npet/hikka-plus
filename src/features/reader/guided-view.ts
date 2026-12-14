/*
 * «Камера по панелях» (посторінковий режим манґи): читалка сама наближає панель за панеллю в порядку читання;
 * клік, тап, свайп, стрілки — наступна/попередня панель, після останньої — наступна сторінка.
 * Панелі шукає фон (guided-bg.ts → panels.ts), тут — лише стан камери. Наступну сторінку аналізуємо заздалегідь,
 * коли браузер вільний (requestIdleCallback), — перехід без очікування. Панелей немає (не знайшлися, сайт без
 * дозволу, ще рахуються) — сторінка цілком, гортання як звичайно.
 */
import { browser } from '#imports';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PanelsRequest, PanelsResponse } from './guided-bg';
import type { Panel } from './panels';

/** Панелі за адресою сторінки (у межах відкритої сторінки hikka.io). */
const known = new Map<string, Panel[] | null>();
const asking = new Map<string, Promise<PanelsResponse>>();

function ask(url: string, rtl: boolean): Promise<PanelsResponse> {
  const key = `${rtl ? 1 : 0}${url}`;
  const hit = known.get(key);
  if (hit !== undefined) return Promise.resolve({ p: hit });
  let p = asking.get(key);
  if (!p) {
    const msg: PanelsRequest = { type: 'hp-panels', url, rtl };
    p = (browser.runtime.sendMessage(msg) as Promise<PanelsResponse | undefined>)
      .then((r) => r ?? { p: null })
      .catch(() => ({ p: null }) as PanelsResponse)
      .then((r) => {
        asking.delete(key);
        if ('p' in r) known.set(key, r.p);
        return r;
      });
    asking.set(key, p);
  }
  return p;
}

const idle = (f: () => void) =>
  typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 300);

/** Попросити налаштування дати дозвіл на сайт картинок (content script сам дозвіл не попросить). */
export const openGuidedPermission = () => void browser.runtime.sendMessage({ type: 'hp-guided-perm' });

export function useGuidedView({
  on,
  url,
  nextUrl,
  rtl,
}: {
  on: boolean;
  url?: string;
  nextUrl?: string;
  rtl: boolean;
}) {
  const [state, setState] = useState<{ url: string; panels: Panel[] | null; i: number } | null>(null);
  const [need, setNeed] = useState<string | null>(null);
  // Назад з першої панелі — на попередній сторінці починаємо з останньої.
  const fromEndRef = useRef(false);

  useEffect(() => {
    if (!on || !url) return setState(null);
    let alive = true;
    const fromEnd = fromEndRef.current;
    fromEndRef.current = false;
    setState({ url, panels: null, i: 0 });
    void ask(url, rtl).then((r) => {
      if (!alive) return;
      setNeed('need' in r ? r.need : null);
      const panels = 'p' in r ? r.p : null;
      setState({ url, panels, i: fromEnd && panels ? panels.length - 1 : 0 });
    });
    return () => {
      alive = false;
    };
  }, [on, url, rtl]);

  useEffect(() => {
    if (!on || !nextUrl) return;
    const id = idle(() => void ask(nextUrl, rtl));
    return () => (typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id as number) : clearTimeout(id));
  }, [on, nextUrl, rtl]);

  // Стан — і в ref: крок стабільний, тож слухач клавіш читалки не перепідписується на кожну панель.
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Крок камери; false — панелей далі немає, гортати сторінку. */
  const step = useCallback(
    (dir: -1 | 1): boolean => {
      const s = stateRef.current;
      if (!on || !s?.panels) {
        if (on && dir === -1) fromEndRef.current = true;
        return false;
      }
      const i = s.i + dir;
      if (i < 0 || i >= s.panels.length) {
        fromEndRef.current = dir === -1;
        return false;
      }
      const nextState = { ...s, i };
      stateRef.current = nextState;
      setState(nextState);
      return true;
    },
    [on],
  );

  const live = on && state && state.url === url && state.panels ? state : null;
  const cam = live?.panels?.[live.i] ?? null;
  return { cam, step, need: on ? need : null, index: cam && live ? live.i : -1, count: live?.panels?.length ?? 0 };
}
