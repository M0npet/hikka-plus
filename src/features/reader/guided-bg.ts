/*
 * Фон: панелі сторінки для «Камери по панелях» (guided-view.ts). Читалка показує сторінки звичайним <img> з чужих
 * сайтів — його пікселі сторінці недоступні (canvas «заражається»), тому сторінку для аналізу завантажує фон: тут
 * немає CORS для сайтів, на які є дозвіл. Аналіз теж тут — поза сторінкою hikka.io (окремий процес, як Worker):
 * декодування, зменшення до ANALYZE_SIDE і XY-розріз (panels.ts). Результат — кілька чисел; кеш за адресою.
 * Сайти картинок, яких немає в API_HOSTS, — лише з необов'язковим дозволом на них (просить вікно налаштувань);
 * без дозволу — відповідь `need`, а origin записуємо в `guidedNeedItem`, щоб налаштування показали кнопку.
 */
import { browser } from '#imports';
import { isAllowedUrl } from '../../core/hosts';
import { guidedNeedItem } from './guided-need';
import { ANALYZE_SIDE, findPanels, toGray, type Panel } from './panels';

export type PanelsRequest = { type: 'hp-panels'; url: string; rtl: boolean };
export type PanelsResponse = { p: Panel[] | null } | { need: string };

const MAX_BYTES = 15 * 1024 * 1024;
const cache = new Map<string, Panel[] | null>();
const CACHE_MAX = 300;

async function allowed(u: URL): Promise<boolean> {
  if (isAllowedUrl(u.href)) return true;
  try {
    return await browser.permissions.contains({ origins: [`${u.origin}/*`] });
  } catch {
    return false;
  }
}

async function analyze(blob: Blob, rtl: boolean): Promise<Panel[] | null> {
  const bmp = await createImageBitmap(blob);
  try {
    const k = Math.min(1, ANALYZE_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * k));
    const h = Math.max(1, Math.round(bmp.height * k));
    const ctx = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0, w, h);
    return findPanels(toGray(ctx.getImageData(0, 0, w, h).data, w, h), w, h, rtl);
  } finally {
    bmp.close();
  }
}

export async function panelsFor(msg: PanelsRequest): Promise<PanelsResponse> {
  const key = `${msg.rtl ? 1 : 0}${msg.url}`;
  if (cache.has(key)) return { p: cache.get(key)! };
  let blob: Blob;
  if (msg.url.startsWith('data:image/')) {
    blob = await (await fetch(msg.url)).blob();
  } else {
    let u: URL;
    try {
      u = new URL(msg.url);
    } catch {
      return { p: null };
    }
    if (u.protocol !== 'https:') return { p: null };
    if (!(await allowed(u))) {
      const need = await guidedNeedItem.getValue();
      if (!need.includes(u.origin)) await guidedNeedItem.setValue([u.origin, ...need].slice(0, 10));
      return { need: u.origin };
    }
    const res = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return { p: null };
    blob = await res.blob();
  }
  let p: Panel[] | null = null;
  if (blob.size <= MAX_BYTES) p = await analyze(blob, msg.rtl).catch(() => null);
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, p);
  return { p };
}
