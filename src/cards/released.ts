/*
 * Скільки розділів вийшло на прив'язаному джерелі — для плашки «▶ N нових розділів» на картках манґи/ранобе (0.6.1).
 *
 *  - Запам'ятовуємо, коли користувач відкриває тайтл: активне джерело + обрана команда → найбільший номер розділу (`noteReleased`).
 *  - Оновлюємо лише те, що видно на сторінці зі статусом «Читаю» (`refreshReleased`, з content script): не частіше ніж раз на 3 год
 *    на тайтл, до 8 тайтлів за раз, одна вкладка за раз. Без прив'язки — нічого не знаємо, плашки немає.
 *  - Фонова перевірка «Нові розділи» (chapter-check.ts) оновлює ті самі записи своїм результатом (`applyReleased`) — без нових запитів.
 * Запити — ті самі, що й при відкритті тайтлу (через background, `credentials: 'omit'`); нових хостів немає.
 */
import { storage } from '#imports';
import { isRateLimit } from '../core/net';
import type { ReadKind } from '../core/page';
import { getSource } from '../sources/registry';
import { dropNotices, renumberByVolume, type Chapter, type ReadSource } from '../sources/types';
import { prologueOf } from '../core/hikka-scale';

/** `<manga|novel>:<slug>` → що вийшло. */
type Released = {
  /** Джерело, id тайтлу на ньому, команда ('' — усі). */
  s: string;
  id: string;
  t: string;
  /** Найбільший номер розділу (ціла частина). */
  n: number;
  /** Розділів прологу 0.xx — лічильник Hikka рахує їх по порядку (`hikka-scale.ts`): нових = n + p − прочитано. */
  p?: number;
  /** Дата останнього розділу (ms), якщо джерело віддає. */
  d?: number;
  /** Коли перевіряли. */
  at: number;
};
export type ReleasedMap = Record<string, Released>;

const TTL_MS = 3 * 3600_000;
const BATCH = 8;
const MAX = 400;
export const releasedItem = storage.defineItem<ReleasedMap>('local:hp:released', { fallback: {} });
/** Щоб кілька вкладок hikka.io не перевіряли одне й те саме одночасно. */
const lockItem = storage.defineItem<number>('local:hp:releasedLock', { fallback: 0 });

const bookKey = (kind: ReadKind, slug: string) => `${kind}:${slug}`;

/** Найбільший номер розділу й дата найновішого серед розділів команди. */
export function summarize(list: Chapter[], team: string): { n: number; d?: number } {
  let n = 0;
  let d = 0;
  for (const c of list) {
    if (team && c.team !== team) continue;
    const num = Math.floor(Number.parseFloat(String(c.number).replace(',', '.')));
    if (Number.isFinite(num) && num > n) n = num;
    if (c.date && c.date > d) d = c.date;
  }
  return d ? { n, d } : { n };
}

/** Найновіші розділи одним запитом, якщо джерело вміє (getLatest), інакше — весь список. */
export const latestChapters = async (src: ReadSource, id: string) =>
  dropNotices(src.getLatest ? await src.getLatest(id) : renumberByVolume(await src.getChapters(id)));

let queue: Promise<unknown> = Promise.resolve();
/** fn повертає null — нічого не змінилось, не пишемо. */
function patch(fn: (m: ReleasedMap) => ReleasedMap | null) {
  queue = queue
    .then(async () => {
      const m = fn({ ...(await releasedItem.getValue()) });
      if (!m) return;
      const keys = Object.keys(m);
      // Найдавніше перевірені — геть.
      const keep = keys.length > MAX ? keys.sort((a, b) => m[b]!.at - m[a]!.at).slice(0, MAX) : null;
      await releasedItem.setValue(keep ? Object.fromEntries(keep.map((k) => [k, m[k]!])) : m);
    })
    .catch(() => {});
  return queue;
}

/** Тайтл відкрито й розділи активного джерела завантажено. */
export function noteReleased(
  kind: ReadKind,
  slug: string,
  source: string,
  remoteId: string,
  team: string,
  chapters: Chapter[],
) {
  if (!chapters.length) return;
  const sum = summarize(chapters, team);
  if (!sum.n) return;
  const pro = prologueOf([chapters]).length;
  const key = bookKey(kind, slug);
  return patch((m) => {
    const p = m[key];
    if (
      p &&
      p.s === source &&
      p.id === remoteId &&
      p.t === team &&
      p.n === sum.n &&
      p.d === sum.d &&
      (p.p ?? 0) === pro &&
      Date.now() - p.at < 60_000
    )
      return null;
    m[key] = { s: source, id: remoteId, t: team, ...sum, ...(pro ? { p: pro } : {}), at: Date.now() };
    return m;
  });
}

/**
 * Фон (src/features/chapter-check.ts) уже отримав розділи тайтлів — оновлюємо й плашку тим самим результатом, без нових запитів.
 * Лише записи з тим самим джерелом, id і командою; `at` = зараз, тож content script цей тайтл 3 год не перепитує.
 */
export function applyReleased(rows: { key: string; s: string; id: string; t: string; n: number; d?: number }[]) {
  if (!rows.length) return Promise.resolve();
  const at = Date.now();
  return patch((m) => {
    let hit = false;
    for (const r of rows) {
      const p = m[r.key];
      if (!p || !r.n || p.s !== r.s || p.id !== r.id || p.t !== r.t) continue;
      m[r.key] = { ...p, n: r.n, ...(r.d ? { d: r.d } : {}), at };
      hit = true;
    }
    return hit ? m : null;
  });
}

let busy = false;

/** Перевірити застарілі тайтли «Читаю», які зараз видно на сторінці. */
export async function refreshReleased(keys: string[]) {
  if (busy || !keys.length) return;
  const m = await releasedItem.getValue();
  const now = Date.now();
  const stale = keys.filter((k) => m[k] && now - m[k].at > TTL_MS).slice(0, BATCH);
  if (!stale.length) return;
  if (now - (await lockItem.getValue()) < 60_000) return;
  busy = true;
  await lockItem.setValue(now);
  try {
    for (const key of stale) {
      const r = m[key]!;
      const src = getSource(r.s);
      let next: Released = { ...r, at: Date.now() };
      try {
        // Потрібен лише номер останнього розділу — джерела зі сторінками віддають найновіші одним запитом (getLatest):
        // у Martial Peak на UAManga 1 запит замість 39.
        if (src) {
          const sum = summarize(await latestChapters(src, r.id), r.t);
          if (sum.n) next = { ...next, ...sum }; // порожня відповідь (напр. лише платні нові розділи) — старе число не затираємо
        }
      } catch (e) {
        // 429 — сайт просить почекати: не позначаємо як перевірене, спробуємо після паузи
        // (поки вона триває, net.ts запитів до цього сайту не шле — решта тайтлів того ж джерела не добиває його).
        if (isRateLimit(e)) continue;
        /* сайт не відповів — спробуємо через 3 год, старе число лишаємо */
      }
      await patch((x) => (x[key] ? { ...x, [key]: next } : null));
    }
  } finally {
    busy = false;
    await lockItem.setValue(0);
  }
}
