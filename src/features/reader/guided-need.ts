import { defineItem } from '../../core/item';
/** Origin-и сайтів картинок, на які «Камері по панелях» бракує дозволу (≤ 10): пише фон (guided-bg.ts), кнопку показують налаштування. */

export const guidedNeedItem = defineItem<string[]>('local:hp:guidedNeed', { fallback: [] });
