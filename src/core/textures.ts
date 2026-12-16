/*
 * Процедурні текстури — чисті SVG-рядки без залежностей: іній (src/core/frost.ts — CSS і показ) і зерно акрилу
 * (src/core/glass-style.ts).
 *
 * Шум (feTurbulence) у SVG дорогий: Chrome не кешує SVG-картинку як растр і проганяє фільтр щоразу, коли малює
 * шматок сторінки з нею (замір: прокрутка каталогу з 300 постерами — 6 с растру замість 0,4). Тому все з шумом —
 * іній постерів, кутів вікна й скла, зерно акрилу — заздалегідь розтеризовано в webp (`public/tex/`;
 * `npm run textures` рендерить їх у Chrome з цих самих рядків), а на сторінці — звичайні картинки; іскри постерів —
 * теж (їх сотні). Іскри країв вікна й скла — SVG: їх одиниці.
 * Відбиток рядків (`texturesHash`) — у `textures.gen.ts`; E2E перевіряє, що картинки зібрані з поточних малюнків.
 */

/*
 * Іній на склі (меню, панелі, блоки, кнопки): найсвітліші дрібні цятки (паморозь) + крижаний серпанок, згасає донизу;
 * плитка 240×56 повторюється вздовж верхнього краю (background-size задає кожна поверхня) — змінна `--hp-sn-frost`.
 */
export const GLASS_FROST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='56'><defs><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='2.4 1.8' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.93 0 0 0 0 0.97 0 0 0 0 1 14 0 0 0 -9.6'/></filter><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='white'/><stop offset='.45' stop-color='white' stop-opacity='0'/></linearGradient><linearGradient id='h' x2='0' y2='1'><stop offset='0' stop-color='#e6f3ff' stop-opacity='.2'/><stop offset='.5' stop-color='#e6f3ff' stop-opacity='0'/></linearGradient><mask id='m'><rect width='100%' height='100%' fill='url(#g)'/></mask></defs><rect width='100%' height='100%' fill='url(#h)'/><rect width='100%' height='100%' filter='url(#n)' mask='url(#m)'/></svg>`;

/* Зерно акрилу (як у Fluent: шум ~2–4 %): плитка 128×128. */
export const NOISE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .035 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;

/** Детермінований псевдовипадковий ряд (для іскор і зерна): той самий варіант — той самий малюнок. */
export function rng(seed: number) {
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
export type Shape = 'top' | 'tl' | 'tr' | 'bl' | 'br' | 'pair' | 'edges' | 'bottom' | 'left';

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
export function frostSvg(o: {
  w: number;
  h: number;
  shape: Shape;
  seed: number;
  cloud: number;
  ice: number;
  freq: number;
}) {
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

export function sparkleSvg(w: number, h: number, shape: Shape, seed: number, n: number, size: number) {
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'><defs><radialGradient id='gl'><stop offset='0' stop-color='#e8f6ff' stop-opacity='.55'/><stop offset='1' stop-color='#e8f6ff' stop-opacity='0'/></radialGradient></defs>` +
    sparkles(n, seed, w, h, BIAS[shape], size) +
    `</svg>`
  );
}

/** Варіанти інею на постері: форма × сила прожилок × дрібність — помножене на дзеркало (`data-m`) дає 16 видів. */
export const POSTER_VARIANTS: { shape: Shape; cloud: number; ice: number; freq: number }[] = [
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

/** Розмір малюнка інею постера (масштабується на весь постер) і кута вікна. */
export const POSTER_W = 200;
export const POSTER_H = 286;
export const RIME_SIZE = 340;
/** Зерно варіанта постера: те саме для інею й іскор, щоб вони лежали разом. */
export const posterSeed = (i: number) => 3 + i * 7;
/** Скільки іскор на постері. */
const POSTER_SPARKS = 7;

/** Кути вікна: форма, зерно, сила прожилок. */
export const RIME_CORNERS: { shape: Shape; seed: number; ice: number }[] = [
  { shape: 'tl', seed: 41, ice: 1.2 },
  { shape: 'tr', seed: 57, ice: 0.8 },
  { shape: 'bl', seed: 73, ice: 0.9 },
  { shape: 'br', seed: 89, ice: 1.2 },
];

/** Імена файлів public/tex/<name>.webp. */
export type TextureName = `poster-${number}` | `spark-${number}` | `rime-${Shape}` | 'glass' | 'noise';
export type Texture = { name: TextureName; svg: string; w: number; h: number; scale: number };

/**
 * Що растеризуємо і в якій щільності: постери — 1,5× (постер у каталозі ~150–230 px; іній м'який — на 2× різниці на
 * око немає, а файли вдвічі важчі), кути вікна — 1,25× (до 340 px), плитка скла — 2× (дрібна, важить 7 КБ).
 */
export function allTextures(): Texture[] {
  return [
    ...POSTER_VARIANTS.map((v, i) => ({
      name: `poster-${i}` as const,
      svg: frostSvg({
        w: POSTER_W,
        h: POSTER_H,
        shape: v.shape,
        seed: posterSeed(i),
        cloud: v.cloud,
        ice: v.ice,
        freq: v.freq,
      }),
      w: POSTER_W,
      h: POSTER_H,
      scale: 1.5,
    })),
    // Іскри постера — окремим шаром (свої прозорість і мерехтіння при наведенні); контури з градієнтами теж
    // недешеві, коли їх сотні (замір: −0,5 с растру прокрутки).
    ...POSTER_VARIANTS.map((v, i) => ({
      name: `spark-${i}` as const,
      svg: sparkleSvg(POSTER_W, POSTER_H, v.shape, posterSeed(i) * 31, POSTER_SPARKS, 5),
      w: POSTER_W,
      h: POSTER_H,
      scale: 1.5,
    })),
    { name: 'glass', svg: GLASS_FROST_SVG, w: 240, h: 56, scale: 2 },
    { name: 'noise', svg: NOISE_SVG, w: 128, h: 128, scale: 2 },
    ...RIME_CORNERS.map((c) => ({
      name: `rime-${c.shape}` as const,
      svg: frostSvg({ w: RIME_SIZE, h: RIME_SIZE, shape: c.shape, seed: c.seed, cloud: 0.45, ice: c.ice, freq: 1.9 }),
      w: RIME_SIZE,
      h: RIME_SIZE,
      scale: 1.25,
    })),
  ];
}

/** Якість webp (0–1): 0.8 — на око як SVG (перевірено поруч на ×1 і ×2), без смуг на градієнтах. */
export const WEBP_QUALITY = 0.8;

/** Відбиток малюнків і налаштувань растру: змінились — картинки треба перезібрати (`npm run textures`). */
export function texturesHash(list = allTextures()): string {
  return frostHash(JSON.stringify([WEBP_QUALITY, list]))
    .toString(16)
    .padStart(8, '0');
}
