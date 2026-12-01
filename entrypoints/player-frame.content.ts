/*
 * Лише всередині НАШОГО iframe плеєра (name="hikka-plus", див. PlayerFrame у src/watch/watch-block.tsx).
 *
 * Підсвітка навколо плеєра (MK 2026-11-23, 14:48, як Ambient mode на YouTube): раз на ~0.2 с зменшуємо поточний кадр
 * відео до 32×18 і шлемо пікселі (рядок RGB) на hikka.io — там їх розмивають за рамкою. Лише ЧИТАЄМО кадр, плеєр не чіпаємо.
 * Працює, лише коли hikka.io попросив (вимикач «Підсвітка» в налаштуваннях плеєра). Якщо кадр відео прочитати не можна
 * (чужий сервер без CORS, напр. реклама перед серією в Ashdi) — це відео пропускаємо й кажемо {off}, доки не з'явиться
 * читабельне (раніше вимикались назавжди — через рекламу в Ashdi підсвітки не було взагалі).
 *
 * Для Moon ще кажемо, який вигляд панелі вибрано в самому плеєрі ({bar}) — рамка під «Під кадром» вища.
 *
 * Перемотка ({seek}) — лише коли користувач натиснув «Пропустити» чи смужку міток.
 *
 * Fenix: мітки OP/ED він шле лише сайту AniHub, а на смужці прокрутки малює їх завжди (.fenix-marker-intro/-ending,
 * left/width у % від тривалості; вже з урахуванням вибраної озвучки). Читаємо їх звідти й шлемо {marks} — без запитів,
 * лише MutationObserver на смужці (MK 2026-11-25: «у Fenix правильные таймкоды»).
 *
 * Поріг зарахування серії (MK 2026-11-26): hikka.io шле {count: сек} — малюємо свою риску на смужці прокрутки
 * Moon (Plyr, .plyr__progress), Ashdi і Fenix (.fenix-progress-bar) — і на переглянутій серії; не шле, коли поріг = мітка ендингу самого плеєра (MK 17:13).
 * Там же — відрізки OP/ED з AniSkip, коли в плеєра своїх міток немає ({segs}, MK 17:15). Лише додаємо свій елемент hp-count (pointer-events: none), решту плеєра не чіпаємо.
 * Ashdi (PlayerJS): класів немає, смужку шукаємо за будовою (`ashdiBar`, перевірено 2026-11-26 на ashdi.vip/vod/104218).
 *
 * Навантаження (0.6.0, MK 22:37): кадр — 5 разів на секунду (було 10) і без willReadFrequently — інакше браузер
 * тримає canvas у пам'яті процесора й щоразу копіює з відеокарти весь кадр 1080p; так масштабує відеокарта,
 * а читаємо лише 32×18. Плеєр поза екраном — hikka.io просить {on:false}. Відбитки кадрів і сканер міток прибрано.
 *
 * Раніше тут були обхід стилю Hikka Features (0.5.2–0.5.4; вони виправили в 3.1.22) і замір панелі Moon,
 * щоб рамка ставала вищою (0.5.4–0.5.5) — замір розгойдував розкладку Moon у вузькому блоці (панель блимала), прибрано.
 */
import { AMBIENT_MSG, AMBIENT_REQ } from '@/src/watch/types';

const FRAME_NAME = 'hikka-plus';
const PARENT = 'https://hikka.io';
const W = 32;
const H = 18;

export default defineContentScript({
  matches: [
    'https://ashdi.vip/vod/*',
    'https://moonanime.art/iframe/*',
    'https://moonanime.net/iframe/*',
    'https://fenixplay.xyz/*',
  ],
  allFrames: true,
  runAt: 'document_idle',
  main() {
    if (window.parent === window) return;
    if (window.name !== FRAME_NAME) return;
    fixPlyrSpeed();
    ambient();
    idleCursor();
    if (location.hostname === 'fenixplay.xyz') fenixMarks();
    countMark();
    uiEdge();
    controlsSync();
    hotkeys();
    activity();
    holdControls();
    // Плеєр міг уже стартувати з 16× зі сховища (слід сканера 0.5.22) — перші 15 с повертаємо 1×. Подія ratechange
    // (не спливає — ловимо на document у фазі захоплення), без таймера.
    const fix = (e: Event) => {
      const v = e.target;
      if (v instanceof HTMLVideoElement && v.playbackRate > 4) v.playbackRate = 1;
    };
    document.addEventListener('ratechange', fix, true);
    for (const v of document.querySelectorAll('video')) if (v.playbackRate > 4) v.playbackRate = 1;
    window.setTimeout(() => document.removeEventListener('ratechange', fix, true), 15000);
  },
});

