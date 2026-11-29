/*
 * Віджет «у списку» самої Hikka на сторінці аніме: лічильник серій і його кнопка «+1» (MK 2026-11-29 20:47: «иди смотри
 * как в фючерс это устроено»). Hikka Features (MIT, utils/hikka-tracker.ts) відмічає серію саме так — натискає «+1»
 * Hikka: запис іде від звичайного входу на сайті, без нашого OAuth. Селектор — як у них (оновлювали 2026-11-29).
 * Чужий DOM не змінюємо — лише читаємо число й натискаємо кнопку, як людина.
 */
const TRACKER = '#content-left-side > div > div:nth-of-type(2) > div:nth-of-type(2) > div:nth-of-type(2)';

function tracker() {
  const root = document.querySelector<HTMLElement>(TRACKER);
  const value = root?.querySelector('span span')?.firstChild?.nodeValue;
  const plus = root?.querySelector<HTMLButtonElement>('button:nth-of-type(2)');
  if (!root || !value || !plus || plus.disabled) return null;
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? { n, plus } : null;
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
