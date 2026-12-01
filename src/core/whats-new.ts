/*
 * «Що нового» після оновлення: що додано в новій версії.
 * Список змін — тут, у пакеті (віддалено код/тексти не тягнемо). Фон на runtime.onInstalled (reason: update) записує,
 * з якої версії оновились; показ — картка вгорі вікна по іконці і маленька плашка на hikka.io (раз), повний список —
 * у налаштуваннях («Дані» → «Що нового»). Вимикач — `local:hp:whatsNewOn`.
 * Додаючи версію: новий запис НАГОРУ CHANGELOG, коротко й для людей (що з'явилось / що стало краще), українською.
 */
import { storage } from '#imports';

export type ChangelogEntry = { version: string; date: string; items: string[] };

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.7.8',
    date: '2026-12-01',
    items: [
      'Під капотом: код плеєра й читалки впорядковано й покрито тестами — усе працює як раніше, а нове додаватиметься швидше й надійніше.',
    ],
  },
  {
    version: '0.7.7',
    date: '2026-12-01',
    items: [
      'Вхід у Hikka через Hikka Plus тимчасово вимкнено. Серії й розділи підряд і далі відмічаються в Hikka кнопкою «+1» у віджеті на сторінці тайтлу.',
    ],
  },
  {
    version: '0.7.6',
    date: '2026-12-01',
    items: ['У меню «Озвучка» плеєри команди — кнопки: натисніть, і одразу ввімкнеться ця команда в цьому плеєрі.'],
  },
  {
    version: '0.7.5',
    date: '2026-12-01',
    items: ['Українські постери з manga.in.ua — справжні обкладинки, а не картки з назвою сайту.'],
  },
  {
    version: '0.7.4',
    date: '2026-12-01',
    items: [
      "Плашки «▶ N нових розділів» і українські постери манґи та ранобе з'являються в каталозі й списках одразу — не треба спершу відкривати тайтл.",
      "Панелі поверх плеєра з'являються й ховаються разом із панеллю самого плеєра.",
      'У меню «Озвучка» видно, в яких плеєрах є кожна команда.',
      'Прочитаний розділ відмічається в Hikka і без входу через Hikka Plus: натискаємо «+1» у віджеті Hikka на сторінці, як для серій.',
      'Якщо браузер (напр. LibreWolf) видаляє дані hikka.io при закритті й ви щоразу виходите з Hikka — підкажемо, як за 10 секунд додати hikka.io у винятки.',
    ],
  },
  {
    version: '0.7.3',
    date: '2026-11-30',
    items: [
      'Розділи з прологом 0.xx (напр. «Берсерк» на manga.in.ua) рахуються з Hikka по порядку: 14 у Hikka — це перші 14 розділів, а не пролог і ще 1–14.',
    ],
  },
  {
    version: '0.7.2',
    date: '2026-11-29',
    items: [
      'Переглянута серія відмічається в Hikka і без входу через Hikka Plus: натискаємо «+1» у віджеті Hikka на сторінці.',
    ],
  },
  {
    version: '0.7.1',
    date: '2026-11-29',
    items: [
      'Після оновлення показуємо, що нового: картка у вікні по іконці й плашка на hikka.io (вимикається в «Дані» → «Що нового»).',
      'Серії, переглянуті до входу в Hikka, тепер дописуються в лічильник Hikka, щойно ви підключите «Відмічати в Hikka».',
      'Кнопки поверх плеєра більше не налазять одна на одну у вузькій колонці й на телефоні.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-11-29',
    items: [
      '«+ Свій плеєр» на сторінці аніме: посилання на серії з будь-якого сайту, шаблон з {ep} або канал чи гілка Telegram (кнопкою «Дивитись у Telegram»).',
      'Посилання на Ashdi, Moon чи Fenix у своєму плеєрі працюють як звичайні: позиція, мітки опенінгу й ендингу, підсвітка.',
      'Свої плеєри для всіх аніме — шаблоном сайту з {mal_id}, {slug}, {ep} у налаштуваннях («Плеєр»).',
      'Свої джерела манґи, манхви й ранобе: опишіть сайт CSS-селекторами («Джерела» → «Свої джерела»), перевірте й діліться описом.',
      "Точніша транслітерація японських назв за Коваленком (Кайсен, Хоккайдо, Шін'їчі) — автопідбір знаходить більше тайтлів.",
    ],
  },
  {
    version: '0.6.1',
    date: '2026-11-28',
    items: [
      'Плеєр бере серії з публічного API Mikai; «Наступна серія» і «Наступний сезон» поверх плеєра, «Далі з «Дивлюсь»».',
      'Мітки опенінгу й ендингу та риска зарахування — прямо на смужці плеєра; кнопка «Мітки».',
      'Нові серії у вашій озвучці й нові розділи — число на іконці та сповіщення (за бажанням).',
      'Плашки «▶ N нових розділів» на картках манґи й ранобе; українські постери на картках і сторінці тайтлу (кнопка «UA»).',
      'Типи серій (філер, канон) у сітці довгих аніме.',
      'Зручніше на телефоні й планшеті; читалка швидша на довгих розділах.',
    ],
  },
];

/** -1 / 0 / 1 для «0.6.1» проти «0.7.0». */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split('.').map((x) => Number.parseInt(x, 10) || 0);
  const pb = b.split('.').map((x) => Number.parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

/** Що оновилось і чи вже показали. from — попередня версія. */
export type WhatsNew = { from: string; to: string; seen: boolean; toast?: boolean };
export const whatsNewItem = storage.defineItem<WhatsNew | null>('local:hp:whatsNew', { fallback: null });
export const whatsNewOnItem = storage.defineItem<boolean>('local:hp:whatsNewOn', { fallback: true });

/**
 * Версії, що вийшли ще без «Що нового» (0.7.0 — тег на 167081c, до a3153e7): їхні записи ніхто не бачив,
 * тож оновлення з них показуємо так, ніби з попередньої версії.
 */
const SILENT: Record<string, string> = { '0.7.0': '0.6.1' };

/** Записи, новіші за from (до to включно), — що показати. */
export const newSince = (from: string, to: string) => {
  const f = SILENT[from] ?? from;
  return CHANGELOG.filter((e) => cmpVersion(e.version, f) > 0 && cmpVersion(e.version, to) <= 0);
};

/** Фон: runtime.onInstalled. Лише оновлення, лише якщо для нових версій є записи. */
export async function noteUpdate(reason: string, previous: string | undefined, current: string) {
  if (reason !== 'update' || !previous || cmpVersion(current, previous) <= 0) return;
  if (!newSince(previous, current).length) return;
  // Кілька оновлень поспіль, а показати ще не встигли — показуємо все від найстарішої.
  const old = await whatsNewItem.getValue();
  const from = old && !old.seen && cmpVersion(old.from, previous) < 0 ? old.from : previous;
  await whatsNewItem.setValue({ from, to: current, seen: false });
}

export const markWhatsNewSeen = async () => {
  const v = await whatsNewItem.getValue();
  if (v && !v.seen) await whatsNewItem.setValue({ ...v, seen: true });
};

/** Плашку на hikka.io показали (картка у вікні по іконці лишається, доки не натиснуть «Зрозуміло»). */
export const markToastShown = async () => {
  const v = await whatsNewItem.getValue();
  if (v && !v.toast) await whatsNewItem.setValue({ ...v, toast: true });
};