function ambient() {
  let on = false;
  let timer = 0;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const send = (m: Record<string, unknown>) => window.parent.postMessage({ type: AMBIENT_MSG, ...m }, PARENT);

  // Відео, кадр якого браузер читати не дає (чужий сервер без CORS). У Ashdi це реклама перед серією (перевірено
  // 2026-11-25): саме відео серії (blob) читається. Тому пропускаємо лише такі відео, а не вимикаємось назавжди.
  const tainted = new WeakSet<HTMLVideoElement>();
  const pick = (): HTMLVideoElement | null => {
    let best: HTMLVideoElement | null = null;
    let area = 0;
    for (const v of document.querySelectorAll('video')) {
      if (v.readyState < 2 || !v.videoWidth || tainted.has(v)) continue;
      const r = v.getBoundingClientRect();
      if (r.width * r.height > area) {
        best = v;
        area = r.width * r.height;
      }
    }
    return best;
  };

  let lastT = -1;
  let logged = false;
  // Аніме часто тримає кадр (статика, 12 к/с): ~60 % сусідніх кадрів майже однакові (замір 2026-11-25, Fenix).
  // Після зміни шлемо ще SAME_SEND повторів (hikka.io змішує кадри з прозорістю 0.4 — щоб колір дійшов до кінця),
  // далі однакові не шлемо, але не рідше ніж раз на KEEP_MS (підсвітка пристроїв без кадрів 3 с повертає їх у свій режим).
  const SAME_DIFF = 1; // середня різниця на канал (0–255), нижче — кадр той самий
  const SAME_SEND = 4;
  const KEEP_MS = 1000;
  let ref: Uint8ClampedArray | null = null;
  let same = 0;
  let sentAt = 0;
  const changed = (px: Uint8ClampedArray) => {
    if (ref && ref.length === px.length) {
      let s = 0;
      for (let i = 0; i < px.length; i += 4)
        s += Math.abs(px[i]! - ref[i]!) + Math.abs(px[i + 1]! - ref[i + 1]!) + Math.abs(px[i + 2]! - ref[i + 2]!);
      if (s / ((px.length / 4) * 3) < SAME_DIFF) return ++same <= SAME_SEND;
    }
    ref = px;
    same = 0;
    return true;
  };
  const sample = () => {
    if (!on || !ctx || document.hidden) return;
    const v = pick();
    if (!v) return;
    // На паузі кадр не змінюється — не шлемо те саме.
    if (v.paused && v.currentTime === lastT) return;
    lastT = v.currentTime;
    try {
      ctx.drawImage(v, 0, 0, W, H);
      const px = ctx.getImageData(0, 0, W, H).data;
      const now = Date.now();
      if (!changed(px) && now - sentAt < KEEP_MS) return;
      sentAt = now;
      // Рядком RGB (по символу на байт): у Firefox об'єкти між скриптом фрейму і сторінкою йдуть через Xray-обгортки,
      // ArrayBuffer там не впізнається — рядок проходить без проблем.
      let rgb = '';
      for (let i = 0; i < px.length; i += 4) rgb += String.fromCharCode(px[i]!, px[i + 1]!, px[i + 2]!);
      send({ w: W, h: H, rgb });
      if (!logged) {
        logged = true;
        console.info('[Hikka Plus] підсвітка: кадри йдуть');
      }
    } catch {
      // SecurityError: відео з іншого сервера без CORS — кадр нам недоступний. Це відео більше не беремо;
      // поки інших немає — підсвітку ховаємо ({off}), з'явиться читабельне (серія після реклами) — кадри підуть знову.
      tainted.add(v);
      ref = null;
      console.info('[Hikka Plus] підсвітка: кадр цього відео браузер читати не дає (без CORS) — пропускаємо його');
      send({ off: true });
    }
  };
  // Таймер 200 мс — лише поки якесь відео грає (на паузі кадр не змінюється); пауза/перемотка — по подіях відео.
  const anyPlaying = () => [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);
  const tick = () => {
    if (on && anyPlaying()) {
      if (!timer) timer = window.setInterval(sample, 200);
    } else {
      clearInterval(timer);
      timer = 0;
    }
  };
  for (const ev of ['play', 'playing', 'pause', 'ended'] as const) document.addEventListener(ev, tick, true);
  // Перемотали на паузі чи кадр щойно з'явився — один кадр.
  for (const ev of ['seeked', 'loadeddata'] as const) document.addEventListener(ev, () => on && sample(), true);
  const start = () => {
    ref = null; // після паузи/повторного запиту hikka.io — перший кадр завжди шлемо
    sample();
    tick();
  };
  const stop = () => {
    clearInterval(timer);
    timer = 0;
  };

  // Moon: вигляд панелі — налаштування самого плеєра (data-ma-bar на <html>, напр. "below" — «Під кадром»).
  // Лише ЧИТАЄМО й кажемо hikka.io: при «Під кадром» рамка вища (інакше смуги, а на малій висоті у Firefox панель блимає).
  // Шлемо при зміні і у відповідь на КОЖЕН запит hikka.io (там обробник міг перестворитися й скинути стан).
  const moon = location.hostname.startsWith('moonanime.');
  let lastBar: string | null | undefined;
  const reportBar = (force = false) => {
    if (!moon) return;
    const bar = document.documentElement.getAttribute('data-ma-bar');
    if (!force && bar === lastBar) return;
    if (bar !== lastBar) console.info(`[Hikka Plus] Moon: вигляд панелі «${bar ?? 'типовий'}»`);
    lastBar = bar;
    send({ bar: bar ?? '' });
  };
  if (moon)
    new MutationObserver(() => reportBar()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-ma-bar'],
    });

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; on?: unknown; seek?: unknown } | null;
    if (!d || d.type !== AMBIENT_REQ || 'count' in d || 'hold' in d) return; // {count} — для countMark, {hold} — для holdControls
    if (typeof d.seek === 'number') {
      const v = pick();
      if (v && Number.isFinite(d.seek) && d.seek >= 0) v.currentTime = Math.min(d.seek, (v.duration || Infinity) - 0.5);
      return;
    }
    on = d.on === true;
    reportBar(true);
    if (on) start();
    else stop();
  });
  // hikka.io міг надіслати запит раніше, ніж ми запустилися, — просимо повторити.
  send({ ready: true });
  reportBar(true);
}

