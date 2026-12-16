/*
 * Іній узимку (src/core/season.ts вирішує, чи зима): малюнки й CSS.
 *
 *  - Постери карток: свій <hikka-plus-frost> поверх картинки (під значками Hikka) — без Shadow DOM, бо карток сотні:
 *    стилі — з нашого <style id=hikka-plus-season> лише за нашим тегом. На кожному постері свій іній: варіант
 *    (форма + візерунок + зерно шуму) і дзеркало — з хешу тайтлу, тож той самий тайтл завжди однаковий.
 *  - Краї вікна: <hikka-plus-rime> — паморозь по кутах, як на шибці (fixed, pointer-events: none, під меню Hikka).
 *  - Анімації холоду (`anim`): іній наростає від свого кута, коли з'являється; іскри мерехтять кілька циклів (краї вікна,
 *    меню, блоки) і спалахують при наведенні на постер; іній на постері при наведенні тане; у вікні налаштувань падає
 *    сніг. Лише opacity/scale/transform (рахує відеокарта); на hikka.io вічних анімацій немає (сторінка відкрита годинами).
 *  - «Живий іній» (`live`, вимкнено): іскри паморозі по краях і на склі мерехтять безперервно — свідомий вибір, бо це
 *    постійна робота щокадру; на постерах — ні (сотні карток).
 *  `prefers-reduced-motion` — без руху.
 *
 * Малюнки — src/core/textures.ts: шум (постери, плитка скла, кути вікна) й іскри постерів — готові webp із пакета
 * (`public/tex/`, чому — там), решта іскор — SVG у data-URI.
 */
import { storage } from '#imports';
import { texUrl as tex } from './tex-url';
import { POSTER_VARIANT_COUNT, RIME_SIZE, frostHash, rng, sparkleSvg, type Shape } from './textures';

export type FrostPrefs = {
  /** Іній узагалі (на склі меню й панелей, на постерах, по краях). */
  on: boolean;
  posters: boolean;
  edges: boolean;
  /** Анімації холоду: іній наростає, коли з'являється; іскри мерехтять кілька циклів і спалахують при наведенні. */
  anim: boolean;
  /** «Живий іній»: іскри мерехтять безперервно (постійна, хоч і мала робота відеокарти) — лише на бажання. */
  live?: boolean;
};
export const DEFAULT_FROST: FrostPrefs = { on: true, posters: true, edges: true, anim: true, live: false };
export const frostItem = storage.defineItem<FrostPrefs>('local:hp:frost', { fallback: DEFAULT_FROST });
export const fixFrost = (v: Partial<FrostPrefs> | null | undefined): FrostPrefs => ({ ...DEFAULT_FROST, ...v });

export const FROST_TAG = 'hikka-plus-frost';
export const RIME_TAG = 'hikka-plus-rime';

const url = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** Іній на склі (меню, панелі, блоки, кнопки): плитка 240×56 уздовж верхнього краю — змінна `--hp-sn-frost`. */
export const glassFrost = () => tex('glass');

/** Атрибути нашого <hikka-plus-frost> для тайтлу: варіант, дзеркало, затримка мерехтіння. */
export function posterFrostAttrs(key: string): { v: string; m: string; d: string } {
  const h = frostHash(key);
  return { v: String(h % POSTER_VARIANT_COUNT), m: String((h >>> 4) & 1), d: String((h >>> 5) % 6) };
}

/** CSS інею на постерах (лише наш тег; DOM Hikka не чіпаємо). */
export function posterFrostCss(anim: boolean): string {
  // contain: strict — шар інею сам по собі: його прозорість і мерехтіння не зачіпають розкладку й малювання картки.
  let css = `${FROST_TAG} {
  position: absolute; inset: 0; display: block; pointer-events: none; overflow: hidden; contain: strict;
  border-radius: max(0px, calc(var(--radius, 0.625rem) - 2px));
  background: none 0 0 / 100% 100% no-repeat; opacity: 0.9;
  transition: opacity 0.6s ease;
}
${FROST_TAG}[data-m="1"] { transform: scaleX(-1); }
${FROST_TAG}::after {
  content: ""; position: absolute; inset: 0; background: none 0 0 / 100% 100% no-repeat; opacity: 0.45;
}
@media (hover: hover) {
  [data-slot="aspect-ratio"]:hover ${FROST_TAG} { opacity: 0.7; }
}
`;
  for (let i = 0; i < POSTER_VARIANT_COUNT; i++) {
    css += `${FROST_TAG}[data-v="${i}"] { background-image: ${tex(`poster-${i}`)}; }
${FROST_TAG}[data-v="${i}"]::after { background-image: ${tex(`spark-${i}`)}; }
`;
  }
  if (!anim) return css;
  // Лише opacity: масштаб шару з SVG-шумом Firefox розтеризує заново на кожному кадрі (сотні постерів під час
  // появи сторінки), а прозорість лишається на відеокарті. Наростання від кута дає затримка data-d.
  css += `@keyframes hp-frost-in { from { opacity: 0; } }
@keyframes hp-frost-tw { 0%, 100% { opacity: 0.35; } 30% { opacity: 1; } 55% { opacity: 0.2; } 80% { opacity: 0.9; } }
@media (prefers-reduced-motion: no-preference) {
  ${FROST_TAG} { animation: hp-frost-in 1.1s ease-out backwards; }
`;
  for (let d = 1; d < 6; d++) css += `  ${FROST_TAG}[data-d="${d}"] { animation-delay: ${d * 0.08}s; }\n`;
  // Безперервно мерехтить лише постер під мишею — один шар; без наведення — ні, навіть з «Живим інеєм»: сотні
  // карток — сотні шарів, що оновлюються щокадру (замір: прокрутка в ~5 разів дорожча).
  css += `}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  [data-slot="aspect-ratio"]:hover ${FROST_TAG}::after { animation: hp-frost-tw 2.2s ease-in-out infinite; }
}
`;
  return css;
}

