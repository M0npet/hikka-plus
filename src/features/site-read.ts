/*
 * Розділ прочитано в нашій читалці → «+1» у віджеті «у списку» самої Hikka на сторінці тайтлу, як для аніме
 * (src/watch/site-tracker.ts; MK 2026-12-01 01:51: «может его сделать по аналогии с аниме?»). Запис іде від звичайного
 * входу на сайті, без нашого OAuth. Лише коли віджет показує рівно n − 1 і це число збігається з кешем Hikka (`readGet`
 * через міст, READ_COUNT_EVENT `ct\nslug\nN\nlisted`). Стрибок на кілька розділів, тайтл не в списку — як раніше, OAuth.
 */
import { READ_COUNT_EVENT } from '../core/bridge';
import type { ReadKind } from '../core/page';
import { advanceSiteReader } from '../watch/site-tracker';
import { autoSyncItem } from './hikka-sync';

const last = { ct: '', slug: '', n: -1, listed: false };
let listening = false;

/** Слухати лічильник віджета Hikka (один раз на content script). */
export function watchSiteRead() {
  if (listening) return;
  listening = true;
  document.addEventListener(READ_COUNT_EVENT, (e) => {
    const d = (e as CustomEvent<unknown>).detail;
    if (typeof d !== 'string') return;
    const [ct = '', slug = '', n, listed] = d.split('\n');
    Object.assign(last, { ct, slug, n: Number(n) || 0, listed: listed === '1' });
  });
}

/** Прочитано до позиції n лічильника Hikka: натиснути «+1» віджета Hikka, якщо можна. true — натиснули. */
export async function trySiteRead(kind: ReadKind, slug: string, n: number): Promise<boolean> {
  if (last.slug !== slug || (last.ct && last.ct !== kind) || !last.listed) return false;
  if (!(await autoSyncItem.getValue())) return false;
  if (!advanceSiteReader(n, last.n)) return false;
  last.n = n;
  return true;
}