/** Мітки OP/ED зі смужки прокрутки Fenix → hikka.io (сек). */
function fenixMarks() {
  let last = '';
  // Тривалість основного відео: найдовше з усіх <video> (реклама VAST коротка).
  const duration = () => {
    let d = 0;
    for (const v of document.querySelectorAll('video'))
      if (Number.isFinite(v.duration) && v.duration > d) d = v.duration;
    return d;
  };
  const read = () => {
    const d = duration();
    if (!(d > 0)) return;
    const marks: Record<string, { s: number; e: number }> = {};
    for (const [k, cls] of [
      ['op', 'intro'],
      ['ed', 'ending'],
    ] as const) {
      const el = document.querySelector<HTMLElement>(`.fenix-marker-${cls}`);
      const l = parseFloat(el?.style.left ?? '');
      const w = parseFloat(el?.style.width ?? '');
      if (!(l >= 0 && w > 0)) continue;
      marks[k] = { s: Math.round((l / 100) * d * 10) / 10, e: Math.round(((l + w) / 100) * d * 10) / 10 };
    }
    const key = JSON.stringify(marks);
    if (key === last || key === '{}') return;
    last = key;
    window.parent.postMessage({ type: AMBIENT_MSG, marks }, PARENT);
  };
  let t = 0;
  const later = () => {
    if (!t) t = window.setTimeout(() => ((t = 0), read()), 300);
  };
  // Смужка з'являється не одразу — спершу чекаємо її на всьому документі, потім стежимо лише за нею.
  // Смужка перегляду міняє style на кожному кадрі — будимося лише на зміну складу смужки чи самих міток.
  const marker = (n: Node) => n instanceof Element && /fenix-marker/.test(n.className);
  const watchBar = (bar: Element) => {
    new MutationObserver((recs) => {
      if (recs.some((r) => r.type === 'childList' || marker(r.target))) later();
    }).observe(bar, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    read();
  };
  // Тривалість з'явилась/змінилась (інша серія, реклама скінчилась) — відсотки міток означають інші секунди.
  document.addEventListener('durationchange', later, true);
  const bar = document.querySelector('.fenix-progress-bar');
  if (bar) watchBar(bar);
  else {
    const mo = new MutationObserver(() => {
      const b = document.querySelector('.fenix-progress-bar');
      if (!b) return;
      mo.disconnect();
      watchBar(b);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
  // Повтор відповіді на кожен ready-запит hikka.io (обробник там міг перестворитися).
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; hold?: unknown } | null;
    if (d?.type !== AMBIENT_REQ || d.hold) return;
    last = '';
    later();
  });
}

/**
 * Курсор над плеєром (MK 2026-11-26: «мышка не пропадает»): плеєри ховають його лише у СВОЄМУ
 * повному екрані, а наш «На весь екран» — це повний екран рамки на hikka.io, плеєр про нього не знає. Тож самі:
 * відео грає і мишу не рухали IDLE_MS — курсор у фреймі ховаємо; рух/клік/клавіша — повертаємо. Лише стиль курсора.
 */
function idleCursor() {
  // Moon (Plyr): у самого плеєра курсор ховається разом із панеллю, але лише в його повному екрані
  // (plyr.css: `.plyr:fullscreen.plyr--hide-controls{cursor:none}`). Беремо його ж стан «панель сховано»
  // (`plyr--hide-controls`) і поза повним екраном — курсор зникає рівно тоді, коли зникає панель плеєра.
  if (location.hostname.startsWith('moonanime.')) {
    const plyr = document.createElement('style');
    plyr.textContent = '.plyr.plyr--hide-controls, .plyr.plyr--hide-controls * { cursor: none !important; }';
    (document.head ?? document.documentElement).append(plyr);
    return;
  }
  // Fenix ховає курсор сам і поза повним екраном (`.fenix-root.inactive{cursor:none}`, перевірено 2026-11-26) — не заважаємо.
  if (location.hostname === 'fenixplay.xyz') return;
  // Ashdi (PlayerJS): поза повним екраном курсор не ховає (перевірено 2026-11-26: серія грає, мишу не рухали —
  // cursor лишається default), окремого стану «панель сховано» в CSS немає — тому наш таймер.
  const IDLE_MS = 2500;
  const css = document.createElement('style');
  css.textContent = 'html, html * { cursor: none !important; }';
  let timer = 0;
  let inside = false;
  const playing = () => [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended && v.readyState > 2);
  const show = () => css.remove();
  const arm = () => {
    clearTimeout(timer);
    timer = window.setTimeout(function check() {
      if (!inside) return;
      // На паузі курсор не ховаємо, але й не здаємося: перевіримо знову (відео могли пустити клавішею).
      if (playing()) (document.head ?? document.documentElement).append(css);
    }, IDLE_MS);
  };
  // На паузі таймер не крутимо: пустили відео (клавішею, з hikka.io) — відлік знову.
  document.addEventListener('playing', () => inside && arm(), true);
  const wake = () => {
    inside = true;
    show();
    arm();
  };
  for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const)
    document.addEventListener(ev, wake, { passive: true, capture: true });
  document.documentElement.addEventListener('mouseleave', () => {
    inside = false;
    clearTimeout(timer);
    show();
  });
}

