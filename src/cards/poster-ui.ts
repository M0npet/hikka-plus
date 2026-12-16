/*
 * Кнопка й меню Hikka Plus на постері (картки, таблиці, великий постер тайтлу) — без Preact: карток сотні.
 *
 *  - Кнопка з'являється при наведенні на постер (і з фокусом з клавіатури); на дотику (`hover: none`) видна завжди —
 *    наведення там немає. Shadow DOM не бачить `:hover` предка, тому один маленький <style> у head сторінки ставить
 *    нашому хосту змінну `--hp-hov` (наслідується всередину Shadow DOM); селектори — лише наших тегів, DOM Hikka не чіпаємо.
 *  - Меню: що нового (точне число серій/розділів — на постері лише мітка «Нові»), вибір постера, вимикач кнопки
 *    на картках. На великому постері тайтлу кнопка лишається завжди — звідти її можна повернути.
 *  - Вигляд — скло: напівпрозорий фон + backdrop-filter, кольори — змінні теми Hikka.
 */
import { RATE_LIMIT_TEXT } from '../core/net';
import { coverChoices, setCoverSource, type CoverKind } from './covers';

export const COVER_TAG = 'hikka-plus-cover';
export const BADGES_TAG = 'hikka-plus-badges';

const HOVER_ID = 'hikka-plus-hover';
/** Наведення на постер → `--hp-hov: 1` нашому хосту. Лише пристрої з наведенням: на дотику кнопка видна завжди. */
// --hp-vis: прихована кнопка — visibility: hidden, а не лише opacity 0: інакше браузер рахує backdrop-filter
// під невидимою кнопкою на кожній картці каталогу (десятки шарів розмиття під час прокрутки).
const HOVER_CSS = `@media (hover: hover) {
  ${COVER_TAG} { --hp-hov: 0; --hp-vis: hidden; }
  [data-slot="aspect-ratio"]:hover ${COVER_TAG}, ${COVER_TAG}:focus-within, ${COVER_TAG}[data-open] { --hp-hov: 1; --hp-vis: visible; }
  ${BADGES_TAG} { --hp-hov: 0; }
  [data-slot="aspect-ratio"]:hover ${BADGES_TAG} { --hp-hov: 1; --hp-tag-n: infinite; }
}`;

/** Ставить <style> наведення один раз; повертає прибирання (для ctx.onInvalidated). */
export function installHoverStyle(): () => void {
  if (document.getElementById(HOVER_ID)) return () => {};
  const st = document.createElement('style');
  st.id = HOVER_ID;
  st.textContent = HOVER_CSS;
  (document.head ?? document.documentElement).append(st);
  return () => st.remove();
}

// Скляний чип (кнопка на постері, мітка «Нові»). Типово — акрил: тонований напівпрозорий шар із зерном і сильним
// розмиттям, тонка кромка; «Скло Apple» (src/core/glass-style.ts, --hp-lq-chip-*) — світле скло з яскравою кромкою,
// у Chromium ще й з лінзою по краю (--hp-lq-chip-refract; фільтр кладе cards.ts у Shadow DOM хоста).
// Кромка — ::before маскою лише по краю (padding-box/border-box тут не годиться: напівпрозорий фон пропустив би
// градієнт усередину); відблиск, що пробігає (::after, лише transform — рахує відеокарта). Іній — --hp-sn-frost.
const CHIP_GLASS = `
  overflow: hidden; isolation: isolate;
  border: 0; color: #fff; text-shadow: 0 1px 2px rgb(0 0 0 / 0.45);
  background:
    var(--hp-sn-frost, linear-gradient(transparent, transparent)) 0 0 / 90px 27px repeat-x,
    var(--hp-lq-chip-fill, var(--hp-noise, linear-gradient(transparent, transparent)) 0 0 / 128px 128px,
      color-mix(in oklab, var(--hp-chip-tint, transparent) 16%, color-mix(in oklab, var(--popover, rgb(18 18 22)) 62%, transparent)));
  -webkit-backdrop-filter: var(--hp-lq-chip-refract, var(--hp-lq-chip-blur, blur(20px) saturate(1.3)));
  backdrop-filter: var(--hp-lq-chip-refract, var(--hp-lq-chip-blur, blur(20px) saturate(1.3)));
  box-shadow: var(--hp-lq-chip-shadow, 0 2px 10px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.1));
`;
const CHIP_PARTS = (sel: string) => `
${sel}::before {
  content: ""; position: absolute; inset: 0; z-index: -1; padding: 1px; border-radius: inherit; pointer-events: none;
  background: var(--hp-lq-chip-rim, linear-gradient(160deg, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0.08) 50%,
    color-mix(in oklab, var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))) 55%, transparent)));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
}
${sel}::after {
  content: ""; position: absolute; inset: -1px; pointer-events: none;
  background: linear-gradient(105deg, transparent 28%, rgb(140 210 255 / 0.22) 40%, rgb(255 255 255 / 0.6) 50%,
    rgb(255 150 225 / 0.22) 60%, transparent 72%);
  transform: translateX(-130%); opacity: var(--hp-lq-chip-sheen, 0.55);
}
@media (prefers-reduced-motion: reduce) { ${sel}::after { display: none; } }
@keyframes hp-sheen { 0%, 62% { transform: translateX(-130%); } 100% { transform: translateX(130%); } }
`;

