/** Fenix: мітки OP/ED зі смужки прокрутки самого плеєра → {marks}. */
import { AMBIENT_MSG, AMBIENT_REQ } from '@/src/watch/types';
import { PARENT } from './shared';

/** Мітки OP/ED зі смужки прокрутки Fenix → hikka.io (сек). */
export function fenixMarks() {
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
