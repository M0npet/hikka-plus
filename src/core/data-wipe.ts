/*
 * Браузер, що видаляє куки й дані сайтів при закритті (LibreWolf за замовчуванням, Firefox/Chrome/Brave з такою
 * галочкою, Mullvad Browser) — MK 2026-12-01 06:39: попередити й дати швидко додати виняток.
 * Що ламається: після перезапуску ви не ввійшли на hikka.io → «+1» у віджеті Hikka не спрацьовує, Hikka просить увійти.
 *
 * Як помічаємо (без нових дозволів):
 * - hikka.io: content script кладе в localStorage сайту мітку `hikka-plus:alive` = номер сеансу браузера, а в сховище
 *   розширення — що мітка вже ставилась (`local:hp:siteSeen`). Мітки немає, хоча ставили, — дані сайту стерто.
 *   Мітка пережила перезапуск (номер сеансу інший) — виняток працює, попередження знімаємо.
 * - Саме сховище розширення: фон на runtime.onStartup не бачить `local:hp:alive`, хоча свідок у storage.sync
 *   (`sync:hp:alive`, його очищення даних сайтів не чіпає) є.
 * - LibreWolf / Mullvad Browser (runtime.getBrowserInfo, лише Firefox) — порада одразу після встановлення.
 */
import { browser, storage } from '#imports';

/** Номер сеансу браузера (час runtime.onStartup / onInstalled). */
export const aliveItem = storage.defineItem<{ s: number } | null>('local:hp:alive', { fallback: null });
const aliveSyncItem = storage.defineItem<number | null>('sync:hp:alive', { fallback: null });
/** На hikka.io мітку вже ставили. */
const siteSeenItem = storage.defineItem<boolean>('local:hp:siteSeen', { fallback: false });

export type Wipe = {
  /** Стерто дані hikka.io. */
  site?: 1;
  /** Стерто сховище розширення. */
  ext?: 1;
  /** Браузер, що чистить за замовчуванням (порада після встановлення). */
  tip?: string;
  /** Коли помітили востаннє. */
  at: number;
  /** «Готово»/«×» — до цього часу не показувати. */
  hide?: number;
};
export const wipeItem = storage.defineItem<Wipe | null>('local:hp:wipe', { fallback: null });

export const SITE_KEY = 'hikka-plus:alive';
/** Браузери, які за замовчуванням видаляють куки й дані сайтів при закритті. */
const CLEARING_BROWSERS = ['LibreWolf', 'Mullvad Browser'];

export const wipeVisible = (w: Wipe | null | undefined): w is Wipe =>
  !!w && !!(w.site || w.ext || w.tip) && w.at > (w.hide ?? 0);

async function flag(patch: Partial<Wipe>) {
  const old = await wipeItem.getValue();
  await wipeItem.setValue({ ...old, ...patch, at: Date.now() });
}

export const hideWipe = async () => {
  const w = await wipeItem.getValue();
  if (w) await wipeItem.setValue({ ...w, hide: Date.now() });
};

/** Фон: встановлення / оновлення. */
export async function noteInstall(reason: string) {
  const s = Date.now();
  await aliveItem.setValue({ s });
  await aliveSyncItem.setValue(s).catch(() => {});
  if (reason !== 'install') return;
  const info = await (browser.runtime as { getBrowserInfo?: () => Promise<{ name: string }> })
    .getBrowserInfo?.()
    .catch(() => null);
  if (info && CLEARING_BROWSERS.includes(info.name)) await flag({ tip: info.name });
}

/** Фон: runtime.onStartup — новий сеанс браузера. */
export async function noteStartup() {
  const [alive, witness] = await Promise.all([aliveItem.getValue(), aliveSyncItem.getValue().catch(() => null)]);
  if (!alive && witness) await flag({ ext: 1 });
  else if (alive) {
    // Сховище пережило перезапуск — попередження про нього знімаємо.
    const w = await wipeItem.getValue();
    if (w?.ext) await wipeItem.setValue(w.site || w.tip ? { ...w, ext: undefined } : null);
  }
  const s = Date.now();
  await aliveItem.setValue({ s });
  await aliveSyncItem.setValue(s).catch(() => {});
}

/** Content script на hikka.io: чи пережили дані сайту закриття браузера. */
export async function checkSiteWipe() {
  let mark: string | null;
  try {
    mark = localStorage.getItem(SITE_KEY);
  } catch {
    return; // localStorage заблоковано — нічого не знаємо
  }
  const [alive, seen, w] = await Promise.all([aliveItem.getValue(), siteSeenItem.getValue(), wipeItem.getValue()]);
  const s = String(alive?.s ?? 0);
  if (seen && !mark) await flag({ site: 1 });
  else if (mark && mark !== s && (w?.site || w?.tip)) {
    // Мітка з минулого сеансу на місці — дані hikka.io більше не стирають (додали виняток).
    const rest = { ...w, site: undefined, tip: undefined };
    await wipeItem.setValue(rest.ext ? rest : null);
  }
  if (mark !== s) {
    try {
      localStorage.setItem(SITE_KEY, s);
    } catch {
      /* немає місця — не страшно */
    }
  }
  if (!seen) await siteSeenItem.setValue(true);
}