/**
 * Ashdi (PlayerJS, <pjsdiv> без класів і id): доріжка смужки прокрутки — блок з однаковою шириною дітей
 * (фон 4 px, завантажене, переглянуте), усі `bottom: 0px`, висота ≤ 8 px, ширина ≥ 30 % вікна.
 */
function ashdiBar(): HTMLElement | null {
  for (const e of document.querySelectorAll<HTMLElement>('pjsdiv')) {
    const kids = [...e.children].filter(
      (c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains('hp-count'),
    );
    if (kids.length < 2) continue;
    const a = kids[0]!;
    if (a.style.bottom !== '0px' || !(parseFloat(a.style.height) <= 8)) continue;
    const w = e.getBoundingClientRect().width;
    if (w < innerWidth * 0.3 || Math.abs(a.getBoundingClientRect().width - w) > 2) continue;
    if (!kids.every((c) => c.style.bottom === '0px')) continue;
    return e;
  }
  return null;
}

/**
 * Гарячі клавіші (MK 2026-11-26): лише коли фокус у НАШОМУ плеєрі (на hikka.io клавіш не чіпаємо).
 * S — пропустити опенінг/ендинг, N — наступна серія. За фізичною клавішею (e.code) — працює й в українській розкладці.
 * Самі нічого не робимо — кажемо hikka.io ({hotkey}), там вирішують, чи є що пропускати і чи є наступна серія.
 */
function hotkeys() {
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const key = e.code === 'KeyS' ? 'skip' : e.code === 'KeyN' ? 'next' : null;
      if (!key) return;
      e.preventDefault();
      e.stopPropagation();
      window.parent.postMessage({ type: AMBIENT_MSG, hotkey: key }, PARENT);
    },
    true,
  );
}

