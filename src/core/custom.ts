/*
 * Свої джерела користувача (MK 2026-11-29 17:20): плеєри аніме й сайти манґи/манхви/ранобе, яких немає в розширенні.
 * Лише ДАНІ (адреси-шаблони й CSS-селектори), жодного чужого коду: AMO/CWS забороняють віддалений код.
 *
 * - Шаблон плеєра (`AnimeTemplate`): адреса з {mal_id} / {slug} / {ep}… — для всіх тайтлів (вікно налаштувань, «Плеєр»).
 * - Свій плеєр тайтлу (`TitlePlayer`): список посилань на серії для одного аніме (кнопка «+ Свій плеєр» у блоці «Перегляд»).
 *   Посилання на пост Telegram — кнопкою «Відкрити в Telegram» (віджет t.me повні серії не показує: «Media is too big»,
 *   перевірено 2026-11-29).
 * - Сайт читання (`CustomSourceDef`): пошук, список розділів і сторінки описано селекторами → src/sources/custom.ts.
 *   Запити до сайту — через background, лише після дозволу на його адресу (optional host permission, `customAllowed`).
 *
 * Шаблони й сайти — `local:hp:custom` + між пристроями `sync:hp:custom` (новіший перемагає, якщо влазить у 8 КБ);
 * свої плеєри тайтлів — лише локально (`local:hp:titlePlayers`), бо списки серій великі.
 */
import { browser, storage } from '#imports';
import type { ReadKind } from './page';
import { syncOn } from './sync-flag';

export interface AnimeTemplate {
  id: string;
  name: string;
  /** https-адреса з підстановками (TEMPLATE_VARS). */
  url: string;
  /** Субтитри (інакше — озвучка). */
  sub?: boolean;
  /** Сайт не дозволяє вбудовувати себе — кнопкою «Відкрити» в новій вкладці. */
  open?: boolean;
}

export interface TitlePlayer {
  id: string;
  name: string;
  /** Рядки, як їх ввів користувач: посилання на серії підряд, «N посилання» або один шаблон з {ep}. */
  lines: string;
  sub?: boolean;
  open?: boolean;
}

/**
 * Опис сайту читання. Поле («field») — «селектор» (текст елемента), «селектор@атрибут» або «@атрибут» (сам елемент);
 * порожнє — текст самого елемента. Адреси — відносно сторінки.
 */
export interface CustomSourceDef {
  id: string;
  name: string;
  kind: ReadKind;
  /** manga — посторінково, webtoon — стрічка (манхва), novel — текст. */
  format: 'manga' | 'webtoon' | 'novel';
  /** Адреса сайту (origin), напр. https://example.com. */
  site: string;
  /** Адреса пошуку з {q}. */
  search: string;
  /** Селектор одного результату пошуку. */
  item: string;
  itemTitle?: string;
  itemLink?: string;
  itemCover?: string;
  /** Селектор одного розділу на сторінці тайтлу. */
  chapter: string;
  chapterLink?: string;
  chapterName?: string;
  /** Сторінки розділу (манґа): поле картинки, напр. «.reader img@data-src». */
  pages?: string;
  /** Текст розділу (ранобе): селектор контейнера. */
  text?: string;
}

export interface CustomData {
  players: AnimeTemplate[];
  sources: CustomSourceDef[];
  u: number;
}

export const TEMPLATE_VARS = [
  '{mal_id}',
  '{slug}',
  '{ep}',
  '{ep2}',
  '{ep3}',
  '{title_en}',
  '{title_ja}',
  '{title_ua}',
] as const;

const EMPTY: CustomData = { players: [], sources: [], u: 0 };
const localItem = storage.defineItem<CustomData>('local:hp:custom', { fallback: EMPTY });
const SYNC_KEY = 'sync:hp:custom' as const;
/** storage.sync: ≤ 8192 байти на ключ (QUOTA_BYTES_PER_ITEM) — з запасом. */
const SYNC_MAX = 7800;
export const titlePlayersItem = storage.defineItem<Record<string, TitlePlayer[]>>('local:hp:titlePlayers', {
  fallback: {},
});

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const opt = (v: unknown, max = 500) => str(v, max) || undefined;

/** https-адреса або null. */
export function httpsUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && u.hostname ? u : null;
  } catch {
    return null;
  }
}

export const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Перевірити й почистити шаблон плеєра (з форми, імпорту чи sync). null — не годиться. */
export function cleanTemplate(v: unknown): AnimeTemplate | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const url = str(o.url, 1000);
  if (!str(o.name) || !httpsUrl(url.replace(/\{[a-z_0-9]+\}/g, '1'))) return null;
  return {
    id: str(o.id, 40) || newId('p'),
    name: str(o.name, 60),
    url,
    sub: o.sub === true || undefined,
    open: o.open === true || undefined,
  };
}

