/** Панель самого плеєра: де її верх ({ui}) і коли вона показана/схована ({ctl}). */
import { AMBIENT_MSG, AMBIENT_REQ } from '@/src/watch/types';
import { PARENT, ashdiBar } from './shared';

/**
 * Де панель самого плеєра (смужка прокрутки + кнопки) — щоб наші «Пропустити»/«Наступна серія» стояли над нею, коли її
 * видно, і опускалися, коли плеєр її сховав. Міряємо лише поки hikka.io просить ({ui: true} разом
 * із {count}) — тобто поки наші кнопки на екрані; раз на 250 мс, шлемо {ui: px від низу кадру} лише при зміні.
 * Moon (Plyr) — .plyr__controls / .plyr__progress; Ashdi — смужка ashdiBar(). Fenix — ні: його свої кнопки на сталому місці.
 */
export function uiEdge() {
  const moon = location.hostname.startsWith('moonanime.');
  const ashdi = location.hostname === 'ashdi.vip';
  if (!moon && !ashdi) return;
  let on = false;
  let last = -1;
  let raf = 0;
  // Схована = сама чи хтось із предків display:none / visibility:hidden / майже прозорий (Plyr і PlayerJS ховають прозорістю).
  const shown = (el: Element) => {
    for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
      const st = getComputedStyle(e);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.2) return false;
    }
    return true;
  };
  const measure = () => {
    raf = 0;
    if (document.hidden) return; // вкладка у фоні — нікому не видно
    let top = Infinity;
    const els = moon ? document.querySelectorAll('.plyr__controls, .plyr__progress') : [anchorEl()];
    for (const e of els) {
      if (!e || !shown(e)) continue;
      const r = e.getBoundingClientRect();
      // Ashdi: блок смужки нульової висоти, доріжка 4 px над його низом, повзунок ~12 px — беремо із запасом.
      const t = ashdi ? r.bottom - 12 : r.height > 0 ? r.top : Infinity;
      if (t < top) top = t;
    }
    const px = Number.isFinite(top) && top < innerHeight ? Math.round((innerHeight - top) / 2) * 2 : 0;
    if (px === last) return;
    last = px;
    window.parent.postMessage({ type: AMBIENT_MSG, ui: px }, PARENT);
  };
  // Без опитування: міряємо, лише коли плеєр показав/сховав панель. Plyr і PlayerJS ховають її класом
  // чи style на самій панелі або її предку (прозорість, часто з CSS-переходом — тоді ще й transitionend), плюс розмір
  // кадру (повний екран). Зміни всередині панелі (смужка перегляду, час — на кожному кадрі) не будять.
  // Панель, від якої міряємо. Не знайшли (Ashdi під час реклами) — шукаємо знову не частіше ніж раз на 300 мс:
  // ashdiBar() перебирає всі pjsdiv із замірами.
  let anchor: Element | null = null;
  let lookedAt = 0;
  const anchorEl = () => {
    if (anchor?.isConnected) return anchor;
    const now = performance.now();
    if (now - lookedAt < 300) return null;
    lookedAt = now;
    return (anchor = moon ? document.querySelector('.plyr__controls') : ashdiBar());
  };
  const soon = () => {
    if (on && !raf) raf = requestAnimationFrame(measure);
  };
  const touches = (t: EventTarget | null) => {
    const a = anchorEl();
    return !a || (t instanceof Node && t.contains(a));
  };
  // Plyr (Moon) ~11 разів на секунду ставить .plyr той самий class (перевірено 2026-11-27) — такі записи без змін пропускаємо.
  const real = (r: MutationRecord) => r.oldValue !== (r.target as Element).getAttribute(r.attributeName!);
  const mo = new MutationObserver((recs) => {
    if (recs.some((r) => real(r) && touches(r.target))) soon();
  });
  const onEnd = (e: Event) => touches(e.target) && soon();
  // Панель з'являється плавно (Moon: 0,4 с, transitionend — через ~0,56 с, перевірено 2026-11-27): ще один замір через
  // 150 мс після початку переходу, коли її вже видно, — наші кнопки піднімаються разом із нею, а не з запізненням.
  let runT = 0;
  const onRun = (e: Event) => {
    if (runT || !touches(e.target)) return;
    runT = window.setTimeout(() => ((runT = 0), soon()), 150);
  };
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; count?: unknown; ui?: unknown } | null;
    if (!d || d.type !== AMBIENT_REQ || !('count' in d)) return;
    const want = !!d.ui;
    if (want) {
      last = -1; // hikka.io міг перестворити обробник — кажемо знову
      measure();
    }
    if (want === on) return;
    on = want;
    if (on) {
      mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'style'],
        attributeOldValue: true,
        subtree: true,
      });
      for (const ev of ['transitionend', 'transitioncancel', 'animationend'] as const)
        document.addEventListener(ev, onEnd, true);
      document.addEventListener('transitionrun', onRun, true);
      window.addEventListener('resize', soon);
    } else {
      mo.disconnect();
      for (const ev of ['transitionend', 'transitioncancel', 'animationend'] as const)
        document.removeEventListener(ev, onEnd, true);
      document.removeEventListener('transitionrun', onRun, true);
      clearTimeout(runT);
      runT = 0;
      window.removeEventListener('resize', soon);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
  });
}

