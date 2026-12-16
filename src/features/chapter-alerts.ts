/*
 * Нові розділи в нашій читалці — як «Нові серії в озвучках» (src/watch/dub-alerts.ts).
 *
 * Що стежимо: тайтли манґи/ранобе, які користувач читав у нашій читалці (є прогрес), — до MAX_TRACK; джерело й команда —
 * ті, що обрані в блоці «Розділи». Content script при відкритті тайтлу записує `local:hp:chaps[<kind>:<slug>]`
 * (джерело, id на ньому, команда, найбільший номер розділу); `seen` = те саме число. Фон раз на `chapEvery` хв (налаштування) питає
 * джерело (src/features/chapter-check.ts) і, якщо розділів більше, оновлює `n` → число на іконці (разом з озвучками) і,
 * за бажанням, сповіщення браузера.
 * Лише джерела, де найновіші розділи — один запит: з getLatest (UAManga, Honey Manga, Бака, manga.in.ua — POST за news_id
 * з адреси, перевірено 2026-11-27) і ONE_REQUEST (весь список — один JSON). Решта — кілька запитів на тайтл, у фоні їх не смикаємо.
 * Модуль без імпорту джерел — його тягне вікно налаштувань.
 */
import { pickEvery } from '../core/check-every';
import { storage } from '#imports';
import { markSeen, unread, type NewsCounter } from '../core/news';
import type { ReadKind } from '../core/page';

export type ChapTrack = NewsCounter & {
  /** Назва тайтлу (з Hikka). */
  name: string;
  kind: ReadKind;
  /** Джерело (id), його назва для показу, id тайтлу на ньому, команда ('' — усі). */
  s: string;
  sn: string;
  id: string;
  t: string;
  /** Коли користувач востаннє відкривав тайтл. (`n` — найбільший номер розділу, `seen`, `nu`, `nf` — NewsCounter.) */
  at: number;
  /** Постер тайтлу з Hikka — для пунктів сповіщень (src/ui/notes-list.tsx). */
  img?: string;
};

/** `<kind>:<slug>` → що стежимо. */
export type ChapMap = Record<string, ChapTrack>;

export type ChapPrefs = {
  on: boolean;
  badge: boolean;
  notify: boolean;
  /** Як часто перевіряти, хв (`CHECK_EVERY`); немає — `DEFAULT_CHAP_EVERY`. */
  every?: number;
  /** Пункти в списку «Сповіщення» самої Hikka (src/ui/notes-list.tsx); немає — увімкнено. */
  hikka?: boolean;
};

export const DEFAULT_CHAP_PREFS: ChapPrefs = { on: true, badge: true, notify: false };
export const MAX_CHAP_TRACK = 40;
/** Розділи виходять рідше за серії, а запити йдуть на різні сайти, — типово раз на годину. */
export const DEFAULT_CHAP_EVERY = 60;
export const chapEvery = (p: Pick<ChapPrefs, 'every'>): number => pickEvery(p.every, DEFAULT_CHAP_EVERY);
/** Джерела без getLatest, у яких увесь список розділів — один JSON-запит. */
export const ONE_REQUEST = new Set(['zenko', 'dgmanga']);
/** Тайтл без нових розділів і без заходів так довго — перестаємо стежити. */
const STALE_MS = 90 * 86_400_000;

/** v1 → v2: непрочитане стає новиною (`nf`), щоб лишилось у списку сповіщень і після прочитання. */
export function migrateChapsV1(old: ChapMap | null): ChapMap {
  const out: ChapMap = {};
  for (const [k, t] of Object.entries(old ?? {})) {
    if (!t || typeof t !== 'object') continue;
    out[k] = t.nf === undefined && t.n > t.seen ? { ...t, nf: t.seen + 1 } : t;
  }
  return out;
}

export const chapsItem = storage.defineItem<ChapMap>('local:hp:chaps', {
  fallback: {},
  version: 2,
  migrations: { 2: migrateChapsV1 },
});
export const chapPrefsItem = storage.defineItem<ChapPrefs>('local:hp:chapPrefs', { fallback: DEFAULT_CHAP_PREFS });
export const chapCheckItem = storage.defineItem<number>('local:hp:chapCheck', { fallback: 0 });

export const getChapPrefs = async (): Promise<ChapPrefs> => ({
  ...DEFAULT_CHAP_PREFS,
  ...(await chapPrefsItem.getValue()),
});

export const chapNew = unread;
export const chapNewTotal = (m: ChapMap) => Object.values(m).reduce((s, t) => s + chapNew(t), 0);
export const chapUrl = (key: string) => {
  const i = key.indexOf(':');
  return `https://hikka.io/${key.slice(0, i)}/${encodeURIComponent(key.slice(i + 1))}`;
};

let queue: Promise<unknown> = Promise.resolve();
export function updateChaps(fn: (m: ChapMap) => ChapMap): Promise<void> {
  const next = queue.then(async () => {
    const cur = await chapsItem.getValue();
    const nx = fn(structuredClone(cur));
    // Без змін — без запису (як updateDubs): фонова перевірка без нових розділів не будить слухачів і значок.
    if (JSON.stringify(nx) !== JSON.stringify(cur)) await chapsItem.setValue(nx);
  });
  queue = next.catch(() => {});
  return next;
}

export function pruneChaps(m: ChapMap, now = Date.now()): ChapMap {
  const live = Object.entries(m).filter(([, t]) => now - Math.max(t.at, t.nu) < STALE_MS);
  live.sort(([, a], [, b]) => Math.max(b.at, b.nu) - Math.max(a.at, a.nu));
  return Object.fromEntries(live.slice(0, MAX_CHAP_TRACK));
}

/** Content script: тайтл відкрито, розділи активного джерела завантажено, користувач уже читав у нашій читалці. */
export async function noteChapSeen(kind: ReadKind, slug: string, t: Omit<ChapTrack, 'kind' | 'seen' | 'at' | 'nu'>) {
  if (!t.n || !(await getChapPrefs()).on) return;
  const key = `${kind}:${slug}`;
  const now = Date.now();
  await updateChaps((m) => {
    const cur = m[key];
    const img = t.img && /^https:\/\//.test(t.img) ? t.img : cur?.img;
    const same = cur && cur.s === t.s && cur.id === t.id && cur.t === t.t;
    // Те саме й щойно записане — не смикаємо сховище (стан тайтлу оновлюється часто).
    if (same && cur.n === t.n && cur.seen === t.n && cur.img === img && now - cur.at < 60_000) return m;
    m[key] = { ...t, img, kind, seen: t.n, at: now, nu: same && cur.n === t.n ? cur.nu : now };
    // Остання новина того ж джерела лишається в списку (тьмяною), доки не прийде наступна.
    if (same && cur.nf && cur.n === t.n) m[key].nf = cur.nf;
    return pruneChaps(m, now);
  });
}

/** Дописати постер запису, що стежиться з версії без постерів. */
export const setChapImg = (key: string, img: string) =>
  updateChaps((m) => {
    if (m[key] && /^https:\/\//.test(img)) m[key].img = img;
    return m;
  });

/** Усі новини розділів побачено (лишаються в списку тьмяними). */
export const markChapsSeen = (key?: string) =>
  updateChaps((m) => {
    for (const [k, t] of Object.entries(m)) if (!key || k === key) m[k] = markSeen(t);
    return m;
  });

export const forgetChap = (key: string) =>
  updateChaps((m) => {
    delete m[key];
    return m;
  });

export type ChapCheckRequest = { type: 'hp-chaps'; op: 'check' };
export type ChapCheckResult = { ok: boolean; found: number; error?: string };
