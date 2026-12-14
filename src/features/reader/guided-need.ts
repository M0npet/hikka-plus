/** Origin-и сайтів картинок, на які «Камері по панелях» бракує дозволу (≤ 10): пише фон (guided-bg.ts), кнопку показують налаштування. */
import { storage } from '#imports';

export const guidedNeedItem = storage.defineItem<string[]>('local:hp:guidedNeed', { fallback: [] });