/** Перевірити й почистити опис сайту. null — бракує обов'язкового. */
export function cleanSource(v: unknown): CustomSourceDef | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const site = httpsUrl(str(o.site));
  const kind: ReadKind = o.kind === 'novel' ? 'novel' : 'manga';
  const format = kind === 'novel' ? 'novel' : o.format === 'webtoon' ? 'webtoon' : 'manga';
  const def: CustomSourceDef = {
    id: str(o.id, 40) || newId('c'),
    name: str(o.name, 60),
    kind,
    format,
    site: site?.origin ?? '',
    search: str(o.search, 1000),
    item: str(o.item),
    itemTitle: opt(o.itemTitle),
    itemLink: opt(o.itemLink),
    itemCover: opt(o.itemCover),
    chapter: str(o.chapter),
    chapterLink: opt(o.chapterLink),
    chapterName: opt(o.chapterName),
    pages: kind === 'manga' ? opt(o.pages) : undefined,
    text: kind === 'novel' ? opt(o.text) : undefined,
  };
  // Пошук — на тому ж сайті (дозвіл даємо на одну адресу).
  const search = httpsUrl(def.search.replace('{q}', 'x'));
  if (!def.name || !site || !search || search.origin !== def.site || !def.search.includes('{q}')) return null;
  if (!def.item || !def.chapter || !(def.pages || def.text)) return null;
  // id своїх джерел — з префіксом, щоб не збігтися з вбудованими (zenko, baka…).
  if (!/^c[a-z0-9]+$/.test(def.id)) def.id = newId('c');
  return def;
}

const norm = (v: Partial<CustomData> | null | undefined): CustomData => ({
  players: (Array.isArray(v?.players) ? v.players : [])
    .map(cleanTemplate)
    .filter((x): x is AnimeTemplate => !!x)
    .slice(0, 20),
  sources: (Array.isArray(v?.sources) ? v.sources : [])
    .map(cleanSource)
    .filter((x): x is CustomSourceDef => !!x)
    .slice(0, 20),
  u: typeof v?.u === 'number' ? v.u : 0,
});

let cur: CustomData = EMPTY;
export const customData = () => cur;

export async function initCustom(): Promise<CustomData> {
  try {
    cur = norm(await localItem.getValue());
    if (await syncOn()) {
      const rec = norm(await storage.getItem<CustomData>(SYNC_KEY));
      if (rec.u > cur.u) {
        cur = rec;
        await localItem.setValue(rec);
      }
    }
  } catch (e) {
    console.warn('[Hikka Plus] custom sources', e);
  }
  return cur;
}

export function watchCustom(cb: (d: CustomData) => void) {
  const unLocal = localItem.watch((v) => {
    cur = norm(v);
    cb(cur);
  });
  const unSync = storage.watch<CustomData>(SYNC_KEY, async (v) => {
    if (!v || !(await syncOn())) return;
    const rec = norm(v);
    if (rec.u > cur.u) await localItem.setValue(rec);
  });
  return () => {
    unLocal();
    unSync();
  };
}

export async function setCustom(fn: (d: CustomData) => Omit<CustomData, 'u'>) {
  cur = norm({ ...fn(norm(await localItem.getValue())), u: Date.now() });
  await localItem.setValue(cur);
  if ((await syncOn()) && JSON.stringify(cur).length <= SYNC_MAX) await storage.setItem(SYNC_KEY, cur).catch(() => {});
}

/** Дозвіл на сайт джерела (optional host permission). */
export const siteOrigins = (site: string) => [`${new URL(site).origin}/*`];

/**
 * Background: чи можна робити запит на цю адресу як до свого джерела — сайт є серед своїх і користувач дав на нього дозвіл.
 * Лише https і лише origin одного зі своїх сайтів.
 */
export async function customAllowed(url: string): Promise<boolean> {
  const u = httpsUrl(url);
  if (!u) return false;
  const { sources } = norm(await localItem.getValue());
  if (!sources.some((s) => s.site === u.origin)) return false;
  try {
    return await browser.permissions.contains({ origins: [`${u.origin}/*`] });
  } catch {
    return false;
  }
}

/** Посилання на пост Telegram — вбудувати не можна, лише відкрити. */
export const isTelegram = (url: string) => /^https:\/\/(t\.me|telegram\.me)\//i.test(url.trim());