/**
 * Панель самого плеєра показана/схована → hikka.io ({ctl: 1|0, ms, ease}) — наші панелі поверх плеєра з'являються й
 * зникають разом із нею й тим самим переходом, без свого таймера. Шлемо лише при зміні.
 * Сигнал (перевірено вживу 2026-11-30):
 *  - Moon (Plyr): клас `plyr--hide-controls` на `.plyr`; перехід `.plyr__controls` — 0,4 с ease-in-out;
 *  - Fenix: `.fenix-root` — `inactive` ховає, `show-controls` / `menu-open` / :hover показують; `.fenix-bottombar` 0,34 с;
 *  - Ashdi (PlayerJS): класів немає — JS сам анімує inline `opacity` контейнера смужки (~230 мс): росте — показує, падає — ховає.
 * Лише MutationObserver на ОДНОМУ елементі (атрибут class/style), без опитування.
 */
export function controlsSync() {
  const moon = location.hostname.startsWith('moonanime.');
  const fenix = location.hostname === 'fenixplay.xyz';
  const ashdi = location.hostname === 'ashdi.vip';
  if (!moon && !fenix && !ashdi) return;
  let sent = -1;
  let sentMs = -1;
  const timing = (sel: string | null, fallback: [number, string]): [number, string] => {
    const e = sel ? document.querySelector(sel) : null;
    if (!e) return fallback;
    const st = getComputedStyle(e);
    const ms = Math.round(parseFloat(st.transitionDuration.split(',')[0] ?? '') * 1000);
    // Перша функція часу цілком (у cubic-bezier(…) теж є коми).
    const ease = st.transitionTimingFunction.match(/^\s*[a-z-]+(\([^)]*\))?/)?.[0].trim();
    return Number.isFinite(ms) ? [ms, ease || fallback[1]] : fallback;
  };
  const send = (on: boolean) => {
    const [ms, ease] = moon
      ? timing('.plyr__controls', [400, 'ease-in-out'])
      : fenix
        ? timing('.fenix-bottombar', [340, 'cubic-bezier(.4, 0, .2, 1)'])
        : [230, 'ease-out'];
    const v = on ? 1 : 0;
    if (v === sent && ms === sentMs) return;
    sent = v;
    sentMs = ms;
    window.parent.postMessage({ type: AMBIENT_MSG, ctl: v, ms, ease }, PARENT);
  };
  // hikka.io перестворив обробник (нова серія в тому ж фреймі, {count} після ready) — кажемо стан знову.
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; count?: unknown } | null;
    if (d?.type !== AMBIENT_REQ || !('count' in d) || sent < 0) return;
    const v = sent;
    sent = -1;
    send(v === 1);
  });

  let el: HTMLElement | null = null;
  const mo = new MutationObserver(() => check());
  let prevOp = -1;
  const check = () => {
    if (!el) return;
    if (moon) return send(!el.classList.contains('plyr--hide-controls'));
    if (fenix) {
      const c = el.classList;
      return send(
        !c.contains('inactive') && (c.contains('show-controls') || c.contains('menu-open') || el.matches(':hover')),
      );
    }
    const op =
      el.style.visibility === 'hidden' || el.style.display === 'none' ? 0 : parseFloat(el.style.opacity || '1');
    if (!Number.isFinite(op)) return;
    if (prevOp < 0) send(op > 0.5);
    else if (op > prevOp) send(true);
    else if (op < prevOp) send(false);
    prevOp = op;
  };
  const attach = (e: HTMLElement | null) => {
    if (!e || e === el) return;
    el = e;
    prevOp = -1;
    mo.disconnect();
    mo.observe(e, { attributes: true, attributeFilter: [ashdi ? 'style' : 'class'] });
    check();
  };
  let lookedAt = 0;
  const find = () => {
    if (el?.isConnected) return;
    const now = performance.now();
    if (ashdi && now - lookedAt < 300) return; // ashdiBar() перебирає всі pjsdiv із замірами
    lookedAt = now;
    attach(
      moon
        ? document.querySelector<HTMLElement>('.plyr')
        : fenix
          ? document.querySelector<HTMLElement>('.fenix-root')
          : (ashdiBar()?.parentElement ?? null),
    );
  };
  find();
  // Плеєр будує себе пізніше (Ashdi — ще й після реклами): шукаємо на подіях, без таймера.
  for (const ev of ['playing', 'loadedmetadata'] as const) document.addEventListener(ev, find, true);
  document.addEventListener('pointermove', find, { passive: true, capture: true });
  // Fenix показує панель і за :hover — вхід/вихід миші класу не міняє.
  if (fenix) {
    document.addEventListener('pointerover', check, { passive: true, capture: true });
    document.documentElement.addEventListener('mouseleave', () => window.setTimeout(check));
  }
}

/* Слід сканера міток 0.5.22 (прибрано в 0.6.0): Plyr у Moon міг запам'ятати 16× ("plyr".speed) — повертаємо 1×. */
