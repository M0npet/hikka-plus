// Парсер manga.in.ua (рушій DLE, шаблон MangaNew; перевірено 2026-11-25).
// Розділи — JSON: POST `mod=mgchapters` з news_id. news_id — число на початку адреси тайтлу (`…/125515-nazva.html`),
// тож розділи беремо одним POST без завантаження сторінки — і без DOMParser, тому працює й у фоні Chrome MV3
// (getLatest для «Нові розділи»). Сторінки розділу — прямо в HTML (`main.rd-pages figure.rp img`), пошук — `article.card`.
import { titleNames } from '../core/hikka';
import { getDoc, getText, rethrowRateLimit } from '../core/net';
import { bestSimilarity, exactly, settleMatch } from './match';
import { renumberByVolume, type Chapter, type ReadSource, type RemoteTitle } from './types';

const SITE = 'https://manga.in.ua';
const EP_JSON = 'engine/ajax/controller.php?mod=mgchapters';
/** Згенерована картка для соцмереж (og:image), не обкладинка. */
export const OG_CARD = /^https:\/\/manga\.in\.ua\/uploads\/og\//;
const abs = (href: string) => (href.startsWith('http') ? href : `${SITE}/${href.replace(/^\//, '')}`);

/** Назви команд у JSON сайту приходять з HTML-сутностями («Mulningsvél &amp; ЗУШ»). Без DOMParser — працює й у фоні. */
const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  laquo: '«',
  raquo: '»',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};
export const unescape = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
    const code = e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
  });

const num = (s: string | null | undefined) => Number.parseFloat(String(s ?? '0').replace(',', '.')) || 0;
const sortCh = (list: Chapter[]) => list.sort((a, b) => num(a.volume) - num(b.volume) || num(a.number) - num(b.number));
/** news_id з адреси тайтлу (`…/125515-nazva.html`). */
const newsIdOf = (id: string) => /\/(\d+)-[^/]*$/.exec(abs(id))?.[1] ?? '';

type JsonChapter = {
  alt?: boolean;
  date?: number;
  id?: number | string;
  link?: string;
  name?: string;
  num?: string | number;
  team?: string;
  tom?: string | number;
};

/** POST mod=mgchapters {news_id} → {chapters: [...]}. null — не вдалося (тоді news_id зі сторінки тайтлу). */
async function chaptersJson(newsId: string): Promise<Chapter[] | null> {
  if (!newsId) return null;
  let res: { chapters?: JsonChapter[] };
  try {
    res = JSON.parse(await getText(`${SITE}/${EP_JSON}`, { form: new URLSearchParams({ news_id: newsId }) })) as {
      chapters?: JsonChapter[];
    };
  } catch (e) {
    rethrowRateLimit(e); // 429 — не добиваємо сайт ще й запитом сторінки
    return null;
  }
  if (!Array.isArray(res.chapters)) return null;
  const out: Chapter[] = [];
  for (const c of res.chapters) {
    // Альтернативний переклад того самого розділу — як і раніше, не показуємо.
    if (c.alt || !c.link) continue;
    const tom = c.tom != null ? String(c.tom) : '';
    out.push({
      id: String(c.id ?? c.link.split('/').pop()?.split('-')[0] ?? c.link),
      volume: tom && tom !== '0' ? tom : null,
      number: String(c.num ?? '0'),
      name: c.name ? unescape(c.name) : undefined,
      team: c.team ? unescape(c.team) : undefined,
      date: typeof c.date === 'number' && c.date > 0 ? c.date * 1000 : undefined,
      url: abs(c.link),
    });
  }
  return out;
}

export const mangaInUa: ReadSource = {
  id: 'mangainua',
  name: 'Manga.in.ua',
  kinds: ['manga'],

  async search(query) {
    const form = new URLSearchParams({ do: 'search', subaction: 'search', story: query.trim(), search_start: '1' });
    const doc = await getDoc(`${SITE}/index.php?do=search`, { form });
    return [...doc.querySelectorAll('article.card')].flatMap((art) => {
      const a = art.querySelector('h3.card__title a');
      const href = a?.getAttribute('href');
      if (!href) return [];
      const img = art.querySelector('img');
      const src = img?.getAttribute('data-src') || img?.getAttribute('src');
      return [
        {
          id: abs(href),
          title: a?.textContent?.trim() ?? '',
          altTitles: [],
          cover: src ? abs(src) : undefined,
          format: 'manga' as const,
          url: abs(href),
        },
      ];
    });
  },

  async autoMatch(title) {
    const link = title.external.find((e) => /manga\.in\.ua\//.test(e.url));
    if (link) return exactly(await this.getTitle(link.url));
    const names = titleNames(title);
    let best: { t: RemoteTitle; score: number } | null = null;
    for (const q of names.slice(0, 2)) {
      const found = await this.search(q, 'manga').catch((e) => (rethrowRateLimit(e), []));
      for (const t of found.slice(0, 10)) {
        const score = bestSimilarity([t.title.replace(/^\([^)]*\)\s*/, '')], names);
        if (!best || score > best.score) best = { t, score };
      }
      if (best && best.score >= 0.98) break;
    }
    return settleMatch(this, title, best, 0.85);
  },

  async getTitle(id) {
    const doc = await getDoc(abs(id));
    const h1 = doc.querySelector('h1')?.textContent?.trim();
    // Обкладинка — `.mt-cover img` (/uploads/thumbs/cover/…). og:image — це згенерована картка для соцмереж
    // (/uploads/og/…: логотип, назва, «Перекладено N з M») — як постер не годиться.
    const img = doc.querySelector('.mt-cover img');
    const og = doc.querySelector('meta[property="og:image"]')?.getAttribute('content');
    const src = img?.getAttribute('data-src') || img?.getAttribute('src') || (og && !OG_CARD.test(abs(og)) ? og : null);
    return {
      id: abs(id),
      title: h1 ?? id,
      altTitles: [],
      cover: src ? abs(src) : undefined,
      format: 'manga',
      url: abs(id),
    };
  },

  async getChapters(id) {
    // Одним запитом — без сторінки тайтлу.
    const urlId = newsIdOf(id);
    const fast = await chaptersJson(urlId);
    if (fast) return sortCh(fast);
    // Адреса без числа або сайт змінив id — беремо news_id зі сторінки (section#chapters[data-chapters]).
    const doc = await getDoc(abs(id));
    const newsId = doc.querySelector<HTMLElement>('[data-chapters]')?.dataset.chapters || urlId;
    const list = newsId === urlId ? null : await chaptersJson(newsId); // той самий news_id уже питали
    if (!list) throw new Error('manga.in.ua: не вдалося отримати список розділів');
    return sortCh(list);
  },

  latestIsFull: true,
  /** Для фонової перевірки: той самий список і та сама нумерація, що й у блоці «Розділи» (renumberByVolume). */
  async getLatest(id) {
    return renumberByVolume(await this.getChapters(id));
  },

  async getContent(chapter) {
    const doc = await getDoc(chapter.url);
    const urls = [...doc.querySelectorAll('main.rd-pages figure.rp img, .rd-pages .rp img')]
      .map((i) => i.getAttribute('data-src') || i.getAttribute('src'))
      .filter((x): x is string => !!x)
      .map(abs);
    if (!urls.length) throw new Error('Сторінки розділу не знайдено на manga.in.ua');
    return { type: 'images', pages: urls.map((u, i) => ({ id: `${i}`, url: () => u })) };
  },
};
