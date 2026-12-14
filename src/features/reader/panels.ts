/*
 * Пошук панелей на сторінці манґи для «Камери по панелях» (guided-view.ts) — без OpenCV, рекурсивним XY-розрізом
 * по «жолобах»: рядки/стовпці, де майже всі пікселі одного виду «порожнього» — кольору тла з країв, а на сторінках
 * з небілими полями ще й світлі чи темні. Працює на зменшеній копії (≤ ANALYZE_SIDE по довшій стороні) — кілька
 * мілісекунд на сторінку. Порядок читання — рядки згори вниз, у рядку
 * справа наліво (манґа) або зліва направо. Чистий модуль без DOM: його запускає фон (entrypoints/background.ts).
 *
 * Де не впорається (панелі без рамок, косі, «кров» за край, розвороти) — повертає null: тоді сторінка цілком.
 * Пузир, що перетинає жолоб, зливає сусідні панелі в одну — камера покаже їх разом. E2E — e2e/panels.spec.ts.
 */

/** Панель — частки ширини/висоти сторінки: [x, y, w, h]. */
export type Panel = [x: number, y: number, w: number, h: number];

/** До скількох пікселів по довшій стороні зменшувати сторінку перед аналізом. */
export const ANALYZE_SIDE = 400;

/** Наскільки піксель може відрізнятися від тла, щоб іще вважатися тлом (лінійка 0–255). */
const BG_TOL = 40;
/** Світле й темне «порожнє» — лише для сторінок з небілими полями (див. findPanels). */
const LIGHT = 190;
const DARK = 100;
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
  // «Порожнє» — колір тла з країв сторінки. Якщо поля не білі, ще й світле й темне: темні поля з білими жолобами,
  // поля-градієнт із сірими жолобами 55–90 (перевірено 2026-12-14 на Zenko). На білих полях лише тло: «темне»
  // там з'їло б панель із чорною заливкою (ніч, спогад).
  const bg = background(gray, w, h);
  const kinds = [(g: number) => Math.abs(g - bg) <= BG_TOL];
  if (bg < LIGHT)
    kinds.push(
      (g) => g >= LIGHT,
      (g) => g <= DARK,
    );
  // Префіксні суми по рядках і стовпцях для кожного виду — «чорнило» в будь-якому відрізку за O(1).
  const sums = kinds.map((empty) => {
    const ink = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) ink[i] = empty(gray[i]!) ? 0 : 1;
    const row = new Uint32Array((w + 1) * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) row[y * (w + 1) + x + 1] = row[y * (w + 1) + x]! + ink[y * w + x]!;
    const col = new Uint32Array((h + 1) * w);
    for (let x = 0; x < w; x++)
      for (let y = 0; y < h; y++) col[x * (h + 1) + y + 1] = col[x * (h + 1) + y]! + ink[y * w + x]!;
    return { row, col };
  });
  const ALL = (1 << kinds.length) - 1;
  /** Бітова маска видів, якими рядок `y` (або стовпець `x`, якщо `!horizontal`) на відрізку [a0, a1) порожній. */
  const emptyKinds = (horizontal: boolean, i: number, a0: number, a1: number): number => {
    let mask = 0;
    sums.forEach(({ row, col }, k) => {
      const inkN = horizontal
        ? row[i * (w + 1) + a1]! - row[i * (w + 1) + a0]!
        : col[i * (h + 1) + a1]! - col[i * (h + 1) + a0]!;
      if (inkN <= (a1 - a0) * GUTTER_INK) mask |= 1 << k;
    });
    return mask;
  };

  /**
   * Обрізати поля навколо вмісту. Поле з кожного боку — рядки ОДНОГО виду: інакше чорна рамка («темне») і білий
   * пузир за нею («світле») зливаються в одне поле, і панель втрачає верх.
   */
  const trim = (b: Box): Box | null => {
    let { x0, y0, x1, y1 } = b;
    const eat = (horizontal: boolean, from: number, to: number, step: 1 | -1, a0: number, a1: number) => {
      let kind = ALL;
      let i = from;
      while (i !== to) {
        const k = kind & emptyKinds(horizontal, step > 0 ? i : i - 1, a0, a1);
        if (!k) break;
        kind = k;
        i += step;
      }
      return i;
    };
    y0 = eat(true, y0, y1, 1, x0, x1);
    y1 = eat(true, y1, y0, -1, x0, x1);
    x0 = eat(false, x0, x1, 1, y0, y1);
    x1 = eat(false, x1, x0, -1, y0, y1);
    return x1 - x0 > 2 && y1 - y0 > 2 ? { x0, y0, x1, y1 } : null;
  };

  const minGap = Math.max(2, Math.round(Math.max(w, h) * 0.006));

  /** Розрізати по жолобах уздовж осі: відрізки вмісту між ними (вже без полів). Жолоб — теж одного виду. */
  const cut = (b: Box, horizontal: boolean): Box[] => {
    const out: Box[] = [];
    const [a0, a1] = horizontal ? [b.y0, b.y1] : [b.x0, b.x1];
    const [s0, s1] = horizontal ? [b.x0, b.x1] : [b.y0, b.y1];
    let start = a0;
    let gap = 0;
    let kind = 0;
    for (let i = a0; i <= a1; i++) {
      let isGap = i === a1;
      if (!isGap) {
        const k = emptyKinds(horizontal, i, s0, s1);
        if (k) {
          isGap = true;
          // Короткий відрізок іншого виду (рамка + білий пузир) жолобом не стає — рахуємо заново.
          if (gap < minGap && !(k & kind)) gap = 0;
          kind = gap ? kind & k || k : k;
        }
      }
      if (isGap) gap++;
      // Наприкінці — лише якщо хвіст не був жолобом (тоді відрізок уже закрито).
      if ((isGap && gap === minGap) || (i === a1 && gap - 1 < minGap)) {
        const end = i === a1 ? a1 - (isGap ? gap - 1 : 0) : i - gap + 1;
        if (end - start > minGap) out.push(horizontal ? { ...b, y0: start, y1: end } : { ...b, x0: start, x1: end });
      }
      if (!isGap) {
        if (gap >= minGap) start = i;
        gap = 0;
        kind = 0;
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