// Кнопка справа внизу (справа вгорі — статус Hikka, зліва внизу — мітка «Нові»). Показано український постер —
// скло з відтінком --primary Hikka, оригінал чи без постера — темне скло. Поява — `--hp-hov` (0 → 1) з легким зсувом.
export const COVER_CSS = `
:host { all: initial; position: absolute; inset: 0; display: block; pointer-events: none; container-type: inline-size; }
img {
  display: block; width: 100%; height: 100%; object-fit: cover; opacity: 0;
  transition: opacity 0.2s ease-in-out, transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}
/* При наведенні постер ледь наближається, а по краю — рамка кольором акценту (як у карток Hikka Forge). На дотику
   (--hp-hov не задано) — без рамки й наближення: запасне значення тут 0, у кнопки — 1. */
img.on { opacity: 1; transform: scale(calc(1 + var(--hp-hov, 0) * 0.04)); }
.ring {
  position: absolute; inset: 0; z-index: 2; pointer-events: none;
  /* Як rounded-md постера Hikka — інакше її overflow зрізає кути рамки. */
  border-radius: max(0px, calc(var(--radius, 0.625rem) - 2px));
  box-shadow: inset 0 0 0 2px color-mix(in oklab, var(--primary-foreground, oklch(72% 0.18 343)) 55%, transparent);
  opacity: var(--hp-hov, 0); transition: opacity 0.18s ease-out;
}
@media (prefers-reduced-motion: reduce) { img.on { transform: none; } }
.ua {
  all: unset; pointer-events: auto; cursor: pointer; box-sizing: border-box;
  position: absolute; right: 8px; bottom: 8px; z-index: 3;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 26px; min-width: 26px; padding: 0 7px;
  border-radius: 8px; --hp-chip-tint: var(--primary-foreground, oklch(72% 0.18 343));
  font: 600 12px/1 var(--font-sans, ui-sans-serif, system-ui, sans-serif); letter-spacing: 0.03em;
  ${CHIP_GLASS}
  visibility: hidden; opacity: 0; transform: translateY(4px) scale(0.96);
  transition: opacity 0.18s ease-out, transform 0.18s ease-out, filter 0.15s, visibility 0s linear 0.18s;
}
.ua svg { width: 14px; height: 14px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ua.off, .ua.bare { --hp-chip-tint: transparent; }
${CHIP_PARTS('.ua')}
/* Наведення — відблиск пробігає раз. */
@media (hover: hover) { .ua:hover::after { animation: hp-sheen 0.9s ease-out; animation-delay: -0.55s; } }
.ua.bare { padding: 0; }
/* Видна: постер завантажився (або показуємо оригінал / лише меню) і на постер навели. */
img.on ~ .ua, .ua.off, .ua.bare {
  visibility: var(--hp-vis, visible); opacity: var(--hp-hov, 1);
  transform: translateY(calc((1 - var(--hp-hov, 1)) * 4px)) scale(calc(0.96 + var(--hp-hov, 1) * 0.04));
  transition: opacity 0.18s ease-out, transform 0.18s ease-out, filter 0.15s;
}
/* Великий постер тайтлу один — його кнопка лишається в дереві фокусу (Tab), показ — через :focus-within. */
img.on ~ .ua.big, .ua.big.off, .ua.big.bare { visibility: visible; }
@media (hover: hover) { .ua:hover { filter: brightness(1.15); } }
.ua:active { transform: scale(0.94); }
.ua:focus-visible { outline: 2px solid var(--ring, #fff); outline-offset: 2px; }
/* Лише кнопка: меню на сторінці тайтлу теж має клас big. */
.ua.big { height: 32px; min-width: 32px; padding: 0 11px 0 9px; font-size: 13px; right: 10px; bottom: 10px; }
.ua.big.bare { padding: 0; }
.ua.big svg { width: 16px; height: 16px; }
.menu {
  pointer-events: auto; position: absolute; right: 8px; bottom: 40px; z-index: 4; box-sizing: border-box;
  min-width: 170px; max-width: calc(100% - 16px); max-height: calc(100% - 52px); overflow: auto;
  padding: 5px; border-radius: 12px; border: 1px solid var(--hp-sn-edge, var(--hp-lq-edge, rgb(255 255 255 / 0.12)));
  /* Акрил чи «Скло Apple» — ті самі змінні, що й у меню на сторінці (style.css, src/core/glass-style.ts). */
  background: var(--hp-sn-frost, linear-gradient(transparent, transparent)) 0 0 / 240px 56px repeat-x, var(--hp-sn-cap, none),
    var(--hp-lq-sheen, linear-gradient(transparent, transparent)),
    var(--hp-lq-noise, var(--hp-noise, linear-gradient(transparent, transparent))) 0 0 / 128px 128px,
    color-mix(in oklab, var(--popover, rgb(15 15 18)) var(--hp-lq-pop-a, 74%), transparent);
  -webkit-backdrop-filter: var(--hp-lq-refract, var(--hp-lq-blur, blur(30px) saturate(1.25)));
  backdrop-filter: var(--hp-lq-refract, var(--hp-lq-blur, blur(30px) saturate(1.25)));
  color: var(--popover-foreground, #fff);
  box-shadow: 0 10px 30px rgb(0 0 0 / 0.45), var(--hp-sn-hi, var(--hp-lq-hi, inset 0 1px 0 rgb(255 255 255 / 0.08)));
  font: 500 13px/18px var(--font-sans, ui-sans-serif, system-ui, sans-serif);
  animation: pop 0.14s ease-out;
}
@keyframes pop { from { opacity: 0; transform: translateY(4px) scale(0.98); } }
@media (prefers-reduced-motion: reduce) { .menu { animation: none; } }
.big ~ .menu, .menu.big { right: 10px; bottom: 50px; }
.menu .h { padding: 5px 8px 4px; font-size: 11px; font-weight: 600; opacity: 0.6; text-transform: uppercase; letter-spacing: 0.04em; }
.menu .sep { height: 1px; margin: 4px 6px; background: rgb(255 255 255 / 0.1); }
.menu .new { display: flex; align-items: center; gap: 8px; padding: 5px 8px 7px; font-weight: 600; white-space: normal; }
.menu button {
  all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 6px 8px; border-radius: 7px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.menu button:focus-visible { background: rgb(255 255 255 / 0.1); }
@media (hover: hover) { .menu button:hover { background: rgb(255 255 255 / 0.1); } }
.menu button.pick[aria-checked="true"] { color: var(--primary-foreground, oklch(80% 0.15 343)); }
.menu button.pick::before { content: ""; flex: none; width: 12px; text-align: center; }
.menu button.pick[aria-checked="true"]::before { content: "✓"; }
.menu button.opt { justify-content: space-between; }
.menu .sw { flex: none; position: relative; width: 26px; height: 15px; border-radius: 999px; background: rgb(255 255 255 / 0.22); transition: background 0.15s; }
.menu .sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 11px; height: 11px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
.menu button.opt[aria-checked="true"] .sw { background: var(--primary-foreground, oklch(72% 0.18 343)); }
.menu button.opt[aria-checked="true"] .sw::after { transform: translateX(11px); }
.menu .note { padding: 4px 8px; font-size: 12px; opacity: 0.7; white-space: normal; }
.dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))); box-shadow: 0 0 8px var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))); }
@container (max-width: 89px) { .ua, .menu { display: none; } }
`;

