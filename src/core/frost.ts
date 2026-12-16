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
 * Малюнки — SVG (feTurbulence) у data-URI: браузер растеризує кожен варіант раз на розмір, без JS на кадрі й без запитів.
 */
import { storage } from '#imports';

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

/*
 * Іній на склі (меню, панелі, блоки, кнопки): найсвітліші дрібні цятки (паморозь) + крижаний серпанок, згасає донизу;
 * плитка 240×56 повторюється вздовж верхнього краю (background-size задає кожна поверхня) — змінна `--hp-sn-frost`.
 */
const GLASS_FROST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='56'><defs><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='2.4 1.8' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.93 0 0 0 0 0.97 0 0 0 0 1 14 0 0 0 -9.6'/></filter><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='white'/><stop offset='.45' stop-color='white' stop-opacity='0'/></linearGradient><linearGradient id='h' x2='0' y2='1'><stop offset='0' stop-color='#e6f3ff' stop-opacity='.2'/><stop offset='.5' stop-color='#e6f3ff' stop-opacity='0'/></linearGradient><mask id='m'><rect width='100%' height='100%' fill='url(#g)'/></mask></defs><rect width='100%' height='100%' fill='url(#h)'/><rect width='100%' height='100%' filter='url(#n)' mask='url(#m)'/></svg>`;
export const GLASS_FROST = url(GLASS_FROST_SVG);

/** Детермінований псевдовипадковий ряд (для іскор і зерна): той самий варіант — той самий малюнок. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** FNV-1a: ключ тайтлу → число для вибору варіанта. */
export function frostHash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Де росте іній: маска в частках малюнка. */
type Shape = 'top' | 'tl' | 'tr' | 'bl' | 'br' | 'pair' | 'edges' | 'bottom' | 'left';

function maskDefs(shape: Shape): { defs: string; rects: string } {
  const lin = (id: string, x2: number, y2: number, x1 = 0, y1 = 0, end = 0.42) =>
    `<linearGradient id='${id}' x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}'><stop offset='0' stop-color='white'/><stop offset='${end}' stop-color='white' stop-opacity='0'/></linearGradient>`;
  const rad = (id: string, cx: number, cy: number, r: number) =>
    `<radialGradient id='${id}' cx='${cx}' cy='${cy}' r='${r}'><stop offset='0' stop-color='white'/><stop offset='.35' stop-color='white' stop-opacity='.7'/><stop offset='1' stop-color='white' stop-opacity='0'/></radialGradient>`;
  const r = (id: string) => `<rect width='100%' height='100%' fill='url(#${id})'/>`;
  switch (shape) {
    case 'top':
      return { defs: lin('a', 0, 1), rects: r('a') };
    case 'bottom':
      return { defs: lin('a', 0, 0, 0, 1), rects: r('a') };
    case 'left':
      return { defs: lin('a', 1, 0, 0, 0, 0.55), rects: r('a') };
    case 'tl':
      return { defs: rad('a', 0, 0, 0.85), rects: r('a') };
    case 'tr':
      return { defs: rad('a', 1, 0, 0.85), rects: r('a') };
    case 'bl':
      return { defs: rad('a', 0, 1, 0.8), rects: r('a') };
    case 'br':
      return { defs: rad('a', 1, 1, 0.8), rects: r('a') };
    case 'pair':
      return { defs: rad('a', 0, 0, 0.6) + rad('b', 1, 1, 0.6), rects: r('a') + r('b') };
    case 'edges':
      return {
        defs: `<radialGradient id='a' cx='.5' cy='.5' r='.72'><stop offset='.55' stop-color='white' stop-opacity='0'/><stop offset='1' stop-color='white'/></radialGradient>`,
        rects: r('a'),
      };
  }
}

/** Іскри: 4-променеві зірочки в зоні інею (bias — куди тягнути, частки 0..1). */
function sparkles(n: number, seed: number, w: number, h: number, bias: [number, number], size: number): string {
  const rand = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    // Ближче до кута/краю, де густіший іній.
    const x = (bias[0] + (rand() - 0.5) * 0.7 * (bias[0] === 0.5 ? 1.4 : 1)) * w;
    const y = (bias[1] + (rand() - 0.5) * 0.7 * (bias[1] === 0.5 ? 1.4 : 1)) * h;
    const r = size * (0.55 + rand() * 0.8);
    const k = r * 0.18;
    out +=
      `<circle cx='${x.toFixed(1)}' cy='${y.toFixed(1)}' r='${(r * 0.9).toFixed(1)}' fill='url(#gl)'/>` +
      `<path transform='translate(${x.toFixed(1)} ${y.toFixed(1)})' fill='white' d='M0 ${-r}L${k} ${-k}L${r} 0L${k} ${k}L0 ${r}L${-k} ${k}L${-r} 0L${-k} ${-k}Z'/>`;
  }
  return out;
}