/**
 * Рух миші / дотик у плеєрі → hikka.io ({active: 1}; вийшли за межі — {active: 0}). Там показують свою панель кнопок
 * поверх плеєра (MK 2026-11-26) і ховають її, коли миша стоїть, — як панель самого плеєра. Не частіше ніж раз на 300 мс.
 */
function activity() {
  let last = 0;
  const ping = (e: Event) => {
    if (!e.isTrusted) return; // наш власний {hold} (holdControls) — не справжній рух у плеєрі
    const now = Date.now();
    if (now - last < 300) return;
    last = now;
    window.parent.postMessage({ type: AMBIENT_MSG, active: 1 }, PARENT);
  };
  for (const ev of ['pointermove', 'pointerdown', 'wheel'] as const)
    document.addEventListener(ev, ping, { passive: true, capture: true });
  document.documentElement.addEventListener('mouseleave', () => {
    last = 0;
    window.parent.postMessage({ type: AMBIENT_MSG, active: 0 }, PARENT);
  });
}

/**
 * Панель плеєра не ховати, поки миша на НАШИХ кнопках поверх плеєра (MK 2026-11-26 15:26: «когда наводишься на наш
 * интерфейс, интерфейс плеера прячется»). Для плеєра миша тоді «вийшла» з фрейму. hikka.io раз на секунду шле {hold} —
 * імітуємо рух миші по центру плеєра (pointermove + mousemove, спливають до контейнера): Plyr (Moon) показує панель на
 * mousemove контейнера, Fenix і PlayerJS (Ashdi) — так само на русі миші. Лише подія, стан плеєра не чіпаємо.
 */
function holdControls() {
  const fire = () => {
    const x = innerWidth / 2;
    const y = innerHeight / 2;
    const el = document.elementFromPoint(x, y) ?? document.querySelector('video') ?? document.body;
    if (!el) return;
    const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window };
    el.dispatchEvent(new PointerEvent('pointerover', init));
    el.dispatchEvent(new MouseEvent('mouseover', init));
    el.dispatchEvent(new PointerEvent('pointermove', init));
    el.dispatchEvent(new MouseEvent('mousemove', init));
  };
  // Fenix ховає ВЕСЬ інтерфейс разом із затемненням одразу на pointerleave свого .fenix-root (hideUiNow у player.js,
  // перевірено 2026-11-26) — коли миша йде з кадру на наш шар, наш {hold} повертав його вже після цього → мигало
  // затемнення (MK 16:31–16:48). Тому вихід з кадру Fenix не відпускаємо одразу: чекаємо 300 мс — прийшов {hold}
  // (миша на нашій панелі) → Fenix про вихід так і не дізнається; ні → передаємо йому pointerleave самі (ховає як завжди).
  const fenixRoot = () =>
    location.hostname === 'fenixplay.xyz' ? document.querySelector<HTMLElement>('.fenix-root') : null;
  let leaveT = 0;
  const release = () => {
    leaveT = 0;
    fenixRoot()?.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  };
  document.addEventListener(
    'pointerleave',
    (e) => {
      // Лише справжній вихід миші за межі кадру (relatedTarget у сусідньому документі = null), не наш власний release.
      if (!e.isTrusted || e.relatedTarget || (e.pointerType && e.pointerType !== 'mouse') || e.target !== fenixRoot())
        return;
      e.stopImmediatePropagation();
      clearTimeout(leaveT);
      leaveT = window.setTimeout(release, 300);
    },
    true,
  );
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; hold?: unknown } | null;
    if (d?.type !== AMBIENT_REQ || !d.hold) return;
    clearTimeout(leaveT); // миша на нашому шарі — для плеєра вона «не виходила»
    leaveT = 0;
    fire();
  });
  // Миша повернулася в плеєр — відкладений вихід більше не потрібен.
  document.addEventListener('pointermove', (e) => e.isTrusted && leaveT && (clearTimeout(leaveT), (leaveT = 0)), {
    passive: true,
    capture: true,
  });
}

