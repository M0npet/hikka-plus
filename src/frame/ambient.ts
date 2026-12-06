/** Підсвітка навколо плеєра: зменшений кадр відео → hikka.io (і в чорні смуги самого плеєра — bars.ts); для Moon — ще вигляд панелі ({bar}). */
import { AMBIENT_MSG, AMBIENT_REQ } from '@/src/watch/types';
import { letterboxGlow } from './bars';
import { PARENT } from './shared';

const W = 32;
const H = 18;

export function ambient() {
  let on = false;
  let timer = 0;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const send = (m: Record<string, unknown>) => window.parent.postMessage({ type: AMBIENT_MSG, ...m }, PARENT);
  const bars = letterboxGlow();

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
      bars.draw(v, canvas);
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
      bars.clear();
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
    bars.clear();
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
