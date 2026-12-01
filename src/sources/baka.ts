// Парсер baka.in.ua (ранобе). Сторінка тайтлу ділиться на секції (томи або групи по 100 розділів); у кожній — рядки
// розділів: номер, посилання «Розділ N — Назва» на /chapters/…, перекладачі (/scanlators/…) і дата. Згорнуті секції
// сайт довантажує окремою адресою (chapter_section) — її беремо з `limit=all`. Розмітку перевірено 2026-12-01.
import { titleNames } from '../core/hikka';
import { getDoc, rethrowRateLimit } from '../core/net';
import { bestSimilarity, exactly, settleMatch } from './match';
import { renumberByVolume, type Chapter, type ReadSource, type RemoteTitle } from './types';

const SITE = 'https://baka.in.ua';
const abs = (href: string) => (href.startsWith('http') ? href : `${SITE}/${href.replace(/^\//, '')}`);
/** id тайтлу = шлях без домену, напр. /fictions/volodar-taiemnyts */
const pathOf = (href: string) => new URL(abs(href)).pathname;

const DATE = /(\d{2})\.(\d{2})\.(\d{4})/;
/** «Розділ 168 — Назва» (повна підпис посилання; на вузькому екрані сайт показує лише назву). */
const LABEL = /^Розділ\s+(\S+)(?:\s+[—-]\s+(.*))?$/s;

/** Один розділ з посилання на нього; рядок — найближчий `li`. */
function chapterOf(link: HTMLAnchorElement, volume: string | null): Chapter | null {
  const href = link.getAttribute('href');
  const row = link.closest('li');
  if (!href || !row) return null;
  const label = [...link.querySelectorAll('span')].map((x) => x.textContent?.trim() ?? '').find((t) => LABEL.test(t));
  const [, no, name] = (label && LABEL.exec(label)) || [];
  // Номер — у плашці на початку рядка; підпис — запасний.
  const badge = row.querySelector('span')?.textContent?.trim();
  const team = [...row.querySelectorAll('a[href^="/scanlators"]')]
    .map((x) => x.textContent?.trim())
    .filter(Boolean)
    .join(', ');
  const d = DATE.exec(row.querySelector('p')?.textContent ?? '');
  return {
    id: pathOf(href),
    volume,
    number: badge || no || '',
    name: name?.trim() || undefined,
    team: team || undefined,
    date: d ? new Date(Number(d[3]), Number(d[2]) - 1, Number(d[1])).getTime() : undefined,
    url: abs(href),
  };
}

const chaptersIn = (root: ParentNode, volume: string | null): Chapter[] =>
  [...root.querySelectorAll<HTMLAnchorElement>('li a[href*="/chapters/"]')]
    .map((a) => chapterOf(a, volume))
    .filter((c): c is Chapter => !!c);

// Бака (Cloudflare) відповідає 429, якщо запитів забагато. Сторінку тайтлу просять одразу кілька частин
// (розділи, постер — getTitle, «нових розділів» — getLatest), тож тримаємо її хвилину й не качаємо вдруге.
const PAGE_TTL_MS = 60_000;
const pages = new Map<string, { at: number; doc: Promise<Document> }>();
function titlePage(id: string): Promise<Document> {
  const url = abs(id);
  const hit = pages.get(url);
  if (hit && Date.now() - hit.at < PAGE_TTL_MS) return hit.doc;
  const doc = getDoc(url);
  pages.set(url, { at: Date.now(), doc });
  doc.catch(() => pages.delete(url));
  for (const [k, v] of pages) if (Date.now() - v.at >= PAGE_TTL_MS) pages.delete(k);
  return doc;
}

const num = (s: string | null) => Number.parseFloat((s ?? '0').replace(',', '.')) || 0;

/** Звідки брати повний список секції: адреса довантаження, якщо на сторінці показано не всі розділи. */
function sectionUrl(acc: Element): string | null {
  const pager = acc.querySelector('[data-chapter-group-pager-url-value]');
  const url =
    acc.querySelector('[data-chapter-section-url]')?.getAttribute('data-chapter-section-url') ||
    pager?.getAttribute('data-chapter-group-pager-url-value');
  if (!url) return null;
  const total = Number(pager?.getAttribute('data-chapter-group-pager-total-value') ?? 0);
  const shown = acc.querySelectorAll('li a[href*="/chapters/"]').length;
  return pager && shown >= total ? null : url;
}

/** Розділи однієї секції (тому чи групи): що вже на сторінці, а якщо не всі — один запит `limit=all`. */
async function volumeRows(acc: Element): Promise<Chapter[]> {
  const head = acc.querySelector('.accordion-header h3')?.textContent?.trim() ?? '';
  const volume = /^Том\s+(\d+(?:[.,]\d+)?)/i.exec(head)?.[1] ?? null;
  const more = sectionUrl(acc);
  if (!more) return chaptersIn(acc, volume);
  const u = new URL(more, SITE);
  u.searchParams.set('limit', 'all');
  return chaptersIn(await getDoc(u.toString()), volume);
}

/**
 * «Том 12 · Розділи 526–529» → том, перший і останній розділ («Розділ 7» — from = to).
 * Довгі тайтли без томів Бака ділить на групи по 100: «Розділи 2101–2190» → vol = null.
 */
