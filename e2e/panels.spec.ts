/*
 * Пошук панелей (src/features/reader/panels.ts) — чиста функція, без браузера. Випадки — зі справжніх сторінок
 * (Zenko, перевірено 2026-12-14): темні поля сторінки з сірими або білими жолобами; на білих полях — панель із
 * чорною заливкою.
 */
import { expect, test } from '@playwright/test';
import { findPanels, type Panel } from '../src/features/reader/panels';

const [W, H] = [260, 400];

/** Сторінка в яскравості 0–255: тло `margin`, далі прямокутники по черзі. */
function page(
  margin: number,
  ...fills: [x0: number, y0: number, x1: number, y1: number, v: (x: number, y: number) => number][]
) {
  const g = new Uint8Array(W * H).fill(margin);
  for (const [x0, y0, x1, y1, v] of fills)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * W + x] = v(x, y);
  return g;
}

/** Панель: чорна рамка 3 px, усередині — біле з «графікою» (штрихи). */
function panel(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): [number, number, number, number, (x: number, y: number) => number] {
  return [
    x0,
    y0,
    x1,
    y1,
    (x, y) => (x < x0 + 3 || x >= x1 - 3 || y < y0 + 3 || y >= y1 - 3 ? 10 : (x * 7 + y * 3) % 50 < 9 ? 40 : 235),
  ];
}

/** Панелі в пікселях сторінки — щоб порівнювати з тим, що малювали. */
const px = (p: Panel[] | null) => p?.map(([x, y, w, h]) => [x * W, y * H, (x + w) * W, (y + h) * H].map(Math.round));

/** Рамки збігаються з намальованими з запасом на `pad` у panels.ts. */
function near(got: number[][] | undefined, want: number[][]) {
  expect(got?.length).toBe(want.length);
  want.forEach((w, i) => w.forEach((v, k) => expect(Math.abs(got![i]![k]! - v)).toBeLessThanOrEqual(6)));
}

test('темні поля, сірі жолоби (градієнт 55–90) — три панелі', () => {
  const g = page(
    25,
    [15, 15, 245, 385, () => 70], // сірий блок під панелями: жолоби між ними — сірі
    panel(20, 20, 240, 120),
    panel(20, 135, 240, 260),
    panel(20, 275, 240, 380),
  );
  near(px(findPanels(g, W, H, true)), [
    [20, 20, 240, 120],
    [20, 135, 240, 260],
    [20, 275, 240, 380],
  ]);
});

test('чорні поля, білі жолоби — рядок з двох панелей справа наліво й широка внизу', () => {
  const g = page(
    20,
    [15, 15, 245, 385, () => 245], // білий аркуш на чорному тлі
    panel(20, 20, 125, 190),
    panel(135, 20, 240, 190),
    panel(20, 200, 240, 380),
  );
  near(px(findPanels(g, W, H, true)), [
    [135, 20, 240, 190],
    [20, 20, 125, 190],
    [20, 200, 240, 380],
  ]);
});

test('білі поля: панель з чорною заливкою не зникає', () => {
  const g = page(
    250,
    panel(20, 20, 240, 190),
    [20, 205, 240, 380, () => 15], // уся панель — темна заливка з рамкою того ж кольору
  );
  near(px(findPanels(g, W, H, false)), [
    [20, 20, 240, 190],
    [20, 205, 240, 380],
  ]);
});
