/**
 * VOC-ALL (каталог українського фандабу й фансабу, drbryanman.github.io/VOC-ALL): хто озвучив чи субтитрував аніме,
 * статус, скільки серій і де дивитись. Автор каталогу дозволив брати дані й сам збирає для нас стислий файл
 * `hikka_tiny.json` (ключ — slug Hikka). Файл тягне фон раз на добу (src/voc/voc-bg.ts), сторінка просить лише свій тайтл.
 */
import { browser } from '#imports';

export const VOC_URL = 'https://drbryanman.github.io/VOC-ALL/data/fallback/hikka_tiny.json';
const VOC_SITE = 'https://drbryanman.github.io/VOC-ALL/';
/** Посилання ведуть на сайт каталогу на GitHub Pages (так просив автор: інша адреса — тунель, що часто не працює). */
export const vocReleaseUrl = (id: number) => `${VOC_SITE}#/release/${id}`;
export const vocAnimeUrl = (id: number) => `${VOC_SITE}#/anime/${id}`;

export type VocTeam = { name: string; logo?: string };

export type VocRelease = {
  id: number;
  teams: VocTeam[];
  /** Як команда підписана в самому релізі, якщо інакше, ніж у довіднику (поле `n`). */
  shownName?: string;
  /** Назва версії релізу (поле `ver`), якщо їх кілька. */
  version?: string;
  /** Статус релізу так, як його пише каталог: «Завершено», «В процесі», «Закинуто»… */
  status: string;
  /** Скільки серій озвучено / субтитровано (рядок: буває «13 + 1»). */
  dub?: string;
  subs?: string;
  /** Чи є озвучка / субтитри. */
  isDub: boolean;
  isSub: boolean;
  /** Кількість голосів в озвучці. */
  voices?: number;
  /** Де дивитись — назви місць («Толока», «ТҐ», «Анітюб», «FEX»…). */
  where: string[];
  /** Прямі посилання, якщо є (лише https). */
  site?: string;
  fex?: string;
  /** Скільки роздач на торентах. */
  torrents?: number;
  /** Роздачі на Толоці (поле `tl`, лише https://toloka.to): посилання й назва роздачі («BDRip 1080p»), якщо є. */
  toloka: VocTorrent[];
  /** Дата останнього оновлення релізу в каталозі, YYYY-MM-DD. */
  updated?: string;
};

export type VocTorrent = { url: string; label?: string };

export type VocTitle = {
  /** id тайтлу в каталозі — для посилання на його сторінку. */
  id: number;
  /** Коли каталог зібрав файл (як у файлі). */
  at: string;
  releases: VocRelease[];
};

export type VocRequest = { type: 'hp-voc'; slug: string };

/** Релізи тайтлу з каталогу (null — тайтлу в каталозі немає або файл недоступний). */
export async function getVocTitle(slug: string): Promise<VocTitle | null> {
  const msg: VocRequest = { type: 'hp-voc', slug };
  return ((await browser.runtime.sendMessage(msg)) as VocTitle | null | undefined) ?? null;
}