/** Звідки наростає іній (transform-origin) — від кута чи краю форми. */
const ORIGIN: Record<Shape, string> = {
  top: '50% 0',
  bottom: '50% 100%',
  left: '0 50%',
  tl: '0 0',
  tr: '100% 0',
  bl: '0 100%',
  br: '100% 100%',
  pair: '50% 50%',
  edges: '50% 50%',
};

const BIAS: Record<Shape, [number, number]> = {
  top: [0.5, 0.08],
  bottom: [0.5, 0.92],
  left: [0.08, 0.5],
  tl: [0.12, 0.1],
  tr: [0.88, 0.1],
  bl: [0.12, 0.9],
  br: [0.88, 0.9],
  pair: [0.15, 0.12],
  edges: [0.5, 0.06],
};

/**
 * Один малюнок інею в масці форми: морозна імла (хмарки матового скла), кристалики (два шуми, витягнуті навхрест) і
 * паморозь (дрібні цятки). `cloud`/`ice` — сила шарів (0 — без шару), `freq` — дрібність цяток.
 */
function frostSvg(o: { w: number; h: number; shape: Shape; seed: number; cloud: number; ice: number; freq: number }) {
  const { defs, rects } = maskDefs(o.shape);
  // Частоти — на одиницю розміру малюнка, щоб у постері й у куті вікна був той самий «масштаб» інею.
  const u = 220 / Math.max(o.w, o.h);
  const f = (x: number) => (x * u).toFixed(4);
  const layer = (id: string) => `<rect width='100%' height='100%' filter='url(#${id})'/>`;
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${o.w}' height='${o.h}' viewBox='0 0 ${o.w} ${o.h}' preserveAspectRatio='none'><defs>${defs}` +
    `<mask id='m'>${rects}</mask>` +
    `<filter id='c' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${f(0.015)}' numOctaves='5' seed='${o.seed}'/><feColorMatrix values='0 0 0 0 .9 0 0 0 0 .96 0 0 0 0 1 ${(3.2 * o.cloud).toFixed(2)} 0 0 0 ${(-1.25 * o.cloud).toFixed(2)}'/></filter>` +
    `<filter id='i' x='0' y='0' width='100%' height='100%'><feTurbulence type='turbulence' baseFrequency='${f(0.05)} ${f(0.012)}' numOctaves='3' seed='${o.seed + 1}' result='a'/><feTurbulence type='turbulence' baseFrequency='${f(0.012)} ${f(0.05)}' numOctaves='3' seed='${o.seed + 2}' result='b'/><feComposite in='a' in2='b' operator='arithmetic' k2='.5' k3='.5'/><feColorMatrix values='0 0 0 0 .92 0 0 0 0 .97 0 0 0 0 1 ${(-10 * o.ice).toFixed(1)} 0 0 0 ${(1.5 * o.ice).toFixed(2)}'/></filter>` +
    `<filter id='s' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='${o.freq}' numOctaves='2' seed='${o.seed + 3}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .93 0 0 0 0 .97 0 0 0 0 1 13 0 0 0 -8.9'/></filter>` +
    `</defs><g mask='url(#m)'>` +
    (o.cloud ? layer('c') : '') +
    (o.ice ? layer('i') : '') +
    layer('s') +
    `</g></svg>`
  );
}

function sparkleSvg(w: number, h: number, shape: Shape, seed: number, n: number, size: number) {
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'><defs><radialGradient id='gl'><stop offset='0' stop-color='#e8f6ff' stop-opacity='.55'/><stop offset='1' stop-color='#e8f6ff' stop-opacity='0'/></radialGradient></defs>` +
    sparkles(n, seed, w, h, BIAS[shape], size) +
    `</svg>`
  );
}

/** Варіанти інею на постері: форма × сила прожилок × дрібність — помножене на дзеркало (`data-m`) дає 16 видів. */
const POSTER_VARIANTS: { shape: Shape; cloud: number; ice: number; freq: number }[] = [
  { shape: 'tl', cloud: 0.8, ice: 1, freq: 2.2 },
  { shape: 'top', cloud: 0.6, ice: 0.6, freq: 2.6 },
  { shape: 'br', cloud: 0.9, ice: 0.8, freq: 2 },
  { shape: 'pair', cloud: 0.7, ice: 1, freq: 2.4 },
  { shape: 'edges', cloud: 0.55, ice: 0.5, freq: 2.8 },
  { shape: 'tr', cloud: 0.8, ice: 1, freq: 1.8 },
  { shape: 'bottom', cloud: 1, ice: 0.7, freq: 2.3 },
  { shape: 'left', cloud: 0.7, ice: 0.9, freq: 2.5 },
];
export const POSTER_VARIANT_COUNT = POSTER_VARIANTS.length;

