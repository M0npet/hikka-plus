import type { HikkaTitle } from '../core/hikka';
import type { ReadKind } from '../core/page';

/** Тип контенту на джерелі — впливає на режим читалки за замовчуванням. */
export type ContentFormat = 'novel' | 'manga' | 'webtoon';

export interface RemoteTitle {
  id: string;
  title: string;
  altTitles: string[];
  cover?: string;
  format: ContentFormat;
  chapterCount?: number;
  year?: number;
  url: string;
  /** Автопідбір певен, що це той самий тайтл: посилання з блоку «Читати» на Hikka або назва майже збігається
   *  (≥ EXACT_MIN). Лише з таких прив'язок беремо український постер. */
  exact?: boolean;
}

export interface Chapter {
  id: string;
  volume: string | null;
  number: string;
  /** Номер, як на сайті, якщо `number` — наскрізний (сайт нумерує розділи заново в кожному томі). */
  shown?: string;
  /** Назва розділу, якщо є. */
  name?: string;
  team?: string;
  date?: number; // unix ms
  url: string;
}

export type ChapterContent =
  | { type: 'text'; html: string }
  | {
      type: 'images';
      /** `w`/`h` — розмір сторінки в пікселях, якщо джерело його віддає (UAManga): стрічка одразу має правильну висоту,
       *  не стрибає під час завантаження й точно повертається до місця, де зупинились. */
      pages: { id: string; url: (quality: ImageQualityHint) => string; w?: number; h?: number }[];
    };

export type ImageQualityHint = 'original' | 'high' | 'medium' | 'low';

/**
 * Джерело читання. Щоб додати сайт — реалізуй цей інтерфейс,
 * зареєструй у registry.ts і додай API-хост у core/hosts.ts.
 */
export interface ReadSource {
  id: string;
  name: string;
  kinds: ReadKind[];
  search(query: string, kind: ReadKind): Promise<RemoteTitle[]>;
  /** Спроба знайти тайтл автоматично (за посиланням із Hikka або за назвою). */
  autoMatch(title: HikkaTitle): Promise<RemoteTitle | null>;
  getTitle(id: string): Promise<RemoteTitle>;
  getChapters(titleId: string): Promise<Chapter[]>;
  /**
   * Лише найновіші розділи (один запит) — для плашок «▶ N нових розділів» (src/cards/released.ts), яким потрібен
   * тільки номер останнього. Є в джерел, що віддають розділи сторінками; інакше береться getChapters.
   */
  getLatest?(titleId: string): Promise<Chapter[]>;
  /** getLatest віддає весь список (manga.in.ua — один запит на все): неактивному джерелу не треба довантажувати повний. */
  latestIsFull?: boolean;
  getContent(chapter: Chapter): Promise<ChapterContent>;
}

/** Номер розділу для показу: як на сайті. */
export const chapterNo = (c: Pick<Chapter, 'number' | 'shown'>) => c.shown ?? c.number;

/**
 * Деякі сайти (напр. Бака) нумерують розділи заново в кожному томі: «Том 8 · Розділ 15».
 * Прогрес, «далі» і запис у Hikka рахуються за номером, тож такі розділи отримують
 * наскрізний номер 1..N (у порядку том → розділ), а номер із сайту лишається в `shown`.
 */
/** Назва, з якої видно, що це оголошення, а не розділ. */
const NOTICE = /^\s*(новина|новини|оголошення|анонс|важливо|notice|news|announcement)(?![\p{L}\p{N}])/iu;

/**
 * Прибрати з розділів оголошення, які сайти викладають як «розділ»: Honey Manga ставить новину команди розділом 999
 * («Розділ 999 — Новина», перевірено 2026-12-07) — інакше «Продовжити · Розділ 999» і «прочитано 24 з 25».
 * Відкидаємо, коли назва — оголошення, або номер — 999 / 9999 / 99999 і він відірваний від решти (більш ніж удвічі
 * за попередній найбільший і на 50+ далі): справжній розділ 999 у довгих серіях стоїть поруч із 998.
 */
export function dropNotices(list: Chapter[]): Chapter[] {
  const num = (c: Chapter) => Number.parseFloat(String(c.number ?? '').replace(',', '.'));
  const filler = (n: number) => n === 999 || n === 9999 || n === 99999;
  const rest = list.filter((c) => !filler(num(c)));
  const max = rest.reduce((m, c) => (Number.isFinite(num(c)) && num(c) > m ? num(c) : m), 0);
  const out = list.filter((c) => {
    if (c.name && NOTICE.test(c.name)) return false;
    const n = num(c);
    return !(filler(n) && n > max * 2 && n - max >= 50);
  });
  return out.length === list.length ? list : out;
}

export function renumberByVolume(list: Chapter[]): Chapter[] {
  const num = (s: string | null | undefined) => Number.parseFloat(String(s ?? '0').replace(',', '.')) || 0;
  const volOf = new Map<number, string | null>();
  let restarts = false;
  for (const c of list) {
    const n = num(c.number);
    if (volOf.has(n) && volOf.get(n) !== c.volume) {
      restarts = true;
      break;
    }
    volOf.set(n, c.volume);
  }
  if (!restarts) return list;
  const sorted = [...list].sort((a, b) => num(a.volume) - num(b.volume) || num(a.number) - num(b.number));
  const seq = new Map<string, number>();
  return sorted.map((c) => {
    const k = `${num(c.volume)}:${num(c.number)}`;
    if (!seq.has(k)) seq.set(k, seq.size + 1);
    return { ...c, number: String(seq.get(k)), shown: c.number };
  });
}

export function chapterLabel(c: Pick<Chapter, 'volume' | 'number' | 'shown' | 'name'>): string {
  const base = `${c.volume ? `Том ${c.volume} · ` : ''}Розділ ${chapterNo(c)}`;
  return c.name ? `${base}: ${c.name}` : base;
}