// Мітка «Нові» на постері (зліва внизу) і рядок плашок у таблиці «Мої списки» (там місця вистачає — число).
export const BADGES_CSS = `
:host { all: initial; pointer-events: none; font-family: inherit; }
/* Мітка на постері — свій бокс сталого розміру (contain): розкриття «+N» перераховує розкладку лише всередині,
   а не картку й сторінку (замір: ~20 перерахунків розкладки сторінки на кожне наведення). Без paint — хвиля
   виходить за межі. */
:host([data-kind="poster"]) {
  position: absolute; left: 8px; bottom: 8px; z-index: 2; width: calc(100% - 60px); height: 22px;
  contain: size layout style; display: flex; align-items: center;
}
:host([data-kind="inline"]) { display: inline-flex; flex-wrap: wrap; gap: 4px; margin-left: 8px; vertical-align: middle; }
.b {
  box-sizing: border-box; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  padding: 3px 8px; border-radius: 7px; border: 1px solid transparent;
  font: 600 13px/18px var(--font-sans, ui-sans-serif, system-ui, sans-serif);
  background: rgb(0 0 0 / 0.72); color: #fff; backdrop-filter: blur(4px);
}
.new { background: var(--primary, oklch(30% 0.05 343)); color: var(--primary-foreground, oklch(72% 0.18 343)); border-color: var(--primary-border, transparent); }
:host([data-kind="inline"]) .next { background: var(--secondary, #222); color: var(--secondary-foreground, #ddd); backdrop-filter: none; }
/* Мітка «є нове» на постері — скляна крапля з камінцем; слово й число — для читачів екрана, число ще й розкривається
   при наведенні на постер («+3»). Поява — пружинкою, раз; хвиля й пульс — тричі після появи й далі, поки на постер
   наведено (--hp-tag-n з installHoverStyle). Вічних анімацій на hikka.io немає: кожна запущена анімація — перерахунок
   її стилю на кожному кадрі сторінки (замір: 40 міток × 3 анімації = 122 елементи щокадру під час прокрутки).
   Лише transform і opacity. */
.wrap { position: relative; display: inline-flex; animation: hp-tag-in 0.7s cubic-bezier(0.34, 1.56, 0.64, 1) 0.15s backwards; }
@keyframes hp-tag-in { from { opacity: 0; transform: translateY(6px) scale(0.3); } }
.wave {
  position: absolute; left: 0; top: 0; width: 22px; height: 22px; border-radius: 50%; pointer-events: none; opacity: 0;
  box-shadow: 0 0 0 1.5px var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))),
    0 0 14px 1px var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343)));
  animation: hp-wave 2.6s cubic-bezier(0.2, 0.6, 0.3, 1) 0.9s var(--hp-tag-n, 3);
}
@keyframes hp-wave { 0% { opacity: 0.8; transform: scale(1); } 70%, 100% { opacity: 0; transform: scale(1.9); } }
.tag {
  position: relative; display: inline-flex; align-items: center; box-sizing: border-box; height: 22px; padding: 0 7px;
  border-radius: 999px; --hp-chip-tint: var(--primary-foreground, oklch(72% 0.18 343));
  ${CHIP_GLASS}
}
${CHIP_PARTS('.tag')}
.tag::after { animation: hp-sheen 5s ease-in-out 1.2s 1; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.dot {
  flex: none; width: 8px; height: 8px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff 0 35%, color-mix(in oklab, var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))) 55%, #fff));
  box-shadow: 0 0 0 1.5px color-mix(in oklab, var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))) 80%, transparent),
    0 0 10px 2px var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343)));
  animation: hp-pulse 2.4s ease-in-out 0.9s var(--hp-tag-n, 3);
}
@keyframes hp-pulse { 50% { transform: scale(0.78); } }
.num {
  display: inline-block; overflow: hidden; white-space: nowrap; box-sizing: border-box;
  max-width: calc(var(--hp-hov, 0) * 52px); padding-left: calc(var(--hp-hov, 0) * 5px); opacity: var(--hp-hov, 0);
  font: 700 12px/22px var(--font-sans, ui-sans-serif, system-ui, sans-serif); font-variant-numeric: tabular-nums;
  transition: max-width 0.28s cubic-bezier(0.2, 0.7, 0.2, 1), padding 0.28s cubic-bezier(0.2, 0.7, 0.2, 1), opacity 0.2s ease-out;
}
@media (prefers-reduced-motion: reduce) { .wrap, .wave, .dot { animation: none; } .num { transition: none; } }
`;

