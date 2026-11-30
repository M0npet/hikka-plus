/*
 * Лічильник розділів у списку Hikka — це КІЛЬКІСТЬ розділів по порядку, а не номер останнього (MK 2026-11-30, «Берсерк»:
 * у Hikka 14 = перші 14 розділів). Розходиться з номером лише там, де є пролог 0.xx: на manga.in.ua «Берсерк» починається
 * з 0.01–0.16, тож це позиції 1–16, а розділ 1 = 17. Без прологу позиція = номер, як і раніше.
 *  - Пролог — щонайменше два різні номери в [0, 1). Один «0» прологом не вважаємо (позиція 0 — у лічильник не йде).
 *  - Проміжні «10.5» окремими розділами Hikka не рахуємо, як і раніше: 10.5 → позиція 10.5 + пролог.
 */
const num = (s: string) => Number.parseFloat(String(s).replace(',', '.'));

/** Відсортовані номери прологу з усіх списків розділів ([] — прологу немає). */
export function prologueOf(lists: Iterable<readonly { number: string }[]>): number[] {
  const set = new Set<number>();
  for (const list of lists)
    for (const c of list) {
      const n = num(c.number);
      if (n >= 0 && n < 1) set.add(n);
    }
  return set.size >= 2 ? [...set].sort((a, b) => a - b) : [];
}

/** Позиція розділу з номером `n` у лічильнику Hikka (10.5 + пролог — дробова; 0 — не рахується). */
export function hikkaPos(n: number, pro: readonly number[]): number {
  if (!Number.isFinite(n)) return Number.NaN;
  if (n >= 1) return n + pro.length;
  let i = 0;
  while (i < pro.length && pro[i]! <= n) i++;
  return i;
}

/** Ключ прогресу розділу на позиції `i` (1…) у порядку Hikka: спершу пролог, потім 1, 2, … */
export const keyAtPos = (i: number, pro: readonly number[]) => (i <= pro.length ? String(pro[i - 1]) : String(i - pro.length));