/**
 * На смужці прокрутки самого плеєра (Moon, Ashdi, Fenix): риска порогу зарахування серії і відрізки опенінгу/ендингу,
 * яких плеєр сам не показує (AniSkip) — MK 2026-11-26 17:13–17:15. Свої мітки плеєра hikka.io сюди не шле.
 */
function countMark() {
  const moon = location.hostname.startsWith('moonanime.');
  const fenix = location.hostname === 'fenixplay.xyz';
  const ashdi = location.hostname === 'ashdi.vip';
  if (!moon && !fenix && !ashdi) return;
  let at: number | null = null;
  let segs: [string, number, number][] = [];
  let els: HTMLElement[] = [];
  let bar: HTMLElement | null = null;
  const duration = () => {
    let d = 0;
    for (const v of document.querySelectorAll('video'))
      if (Number.isFinite(v.duration) && v.duration > d) d = v.duration;
    return d;
  };
  const remove = () => {
    for (const e of els) e.remove();
    els = [];
  };
  // Висота й положення доріжки: Ashdi — 4 px НАД низом блоку нульової висоти (його доріжка bottom:0, перевірено 2026-11-26
  // 17:35 — було -4px, відрізки висіли під смужкою, MK: «на ашди криво»); Moon — 5 px по центру; Fenix — уся смужка.
  const track = ashdi
    ? 'bottom:0;height:4px'
    : moon
      ? 'top:50%;height:5px;transform:translateY(-50%)'
      : 'top:0;bottom:0';
  const make = (css: string, title: string) => {
    const e = document.createElement('span');
    e.className = 'hp-count';
    e.title = title;
    e.style.cssText = 'position:absolute;pointer-events:none;border-radius:2px;' + css;
    return e;
  };
  /** Чого чекаємо: 'dur' — тривалості (події відео), 'bar' — смужки, куди прив'язати (зміни DOM), '' — усе на місці. */
  let need: '' | 'dur' | 'bar' = '';
  const place = () => {
    need = '';
    const d = duration();
    const items = [
      ...segs.filter(([, s, e]) => e > s && s < d).map(([k, s, e]) => ({ k, s, e })),
      ...(at != null && at < d ? [{ k: 'count', s: at, e: at }] : []),
    ];
    if (!items.length) return remove();
    if (!(d > 0)) return ((need = 'dur'), remove());
    if (!bar?.isConnected)
      bar = ashdi ? ashdiBar() : document.querySelector<HTMLElement>(moon ? '.plyr__progress' : '.fenix-progress-bar');
    // Некуди прив'язати — не чіпаємо розкладку плеєра, чекаємо, поки плеєр домалює смужку.
    if (!bar || getComputedStyle(bar).position === 'static') return ((need = 'bar'), remove());
    if (els.length !== items.length || els.some((e, i) => e.dataset.k !== items[i]!.k)) {
      remove();
      els = items.map(({ k }) => {
        const e =
          k === 'count'
            ? make(
                'width:3px;background:#ff86c4;box-shadow:0 0 0 1px rgba(0,0,0,.45);z-index:3;' +
                  (ashdi
                    ? 'bottom:-4px;height:12px;transform:translateX(-50%)'
                    : `top:50%;transform:translate(-50%,-50%);height:${moon ? '12px' : 'calc(100% + 6px)'};min-height:8px`),
                'Тут серія зарахується',
              )
            : make(
                `${track};background:rgba(255,134,196,.55);z-index:2`,
                k === 'op' ? 'Опенінг (AniSkip)' : 'Ендинг (AniSkip)',
              );
        e.dataset.k = k;
        return e;
      });
    }
    items.forEach(({ s, e }, i) => {
      const el = els[i]!;
      if (el.parentElement !== bar) bar!.append(el);
      const left = `${((s / d) * 100).toFixed(3)}%`;
      if (el.style.left !== left) el.style.left = left;
      if (e > s) {
        const w = `${(((Math.min(e, d) - s) / d) * 100).toFixed(3)}%`;
        if (el.style.width !== w) el.style.width = w;
      }
    });
  };
  // Без опитування (MK 2026-11-27: «пусть следят просто за плеером»): ставимо мітки на запит hikka.io і коли плеєр
  // щось змінив — тривалість (інша серія/озвучка, реклама скінчилась; медіаподії не спливають — ловимо на document
  // у фазі захоплення) або DOM (перемалював смужку й наші мітки зникли, смужка з'явилась). Зміна DOM — лише дешева
  // перевірка «смужка на місці, мітки на ній»; пошук смужки — не частіше ніж раз на 300 мс.
  let active = false;
  let raf = 0;
  let slow = 0;
  const soon = () => {
    if (!raf) raf = requestAnimationFrame(() => ((raf = 0), place()));
  };
  const onMedia = () => active && soon();
  for (const ev of ['durationchange', 'loadedmetadata', 'emptied'] as const)
    document.addEventListener(ev, onMedia, true);
  const mo = new MutationObserver(() => {
    if (need === 'dur') return;
    if (need === '' && bar?.isConnected && els.every((e) => e.parentElement === bar)) return;
    if (!slow) slow = window.setTimeout(() => ((slow = 0), place()), 300);
  });
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== PARENT) return;
    const d = e.data as { type?: unknown; count?: unknown; segs?: unknown } | null;
    if (!d || d.type !== AMBIENT_REQ || !('count' in d)) return;
    at = typeof d.count === 'number' && d.count > 0 ? d.count : null;
    segs = Array.isArray(d.segs)
      ? d.segs.filter(
          (x): x is [string, number, number] =>
            Array.isArray(x) &&
            (x[0] === 'op' || x[0] === 'ed') &&
            typeof x[1] === 'number' &&
            typeof x[2] === 'number',
        )
      : [];
    place();
    const want = at != null || segs.length > 0;
    if (want === active) return;
    active = want;
    if (active) mo.observe(document.documentElement, { childList: true, subtree: true });
    else {
      mo.disconnect();
      clearTimeout(slow);
      slow = 0;
    }
  });
}