/** Атрибути нашого <hikka-plus-frost> для тайтлу: варіант, дзеркало, затримка мерехтіння. */
export function posterFrostAttrs(key: string): { v: string; m: string; d: string } {
  const h = frostHash(key);
  return { v: String(h % POSTER_VARIANT_COUNT), m: String((h >>> 4) & 1), d: String((h >>> 5) % 6) };
}

/** CSS інею на постерах (лише наш тег; DOM Hikka не чіпаємо). */
export function posterFrostCss(anim: boolean): string {
  const W = 200;
  const H = 286;
  let css = `${FROST_TAG} {
  position: absolute; inset: 0; display: block; pointer-events: none; overflow: hidden;
  border-radius: max(0px, calc(var(--radius, 0.625rem) - 2px));
  background: none 0 0 / 100% 100% no-repeat; opacity: 0.9;
  transition: opacity 0.6s ease;
}
${FROST_TAG}[data-m="1"] { transform: scaleX(-1); }
${FROST_TAG}::after {
  content: ""; position: absolute; inset: 0; background: none 0 0 / 100% 100% no-repeat; opacity: 0.45;
}
@media (hover: hover) {
  [data-slot="aspect-ratio"]:hover ${FROST_TAG} { opacity: 0.5; }
}
`;
  POSTER_VARIANTS.forEach((v, i) => {
    const seed = 3 + i * 7;
    css += `${FROST_TAG}[data-v="${i}"] { background-image: ${url(frostSvg({ w: W, h: H, shape: v.shape, seed, cloud: v.cloud, ice: v.ice, freq: v.freq }))}; transform-origin: ${ORIGIN[v.shape]}; }
${FROST_TAG}[data-v="${i}"]::after { background-image: ${url(sparkleSvg(W, H, v.shape, seed * 31, 5, 4.2))}; }
`;
  });
  if (!anim) return css;
  // Наростання — окремою властивістю scale (не transform): дзеркало data-m лишається; fill backwards — після
  // анімації прозорість знову керується наведенням.
  css += `@keyframes hp-frost-in { from { opacity: 0; scale: 1.12; } }
@keyframes hp-frost-glint { 0% { opacity: 0.45; scale: 1; } 35% { opacity: 1; scale: 1.03; } 100% { opacity: 0.2; scale: 1; } }
@media (prefers-reduced-motion: no-preference) {
  ${FROST_TAG} { animation: hp-frost-in 1.1s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
`;
  for (let d = 1; d < 6; d++) css += `  ${FROST_TAG}[data-d="${d}"] { animation-delay: ${d * 0.06}s; }\n`;
  // Безперервно на постерах не мерехтить навіть «Живий іній»: сотні карток — сотні шарів, що оновлюються щокадру
  // (замір: прокрутка в ~5 разів дорожча). Живуть паморозь по краях і скло — їх кілька.
  // Мерехтіння при наведенні — лише там, де наведення є (сотні карток з вічною анімацією тримали б сотні шарів).
  css += `}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  [data-slot="aspect-ratio"]:hover ${FROST_TAG}::after { animation: hp-frost-glint 1.4s ease-out both; }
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
  const S = 340;
  const corner = (shape: Shape, seed: number, ice: number) =>
    url(frostSvg({ w: S, h: S, shape, seed, cloud: 0.45, ice, freq: 1.9 }));
  const spark = (shape: Shape, seed: number) => url(sparkleSvg(S, S, shape, seed, 6, 5));
  const big = 'var(--hp-rime) var(--hp-rime)';
  const small = 'var(--hp-rime-s) var(--hp-rime-s)';
  // Нерухомий шар: іній чотирьох кутів + іскри нижніх кутів (верхні — окремо, щоб мерехтіли).
  const layers: [string, string, string][] = [
    [spark('bl', 17), '0 100%', small],
    [spark('br', 9), '100% 100%', small],
    [corner('tl', 41, 1.2), '0 0', big],
    [corner('tr', 57, 0.8), '100% 0', big],
    [corner('bl', 73, 0.9), '0 100%', small],
    [corner('br', 89, 1.2), '100% 100%', small],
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
