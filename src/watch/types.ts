/*
 * Плеєр аніме: спільні типи. Провайдери (Mikai, AnimeON) віддають команди з плеєрами,
 * блок «Перегляд» показує їх і вбудовує iframe самого плеєра (потоки не витягуємо).
 */

/** Плеєр-iframe. custom — свій плеєр користувача (шаблон або посилання, src/watch/custom-players.ts). */
export type PlayerKind = 'ashdi' | 'moon' | 'fenix' | 'custom';

/** Сайт, звідки взяли команду й посилання на плеєр. */
type WatchSite = 'mikai' | 'animeon' | 'custom';

export type WatchPlayer = {
  /** Унікальний у межах команди: `${site}:${kind}`. */
  id: string;
  kind: PlayerKind;
  site: WatchSite;
  label: string;
  noAds?: boolean;
  /** Номери серій, що є в цього плеєра. */
  episodes: number[];
  /** Адреса iframe для серії (у AnimeON — окремим запитом). null — серії немає. */
  src: (n: number) => Promise<string | null>;
  /** Не вбудовувати, а відкривати адресу в новій вкладці (свій плеєр: сайт забороняє iframe або це пост Telegram). */
  open?: boolean | ((url: string) => boolean);
};

export type WatchTeam = {
  /** Ключ для злиття однакових команд із різних сайтів: нормалізована назва + :sub. */
  id: string;
  name: string;
  avatar?: string;
  sub: boolean;
  players: WatchPlayer[];
};

/** Стан серії: pos — частка переглянутого (0..1), watched — зараховано (дійшли до ендингу). */
export type EpisodeState = { pos: number; watched: boolean };

export const PLAYER_NAMES: Record<PlayerKind, string> = {
  ashdi: 'Ashdi',
  moon: 'Moon',
  fenix: 'Fenix',
  custom: 'Свій плеєр',
};

export const SITE_NAMES: Record<WatchSite, string> = { mikai: 'Mikai', animeon: 'AnimeON', custom: 'Свій' };

/** Скільки серій у команди — за плеєром, у якого їх найбільше. */
export const teamEpisodes = (t: WatchTeam) => Math.max(0, ...t.players.map((p) => p.episodes.length));

/** Хости iframe, які вбудовуємо (лише https). Решту — не показуємо. */
const FRAME_HOSTS: Record<string, Exclude<PlayerKind, 'custom'>> = {
  'ashdi.vip': 'ashdi',
  'moonanime.art': 'moon',
  'moonanime.net': 'moon',
  'fenixplay.xyz': 'fenix',
};

/** Перевірити адресу плеєра: https і відомий хост; для Moon — увімкнути postMessage-API (?api=1) і вимкнути його автопропуск. */
export function safeFrameSrc(raw: string | null | undefined, kind: PlayerKind): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    // Свій плеєр: будь-яка https-адреса (iframe із sandbox — див. player-iframe.tsx).
    if (kind === 'custom') return u.protocol === 'https:' ? u.toString() : null;
    if (u.protocol !== 'https:' || FRAME_HOSTS[u.host] !== kind) return null;
    if (kind === 'moon') {
      u.searchParams.set('api', '1');
      // Moon сам пропускає опенінги (типово «opening: true», ma-skip.js resolveAutoskip, перевірено 2026-11-26) — тоді
      // вимикач «Пропускати опенінг сам» у нас нічого не вирішував. autoskip=none (параметр сильніший за збережене в Moon):
      // автопропуск лише наш, за нашими налаштуваннями; кнопку «Пропустити» Moon показує сам (див. moonOwn у watch-block).
      u.searchParams.set('autoskip', 'none');
    }
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * Підсвітка навколо плеєра (entrypoints/player-frame.content.ts ↔ PlayerFrame):
 * AMBIENT_MSG — з фрейму: {ready} | {w, h, rgb: рядок, по символу на байт RGB} | {off} (кадр недоступний) | {bar} (Moon)
 *   | {marks: {op?: {s, e}, ed?: {s, e}}} (Fenix: мітки з його смужки прокрутки, сек) | {hotkey: 'skip' | 'next'} (S / N у плеєрі)
 *   | {ui: px} (верх панелі плеєра від низу кадру, 0 — схована; лише на прохання {count, ui: true})
 *   | {ctl: 1|0, ms, ease} (панель самого плеєра показана/схована і її перехід — наші панелі в такт, MK 2026-11-30);
 * AMBIENT_REQ — з hikka.io у фрейм: {on: boolean} | {seek: сек} | {count: сек | null, segs, ui} (риска порогу зарахування, відрізки AniSkip, міряти панель)
 *   | {hold: 1} (миша на наших кнопках поверх плеєра — не ховати панель плеєра).
 */
export const AMBIENT_MSG = 'hikka-plus:ambient';
export const AMBIENT_REQ = 'hikka-plus:ambient-req';

/**
 * Поріг серії: at — з якої секунди зараховуємо; own — це мітка ендингу самого плеєра;
 * next — з якої секунди показувати «Наступна серія» / «Наступний сезон»; auto — чи можна перемикати самим (відлік).
 * Без міток ендингу поріг приблизний (10 % до кінця) і може припасти на сюжет: кнопка — лише в останню хвилину,
 * без автопереходу (MK 2026-11-26 21:20: «кнопка появилась, хотя аниме шло»).
 */
export type EdInfo = { ep: number; at: number; own: boolean; next: number; auto: boolean };