function volumeHead(acc: Element): { vol: number | null; from: number; to: number } | null {
  const t = acc.querySelector('.accordion-header h3')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const m = t.match(
    /^(?:Том\s+(\d+(?:[.,]\d+)?)\s*·\s*)?Розділи?\s+(\d+(?:[.,]\d+)?)(?:\s*[–—-]\s*(\d+(?:[.,]\d+)?))?/i,
  );
  return m ? { vol: m[1] ? num(m[1]) : null, from: num(m[2]!), to: num(m[3] ?? m[2]!) } : null;
}

type Head = { vol: number | null; from: number; to: number };
const overlaps = (hs: Head[]) => hs.some((a, i) => hs.some((b, j) => i < j && a.from <= b.to && b.from <= a.to));

export const baka: ReadSource = {
  id: 'baka',
  name: 'Бака',
  kinds: ['novel'],

  async search(query) {
    const doc = await getDoc(`${SITE}/search?filter=fiction&search[]=${encodeURIComponent(query.trim())}`);
    const out: RemoteTitle[] = [];
    for (const card of doc.querySelectorAll('#fictions-section .group')) {
      const href = card.querySelector('a[href*="/fictions/"]')?.getAttribute('href');
      if (!href) continue;
      // Назва — заголовок картки, далі — інші назви (оригінал, англійська).
      const [title = '', ...alt] = [...card.querySelectorAll('h3, p')]
        .map((e) => e.textContent?.trim() ?? '')
        .filter(Boolean);
      const img = card.querySelector('img')?.getAttribute('src');
      out.push({
        id: pathOf(href),
        title,
        altTitles: alt.slice(0, 2),
        cover: img ? abs(img) : undefined,
        format: 'novel',
        url: abs(href),
      });
    }
    return out;
  },

  async autoMatch(title) {
    for (const ext of title.external) {
      if (/baka\.in\.ua\/fictions\//.test(ext.url)) return exactly(await this.getTitle(pathOf(ext.url)));
    }
    const names = titleNames(title);
    let best: { t: RemoteTitle; score: number } | null = null;
    for (const q of names.slice(0, 3)) {
      const found = await this.search(q, 'novel').catch((e) => (rethrowRateLimit(e), []));
      for (const t of found) {
        const score = bestSimilarity([t.title, ...t.altTitles], names);
        if (!best || score > best.score) best = { t, score };
      }
      if (best && best.score >= 0.98) break;
    }
    return settleMatch(this, title, best);
  },

  async getTitle(id) {
    const doc = await titlePage(id);
    const h1 = doc.querySelector('h1')?.textContent?.trim();
    const og = doc.querySelector('meta[property="og:image"]')?.getAttribute('content');
    return { id: pathOf(id), title: h1 ?? id, altTitles: [], cover: og ?? undefined, format: 'novel', url: abs(id) };
  },

  async getChapters(id) {
    const doc = await titlePage(id);
    const out: Chapter[] = [];
    // По одному тому за раз (не паралельно): у довгих тайтлів томів 10+, Бака на сплеск відповідає 429.
    for (const acc of doc.querySelectorAll('.accordion')) out.push(...(await volumeRows(acc)));
    return out.sort((a, b) => num(a.volume) - num(b.volume) || num(a.number) - num(b.number));
  },

  /**
   * Лише найновіший том — для плашки «▶ N нових розділів»: 1–2 запити замість 1 + кількість томів
   * («Початок після кінця» — 1 замість 11). Якщо нумерація в томах починається заново («Розділи 1–…» у кожному)
   * або заголовки не розібрати — усі розділи, як і раніше (номер рахує renumberByVolume).
   */
  async getLatest(id) {
    const doc = await titlePage(id);
    const accs = [...doc.querySelectorAll('.accordion')];
    const all = accs.map(volumeHead);
    // Без томів, лише групи по 100 («Розділи 2101–2190 | 2001–2100 | …»): номери наскрізні, найновіші — у групі
    // з найбільшим номером. 1–2 запити замість 1 + кількість груп (у «Моя вампірська система» — 22).
    if (all.length && all.every((h) => h && h.vol === null)) {
      const hs = all as Head[];
      if (!overlaps(hs)) return volumeRows(accs[hs.reduce((b, h, i) => (h.from > hs[b]!.from ? i : b), 0)]!);
      return renumberByVolume(await this.getChapters(id));
    }
    // Далі — томи; група без тому серед томів — незрозуміло, як рахує сайт, тож як «не розібрано».
    const heads = all.map((h) => (h && h.vol !== null ? (h as Head & { vol: number }) : null));
    let last = -1;
    heads.forEach((h, i) => {
      if (h && (last < 0 || h.vol > heads[last]!.vol)) last = i;
    });
    const top = heads[last];
    const restarts = !top || heads.some((h, i) => !h || (i !== last && h.from >= top.from));
    // Нумерація в томах починається заново — номер рахує renumberByVolume по всіх томах. Зсув без них не порахувати:
    // попередні томи на сторінці згорнуті (лише data-chapter-section-url, без лічильника), а номери бувають з повторами
    // («Готування просто неба», том 1 — розділ 5 двічі). Перевірено на живій Баці 2026-11-27.
    if (restarts) return renumberByVolume(await this.getChapters(id));
    return volumeRows(accs[last]!);
  },

  async getContent(chapter) {
    const doc = await getDoc(chapter.url);
    const html = doc.querySelector('#user-content')?.innerHTML;
    if (!html) throw new Error('Не вдалося знайти текст розділу на Бака');
    return { type: 'text', html };
  },
};