const NS = 'http://www.w3.org/2000/svg';
function icon(paths: string[], round = false) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    if (round) path.setAttribute('stroke-width', '3');
    svg.append(path);
  }
  return svg;
}
/** «Картинка» (як IconImage у src/ui/icons.tsx). */
export const imageIcon = () =>
  icon([
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z',
    'M9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    'm21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21',
  ]);
/** Три крапки — кнопка без українського постера (лише меню). */
export const moreIcon = () => icon(['M5 12h.01', 'M12 12h.01', 'M19 12h.01'], true);

/** Що показати в меню постера. `cover` — поточний вибір постера ('orig' | джерело), null — постера немає. */
export type PosterMenu = {
  kind: CoverKind;
  slug: string;
  cover: string | null;
  big: boolean;
  /** «▶ 4 нові серії» — точне число нового (на постері лише мітка). */
  news?: string;
  /** Кнопка на картках увімкнена (вимикач у меню). */
  btnOn: boolean;
  setBtn: (on: boolean) => void;
};

/**
 * Меню кнопки на постері. Живе в Shadow DOM постера; закривається вибором, кліком повз, Esc.
 * Вибір постера перемальовує всі картки тайтлу (coversItem.watch у cards.ts).
 */
let closeOpenMenu: (() => void) | null = null;
export function togglePosterMenu(root: ShadowRoot, btn: HTMLButtonElement, o: PosterMenu) {
  const had = root.querySelector('.menu');
  closeOpenMenu?.();
  if (had) return;
  const host = root.host as HTMLElement;
  const menu = document.createElement('div');
  menu.className = o.big ? 'menu big' : 'menu';
  menu.setAttribute('role', 'menu');
  const swallow = (e: Event) => e.stopPropagation();
  menu.addEventListener('pointerdown', swallow);
  menu.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  const close = () => {
    menu.remove();
    btn.setAttribute('aria-expanded', 'false');
    delete host.dataset.open;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
    if (closeOpenMenu === close) closeOpenMenu = null;
  };
  const outside = (e: Event) => {
    const path = e.composedPath();
    if (!path.includes(menu) && !path.includes(btn)) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    close();
    btn.focus();
  };
  const el = (cls: string, text = '') =>
    Object.assign(document.createElement('div'), { className: cls, textContent: text });

  if (o.news) {
    menu.append(el('h', 'Нове'));
    const line = el('new');
    line.append(el('dot'), o.news);
    menu.append(line);
  }
  let picks: HTMLElement | null = null;
  if (o.cover !== null) {
    if (o.news) menu.append(el('sep'));
    menu.append(el('h', 'Постер'));
    picks = el('picks');
    menu.append(picks);
    const current = o.cover;
    const pick = (id: string, name: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pick';
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(id === current));
      b.textContent = name;
      b.addEventListener('click', () => {
        if (id === current) return close();
        const all = menu.querySelectorAll<HTMLButtonElement>('button.pick');
        all.forEach((x) => (x.disabled = true));
        void setCoverSource(o.kind, o.slug, id).then((ok) => {
          if (ok === true) return close();
          all.forEach((x) => (x.disabled = false));
          b.disabled = ok === false; // 429 — можна натиснути ще раз за хвилину
          let note = menu.querySelector('.note');
          if (!note) picks!.append((note = el('note')));
          note.textContent =
            ok === 'limit' ? `«${name}»: ${RATE_LIMIT_TEXT.toLowerCase()}.` : `На «${name}» немає обкладинки.`;
        });
      });
      return b;
    };
    picks.append(pick('orig', 'Оригінал Hikka'));
    void coverChoices(o.kind, o.slug).then((list) => {
      if (!menu.isConnected) return;
      for (const x of list) picks!.append(pick(x.id, x.name));
      if (!o.big) return;
      (menu.querySelector('button[aria-checked="true"]') as HTMLButtonElement | null)?.focus({ preventScroll: true });
    });
  }
  menu.append(el('sep'));
  const opt = document.createElement('button');
  opt.type = 'button';
  opt.className = 'opt';
  opt.setAttribute('role', 'menuitemcheckbox');
  opt.setAttribute('aria-checked', String(o.btnOn));
  opt.title = 'На великому постері тайтлу кнопка лишається завжди';
  opt.append('Кнопка на картках', el('sw'));
  opt.addEventListener('click', () => {
    close();
    o.setBtn(!o.btnOn);
  });
  menu.append(opt);

  root.append(menu);
  btn.setAttribute('aria-expanded', 'true');
  host.dataset.open = '';
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', onKey, true);
  closeOpenMenu = close;
}
