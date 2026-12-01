/*
 * Віджет «у списку» самої Hikka на сторінці аніме: лічильник серій і його кнопка «+1» (MK 2026-11-29 20:47: «иди смотри
 * как в фючерс это устроено»). Hikka Features (MIT, utils/hikka-tracker.ts) відмічає серію саме так — натискає «+1»
 * Hikka: запис іде від звичайного входу на сайті, без нашого OAuth. Селектор — як у них (оновлювали 2026-11-29).
 * Чужий DOM не змінюємо — лише читаємо число й натискаємо кнопку, як людина.
 */
const TRACKER = '#content-left-side > div > div:nth-of-type(2) > div:nth-of-type(2) > div:nth-of-type(2)';

/** Число лічильника в рядку віджета (`<p><svg/><span><span>N</span>/M …</span></p>`). */
const numIn = (row: Element | null | undefined) => {
  const v = row?.querySelector('span span')?.firstChild?.nodeValue;
  const n = v ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * Віджет однаковий для аніме й манґи/ранобе (у hikka-next — один компонент: число серій/розділів і кнопки
 * «Прибрати …» / «Додати …», 2026-12-01). Спершу — кнопка за підписом «Додати …» у лівій колонці, запасний — селектор
 * Hikka Features.
 */
function tracker() {
  for (const plus of document.querySelectorAll<HTMLButtonElement>('#content-left-side button[aria-label^="Додати "]')) {
    const row = plus.parentElement?.parentElement; // кнопки → рядок віджета
    const n = numIn(row);
    if (n !== null && !plus.disabled) return { n, plus };
  }
  const root = document.querySelector<HTMLElement>(TRACKER);
  const plus = root?.querySelector<HTMLButtonElement>('button:nth-of-type(2)');
  const n = numIn(root);
  if (!root || n === null || !plus || plus.disabled) return null;
  return { n, plus };
}

/**
 * Серія ep переглянута: натиснути «+1» Hikka, лише якщо віджет показує рівно ep − 1 і це число збігається з кешем Hikka
 * (known — `watchGet` через міст), — тобто ми точно бачимо віджет цього тайтлу. true — натиснули.
 */
export function advanceSiteTracker(ep: number, known: number): boolean {
  if (ep < 1 || known !== ep - 1) return false;
  const t = tracker();
  if (!t || t.n !== known) return false;
  t.plus.click();
  return true;
}

/** Те саме для манґи/ранобе: прочитано до позиції n у лічильнику Hikka (по порядку) — «+1», лише коли віджет показує n − 1. */
export const advanceSiteReader = advanceSiteTracker;
