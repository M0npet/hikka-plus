/*
 * Віджет «у списку» самої Hikka на сторінці тайтлу: лічильник «N / M» і кнопки «Прибрати …» / «Додати …».
 * Відмітка серії чи розділу — натисканням «Додати …» в цьому віджеті: запис іде від звичайного входу на сайті, без
 * нашого OAuth. Чужий DOM не змінюємо — лише читаємо число й натискаємо кнопку, як людина.
 * Віджет однаковий для аніме й манґи/ранобе: у hikka-next це один компонент (перевірено 2026-12-01).
 */

/** Лічильник віджета: перше «N / M» (або «N / ?») у тексті рядка. */
const COUNT = /(\d+)\s*\/\s*(?:\d+|\?)/;

function tracker() {
  for (const plus of document.querySelectorAll<HTMLButtonElement>('#content-left-side button[aria-label^="Додати "]')) {
    if (plus.disabled) continue;
    // Кнопки лежать поруч із лічильником: шукаємо найближчого предка, в тексті якого є «N / M».
    for (let row = plus.parentElement; row && row.id !== 'content-left-side'; row = row.parentElement) {
      const m = COUNT.exec(row.textContent ?? '');
      if (m) return { n: Number(m[1]), plus };
    }
  }
  return null;
}

/**
 * Серія ep переглянута: натиснути «Додати …», лише якщо віджет показує рівно ep − 1 і це число збігається з кешем Hikka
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
