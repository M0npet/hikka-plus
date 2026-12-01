/** Де читач у стрічці картинок: номер сторінки й частка прочитаного (без замірів усієї стрічки). */

/**
 * Прогрес у стрічці картинок — за сторінками, а не за висотою прокрутки: ще не завантажені
 * сторінки мають висоту-заглушку, тож частка від scrollHeight брехала й стрибала.
 * Частка = (номер сторінки під верхом екрана + прогорнута частина цієї сторінки) / кількість сторінок.
 */
export function pagesRatio(pages: ArrayLike<HTMLElement>, viewTop: number): number {
  const n = pages.length;
  if (!n) return 0;
  const cur = lastAbove(pages, viewTop);
  if (cur < 0) return 0;
  const r = pages[cur]!.getBoundingClientRect();
  const frac = r.height > 0 ? Math.max(0, Math.min(1, (viewTop - r.top) / r.height)) : 0;
  return Math.min(1, (cur + frac) / n);
}
/**
 * Індекс останньої сторінки, верх якої ≤ y (−1 — жодної). Сторінки стрічки йдуть згори вниз (верх не спадає),
 * тож двійковий пошук: на кожну подію прокрутки ~log₂ n замірів замість n (100 сторінок — 7 замість 100).
 */
export function lastAbove(pages: ArrayLike<HTMLElement>, y: number): number {
  let lo = 0;
  let hi = pages.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (pages[m]!.getBoundingClientRect().top <= y) {
      ans = m;
      lo = m + 1;
    } else hi = m - 1;
  }
  return ans;
}
/** Номер сторінки (data-page) під лінією y — та, чий верх останнім пройшов y. */
export const pageAt = (pages: ArrayLike<HTMLElement>, y: number) => {
  const i = lastAbove(pages, y);
  return i < 0 ? 0 : Number(pages[i]!.dataset.page);
};