/** Іскри вздовж верхнього краю скла (плитка 240×56, як іній `--hp-sn-frost`) — для мерехтіння на меню й блоках. */
export function sparkleTile(): string {
  return url(sparkleSvg(240, 56, 'top', 77, 4, 3.4));
}

/**
 * Паморозь по кутах вікна. Сам елемент нерухомий (малюється раз); мерехтять лише іскри верхніх кутів — ::before і
 * ::after розміром із кут, а не на весь екран: шари відеокарти під анімацію в рази менші.
 */
export function rimeCss(anim: boolean, live = false): string {
  const S = RIME_SIZE;
  const corner = (shape: Shape) => tex(`rime-${shape}`);
  const spark = (shape: Shape, seed: number) => url(sparkleSvg(S, S, shape, seed, 6, 5));
  const big = 'var(--hp-rime) var(--hp-rime)';
  const small = 'var(--hp-rime-s) var(--hp-rime-s)';
  // Нерухомий шар: іній чотирьох кутів + іскри нижніх кутів (верхні — окремо, щоб мерехтіли).
  const layers: [string, string, string][] = [
    [spark('bl', 17), '0 100%', small],
    [spark('br', 9), '100% 100%', small],
    [corner('tl'), '0 0', big],
    [corner('tr'), '100% 0', big],
    [corner('bl'), '0 100%', small],
    [corner('br'), '100% 100%', small],
  ];
  let css = `${RIME_TAG} {
  all: initial; position: fixed; inset: 0; z-index: 30; display: block; pointer-events: none; opacity: 0.7;
  --hp-rime: min(34vmin, 340px); --hp-rime-s: min(24vmin, 240px);
  background: ${layers.map(([img, pos, size]) => `${img} ${pos} / ${size} no-repeat`).join(',\n    ')};
}
${RIME_TAG}::before, ${RIME_TAG}::after {
  content: ""; position: absolute; top: 0; width: var(--hp-rime); height: var(--hp-rime); opacity: 0.5;
}
${RIME_TAG}::before { left: 0; background: ${spark('tl', 5)} 0 0 / 100% 100% no-repeat; }
${RIME_TAG}::after { right: 0; background: ${spark('tr', 13)} 0 0 / 100% 100% no-repeat; }
@media print { ${RIME_TAG} { display: none; } }
`;
  // Паморозь проступає, іскри мерехтять два цикли й завмирають: вічна анімація на сторінці тримала б браузер у роботі
  // щокадру, а сторінку Hikka відкрито годинами. «Живий іній» — безперервно, на бажання.
  const n = live ? 'infinite' : '2';
  if (anim)
    css += `@keyframes hp-rime-in { from { opacity: 0; } }
@keyframes hp-rime-tw { 0%, 100% { opacity: 0.5; } 25% { opacity: 0.95; } 75% { opacity: 0.15; } }
@media (prefers-reduced-motion: no-preference) {
  ${RIME_TAG} { animation: hp-rime-in 1.8s ease-out backwards; }
  ${RIME_TAG}::before { animation: hp-rime-tw 3.2s ease-in-out 1.2s ${n}; }
  ${RIME_TAG}::after { animation: hp-rime-tw 4.1s ease-in-out 2.1s ${n}; }
}
`;
  return css;
}

/** Сніг для вікна налаштувань: плитка 220×220 з цятками різного розміру й прозорості (settings.css, `.hp-set::after`). */
export function snowTile(): string {
  const rand = rng(7);
  let dots = '';
  for (let i = 0; i < 26; i++) {
    const r = 0.7 + (i % 5) * 0.35;
    dots += `<circle cx='${(rand() * 220).toFixed(1)}' cy='${(rand() * 220).toFixed(1)}' r='${r}' fill='white' opacity='${(0.35 + (i % 4) * 0.15).toFixed(2)}'/>`;
  }
  return url(`<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'>${dots}</svg>`);
}

/** Поставити/прибрати паморозь по краях у цьому документі. */
export function setRime(on: boolean) {
  const el = document.querySelector(RIME_TAG);
  if (!on) return el?.remove();
  if (el) return;
  if (!document.body) {
    document.addEventListener('DOMContentLoaded', () => setRime(on), { once: true });
    return;
  }
  const r = document.createElement(RIME_TAG);
  r.setAttribute('aria-hidden', 'true');
  document.body.append(r);
}
