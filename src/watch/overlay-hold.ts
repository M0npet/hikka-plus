/**
 * Панелі поверх плеєра: коли їх показувати й як не дати самому плеєру сховати свою панель,
 * поки миша на наших кнопках. Винесено з watch-block.tsx.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { AMBIENT_REQ } from './types';

/** Через скільки мс без руху миші ховається панель кнопок поверх плеєра (як курсор, player-frame idleCursor). */
export const TOOLS_IDLE = 2500;

/** Панель кнопок поверх плеєра: видно, поки миша рухається в плеєрі (фрейм шле {active}), і ще TOOLS_IDLE мс. */
export function useToolsIdle() {
  const [tools, setTools] = useState(false);
  const toolsT = useRef(0);
  const toolsHover = useRef(false);
  const wakeTools = (on: boolean) => {
    // Миша вийшла з плеєра — не ховаємо одразу (інакше меню різко зникає й з'являється): часто це
    // перехід на нашу ж панель, а прихована панель (pointer-events: none) не ловить мишу — вона знову в плеєрі → {active: 1}
    // → панель видно → … Ховаємо, як і без руху, через TOOLS_IDLE після останньої активності.
    if (!on) return;
    clearTimeout(toolsT.current);
    setTools(true);
    toolsT.current = window.setTimeout(() => !toolsHover.current && setTools(false), TOOLS_IDLE);
  };
  useEffect(() => () => clearTimeout(toolsT.current), []);
  return { tools, wakeTools, toolsHover };
}

export function usePlayerHold(frameRef: RefObject<HTMLDivElement | null>, viewRef: RefObject<HTMLDivElement | null>) {
  // Миша на наших панелях/кнопках поверх плеєра — для самого плеєра вона «вийшла», і він ховає свою панель.
  // Поки миша на нашому — раз на секунду просимо фрейм {hold}: там імітують рух миші по плеєру.
  const holdT = useRef(0);
  const holdPing = () => {
    const f = frameRef.current?.querySelector('iframe');
    if (!f?.src) return;
    try {
      f.contentWindow?.postMessage({ type: AMBIENT_REQ, hold: 1 }, new URL(f.src).origin);
    } catch {
      /* ще about:blank або фрейм прибрано */
    }
  };
  // Не за pointerenter/leave окремих панелей (миша провалювалась у проміжки між кнопками й рамку): pointerover/move на всьому
  // блоці плеєра (.hp-watch__view) — миша на будь-якому нашому елементі (рамка, проміжок, кнопка, меню) → {hold}.
  // Відпускаємо, коли фрейм каже про СПРАВЖНІЙ рух миші в самому плеєрі ({active: 1}; перехід у iframe hikka.io бачить
  // не завжди, особливо на заокруглених краях) або миша вийшла з блоку.
  const holding = useRef(false);
  const pingAt = useRef(0);
  /** Плеєр міг уже побачити mouseleave і сховати панель (на лінії в 1 px панель Fenix зникала одразу) —
   *  кажемо одразу, а не чекаємо тику: на pointerover (now) не частіше ніж раз на 100 мс, на рух — раз на 300 мс
   *  (повернення з iframe браузер часто дає лише pointermove, без pointerover). */
  const holdOn = (now = false, force = false) => {
    if (holding.current) {
      if (force || Date.now() - pingAt.current > (now ? 100 : 300)) {
        pingAt.current = Date.now();
        holdPing();
      }
      return;
    }
    holding.current = true;
    pingAt.current = Date.now();
    holdPing();
    holdT.current = window.setInterval(holdPing, 1000);
  };
  const holdOff = () => {
    holding.current = false;
    clearInterval(holdT.current);
  };
  useEffect(() => holdOff, []);
  // Миша вийшла з кадру ({active: 0}). Повернення з iframe на наш елемент браузер часто не повідомляє жодною подією
  // (ні pointerover, ні pointermove — перевірено в E2E, «лінія в 1 px»), а :hover ставить правильно —
  // дивимося, що під мишею: наш елемент у блоці плеєра → тримаємо одразу; повторно через 60 мс (:hover міг ще не оновитись).
  // Без обмеження частоти (перехід з рамки на середину панелі): Firefox шле mouseleave у кадр запізно — коли
  // миша вже йде з рамки на кнопку, а наш пінг з рамки щойно був (< 100 мс) → пропускали, і Fenix стояв схованим до тику (1 с).
  // {active: 0} фрейм шле з того ж mouseleave, після якого плеєр ховає панель, тож цей пінг завжди приходить після нього.
  const holdIfOurs = () => {
    const check = () => {
      const view = viewRef.current;
      const root = view?.getRootNode() as ShadowRoot | Document | undefined;
      if (!view || !root) return;
      const hov = root.querySelectorAll(':hover');
      const last = hov[hov.length - 1];
      if (last && last.tagName !== 'IFRAME' && view.contains(last)) holdOn(true, true);
    };
    check();
    window.setTimeout(check, 60);
  };
  return { holdOn, holdOff, holdIfOurs };
}

export function useStill(): [boolean, (t: number) => void] {
  // Відео ще не пустили або пауза — панелі видно весь час, як і панель самого плеєра. «Стоїть» = позиція не мінялася 1,5 с.
  // Без інтервалу: кожна нова позиція перезапускає таймер, тож поки відео стоїть, ніщо не прокидається.
  const tick = useRef({ t: -1, timer: 0 });
  const [still, setStill] = useState(true);
  const moved = (t: number) => {
    if (t === tick.current.t) return;
    tick.current.t = t;
    setStill(false);
    clearTimeout(tick.current.timer);
    tick.current.timer = window.setTimeout(() => setStill(true), 1500);
  };
  useEffect(() => () => clearTimeout(tick.current.timer), []);
  return [still, moved];
}
