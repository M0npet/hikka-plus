import { browser } from '#imports';

/**
 * Як часто фон перевіряє нове (серії в озвучках, розділи): спільні варіанти, підпис і перевірка значення зі сховища.
 */
export const CHECK_EVERY = [15, 30, 60, 180] as const;

/** Значення зі сховища або типове, якщо його немає чи воно не з варіантів (старі налаштування, ручні правки). */
export const pickEvery = (v: number | undefined, fallback: number): number =>
  (CHECK_EVERY as readonly number[]).includes(v ?? 0) ? v! : fallback;

/** «15 хв», «1 год», «3 год». */
export const everyLabel = (min: number) => (min < 60 ? `${min} хв` : `${min / 60} год`);

/** Будильник іноді спрацьовує трохи раніше за повний період — запас, щоб не пропустити перевірку. */
export const everyMs = (min: number) => (min - Math.min(5, min / 5)) * 60_000;

/**
 * Будильник фону з періодом `every` хв; той самий період — не чіпаємо (інакше відлік почнеться заново).
 * Перша перевірка — через `delay` хв: при запуску не заважаємо браузеру стартувати, а після зміни частоти перевірка
 * сама пропустить зайве за часом останньої.
 */
export async function syncAlarm(name: string, every: number, delay = 1) {
  const a = await browser.alarms.get(name);
  if (a?.periodInMinutes === every) return;
  await browser.alarms.create(name, { delayInMinutes: delay, periodInMinutes: every });
}