/**
 * Де панель самого плеєра (смужка прокрутки + кнопки) — щоб наші «Пропустити»/«Наступна серія» стояли над нею, коли її
 * видно, і опускалися, коли плеєр її сховав (MK 2026-11-26 17:32). Міряємо лише поки hikka.io просить ({ui: true} разом
 * із {count}) — тобто поки наші кнопки на екрані; раз на 250 мс, шлемо {ui: px від низу кадру} лише при зміні.
 * Moon (Plyr) — .plyr__controls / .plyr__progress; Ashdi — смужка ashdiBar(). Fenix — ні: його свої кнопки на сталому місці.
 */
function uiEdge() {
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
  // Без опитування (MK 2026-11-27): міряємо, лише коли плеєр показав/сховав панель. Plyr і PlayerJS ховають її класом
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
 * зникають разом із нею й тим самим переходом, без свого таймера (MK 2026-11-30 21:49). Шлемо лише при зміні.
 * Сигнал (перевірено вживу 2026-11-30):
 *  - Moon (Plyr): клас `plyr--hide-controls` на `.plyr`; перехід `.plyr__controls` — 0,4 с ease-in-out;
 *  - Fenix: `.fenix-root` — `inactive` ховає, `show-controls` / `menu-open` / :hover показують; `.fenix-bottombar` 0,34 с;
 *  - Ashdi (PlayerJS): класів немає — JS сам анімує inline `opacity` контейнера смужки (~230 мс): росте — показує, падає — ховає.
 * Лише MutationObserver на ОДНОМУ елементі (атрибут class/style), без опитування.
 */
function controlsSync() {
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
const PLYR = 'plyr';
const readJson = (k: string): Record<string, unknown> | null => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Більше 4× у меню Plyr не поставити — це слід сканера (0.5.22): повертаємо 1×. */
function fixPlyrSpeed() {
  try {
    const o = readJson(PLYR);
    if (o && typeof o.speed === 'number' && o.speed > 4) localStorage.setItem(PLYR, JSON.stringify({ ...o, speed: 1 }));
  } catch {
    /* сховище недоступне */
  }
}
