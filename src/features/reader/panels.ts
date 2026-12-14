/*
 * Пошук панелей на сторінці манґи для «Камери по панелях» (guided-view.ts) — без OpenCV, рекурсивним XY-розрізом
 * по «жолобах»: рядки/стовпці, де майже всі пікселі кольору тла (білого чи чорного). Працює на зменшеній копії
 * (≤ ANALYZE_SIDE по довшій стороні) — кілька мілісекунд на сторінку. Порядок читання — рядки згори вниз, у рядку
 * справа наліво (манґа) або зліва направо. Чистий модуль без DOM: його запускає фон (entrypoints/background.ts).
 *
 * Де не впорається (панелі без рамок, косі, «кров» за край, розвороти) — повертає null: тоді сторінка цілком.
 */

/** Панель — частки ширини/висоти сторінки: [x, y, w, h]. */
export type Panel = [x: number, y: number, w: number, h: number];

/** До скількох пікселів по довшій стороні зменшувати сторінку перед аналізом. */
export const ANALYZE_SIDE = 400;

/** Наскільки піксель може відрізнятися від тла, щоб іще вважатися тлом (лінійка 0–255). */
const BG_TOL = 40;
/** Частка «не тла» в рядку/стовпці, з якою він іще жолоб (шум, текст за рамкою). */
const GUTTER_INK = 0.015;
/** Найменша панель — частка площі сторінки (дрібніше — шум або звукові ефекти). */
const MIN_AREA = 0.02;
const MAX_PANELS = 14;
/** Панелі мають покривати щонайменше стільки вмісту сторінки, інакше розріз ненадійний. */
const MIN_COVER = 0.6;

type Box = { x0: number; y0: number; x1: number; y1: number };

/**
 * Панелі сторінки в порядку читання або null (не вийшло — показувати цілком).
 * `gray` — яскравість 0–255 по рядках, `w`×`h`.
 */
export function findPanels(gray: Uint8Array, w: number, h: number, rtl: boolean): Panel[] | null {
  if (w < 32 || h < 32) return null;
  const bg = background(gray, w, h);
  const ink = new Uint8Array(w * h);
  for (let i = 0; i < ink.length; i++) ink[i] = Math.abs(gray[i]! - bg) > BG_TOL ? 1 : 0;

  // Префіксні суми по рядках і стовпцях — частка «чорнила» в будь-якому відрізку за O(1).
  const rowSum = new Uint32Array((w + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) rowSum[y * (w + 1) + x + 1] = rowSum[y * (w + 1) + x]! + ink[y * w + x]!;
  const colSum = new Uint32Array((h + 1) * w);
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) colSum[x * (h + 1) + y + 1] = colSum[x * (h + 1) + y]! + ink[y * w + x]!;
  const rowInk = (y: number, x0: number, x1: number) => rowSum[y * (w + 1) + x1]! - rowSum[y * (w + 1) + x0]!;
  const colInk = (x: number, y0: number, y1: number) => colSum[x * (h + 1) + y1]! - colSum[x * (h + 1) + y0]!;

  /** Обрізати поля навколо вмісту. */
  const trim = (b: Box): Box | null => {
    let { x0, y0, x1, y1 } = b;
    const rowEmpty = (y: number) => rowInk(y, x0, x1) <= (x1 - x0) * GUTTER_INK;
    const colEmpty = (x: number) => colInk(x, y0, y1) <= (y1 - y0) * GUTTER_INK;
    while (y0 < y1 && rowEmpty(y0)) y0++;
    while (y1 > y0 && rowEmpty(y1 - 1)) y1--;
    while (x0 < x1 && colEmpty(x0)) x0++;
    while (x1 > x0 && colEmpty(x1 - 1)) x1--;
    return x1 - x0 > 2 && y1 - y0 > 2 ? { x0, y0, x1, y1 } : null;
  };

  const minGap = Math.max(2, Math.round(Math.max(w, h) * 0.006));

  /** Розрізати по жолобах уздовж осі: відрізки вмісту між ними (вже без полів). */
  const cut = (b: Box, horizontal: boolean): Box[] => {
    const out: Box[] = [];
    const [a0, a1] = horizontal ? [b.y0, b.y1] : [b.x0, b.x1];
    const span = horizontal ? b.x1 - b.x0 : b.y1 - b.y0;
    const empty = (i: number) => (horizontal ? rowInk(i, b.x0, b.x1) : colInk(i, b.y0, b.y1)) <= span * GUTTER_INK;
    let start = a0;
    let gap = 0;
    for (let i = a0; i <= a1; i++) {
      const isGap = i === a1 || empty(i);
      if (isGap) gap++;
      if ((isGap && gap === minGap) || i === a1) {
        const end = i === a1 ? a1 - (isGap ? gap - 1 : 0) : i - gap + 1;
        if (end - start > minGap) out.push(horizontal ? { ...b, y0: start, y1: end } : { ...b, x0: start, x1: end });
      }
      if (!isGap) {
        if (gap >= minGap) start = i;
        gap = 0;
      }
    }
    return out;
  };

  const panels: Box[] = [];
  const walk = (b0: Box, depth: number) => {
    const b = trim(b0);
    if (!b) return;
    if (depth < 6) {
      // Спершу рядки (згори вниз), потім стовпці в рядку.
      for (const horizontal of [true, false]) {
        const parts = cut(b, horizontal);
        if (parts.length > 1) {
          if (!horizontal && rtl) parts.reverse();
          for (const p of parts) walk(p, depth + 1);
          return;
        }
      }
    }
    panels.push(b);
  };
  walk({ x0: 0, y0: 0, x1: w, y1: h }, 0);

  const page = trim({ x0: 0, y0: 0, x1: w, y1: h });
  if (!page) return null;
  const big = panels.filter((p) => (p.x1 - p.x0) * (p.y1 - p.y0) >= w * h * MIN_AREA);
  if (big.length < 2 || big.length > MAX_PANELS) return null;
  const covered = big.reduce((s, p) => s + (p.x1 - p.x0) * (p.y1 - p.y0), 0);
  if (covered < (page.x1 - page.x0) * (page.y1 - page.y0) * MIN_COVER) return null;
  // Трохи запасу навколо, щоб рамка панелі не різалась краєм екрана.
  const pad = minGap;
  return big.map((p) => {
    const x0 = Math.max(0, p.x0 - pad);
    const y0 = Math.max(0, p.y0 - pad);
    const x1 = Math.min(w, p.x1 + pad);
    const y1 = Math.min(h, p.y1 + pad);
    return [x0 / w, y0 / h, (x1 - x0) / w, (y1 - y0) / h];
  });
}

/** Колір тла — медіана пікселів по краю сторінки (жолоби бувають і білі, і чорні). */
function background(gray: Uint8Array, w: number, h: number): number {
  const hist = new Uint32Array(256);
  let n = 0;
  for (let x = 0; x < w; x++) {
    hist[gray[x]!]!++;
    hist[gray[(h - 1) * w + x]!]!++;
    n += 2;
  }
  for (let y = 0; y < h; y++) {
    hist[gray[y * w]!]!++;
    hist[gray[y * w + w - 1]!]!++;
    n += 2;
  }
  let acc = 0;
  for (let v = 0; v < 256; v++) if ((acc += hist[v]!) * 2 >= n) return v;
  return 255;
}

/** RGBA → яскравість. */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < g.length; i++, j += 4)
    g[i] = (rgba[j]! * 77 + rgba[j + 1]! * 150 + rgba[j + 2]! * 29) >> 8;
  return g;
}
