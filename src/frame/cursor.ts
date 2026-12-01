/**
 * Курсор над плеєром не зникав: плеєри ховають його лише у СВОЄМУ
 * повному екрані, а наш «На весь екран» — це повний екран рамки на hikka.io, плеєр про нього не знає. Тож самі:
 * відео грає і мишу не рухали IDLE_MS — курсор у фреймі ховаємо; рух/клік/клавіша — повертаємо. Лише стиль курсора.
 */
export function idleCursor() {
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
