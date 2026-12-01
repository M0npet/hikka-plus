/** Клавіші, рух миші й утримання панелі плеєра, поки миша на наших кнопках. */
import { AMBIENT_MSG, AMBIENT_REQ } from '@/src/watch/types';
import { PARENT } from './shared';

/**
 * Гарячі клавіші: лише коли фокус у НАШОМУ плеєрі (на hikka.io клавіш не чіпаємо).
 * S — пропустити опенінг/ендинг, N — наступна серія. За фізичною клавішею (e.code) — працює й в українській розкладці.
 * Самі нічого не робимо — кажемо hikka.io ({hotkey}), там вирішують, чи є що пропускати і чи є наступна серія.
 */
export function hotkeys() {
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
 * поверх плеєра і ховають її, коли миша стоїть, — як панель самого плеєра. Не частіше ніж раз на 300 мс.
 */
export function activity() {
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
 * Панель плеєра не ховати, поки миша на НАШИХ кнопках поверх плеєра (інакше
 * плеєр ховає свою панель, щойно навести на нашу). Для плеєра миша тоді «вийшла» з фрейму. hikka.io раз на секунду шле {hold} —
 * імітуємо рух миші по центру плеєра (pointermove + mousemove, спливають до контейнера): Plyr (Moon) показує панель на
 * mousemove контейнера, Fenix і PlayerJS (Ashdi) — так само на русі миші. Лише подія, стан плеєра не чіпаємо.
 */
export function holdControls() {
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
  // затемнення. Тому вихід з кадру Fenix не відпускаємо одразу: чекаємо 300 мс — прийшов {hold}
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
