/*
 * Своє джерело читання з опису селекторами (src/core/custom.ts, CustomSourceDef) — без коду сайту, лише розбір HTML.
 * Працює з сайтами, що віддають список розділів і сторінки звичайним HTML; якщо сайт малює їх скриптом або захищає
 * читалку — опис не допоможе (так і пишемо у вікні налаштувань). DOMParser — у content script і на сторінці
 * налаштувань; фонова перевірка «Нові розділи» свої джерела не чіпає.
 */
import type { CustomSourceDef } from '../core/custom';
import { getDoc } from '../core/net';
import { autoMatchBy, chapterNum } from './match';
import { renumberByVolume, type Chapter, type ChapterContent, type ReadSource, type RemoteTitle } from './types';

/** «селектор», «селектор@атрибут», «@атрибут» → значення поля відносно елемента. */
export function readField(el: Element, field: string | undefined, fallbackAttr?: string): string {
  const f = (field ?? '').trim();
  const at = f.lastIndexOf('@');
  const sel = (at >= 0 ? f.slice(0, at) : f).trim();
  const attr = at >= 0 ? f.slice(at + 1).trim() : fallbackAttr;
  let node: Element | null = el;
  if (sel) {
    try {
      node = el.querySelector(sel);
    } catch {
      throw new Error(`Неправильний селектор: ${sel}`);
    }
  }
  if (!node) return '';
  if (attr) return (node.getAttribute(attr) ?? '').trim();
  return (node.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Адреса картинки: атрибут з поля або перший із «лінивих» (data-src…), потім src. */
function imageOf(el: Element, field: string | undefined): string {
  const f = (field ?? '').trim();
  if (f.includes('@')) return readField(el, f);
  const node = f ? el.querySelector(f) : el;
  if (!node) return '';
  for (const a of ['data-src', 'data-lazy-src', 'data-original', 'data-url', 'src']) {
    const v = node.getAttribute(a)?.trim();
    if (v && !v.startsWith('data:')) return v;
  }
  return '';
}

/** Посилання: поле без «@» — атрибут href; порожнє — сам елемент <a> або перший <a> у ньому. */
function linkOf(el: Element, field: string | undefined): string {
  const f = (field ?? '').trim();
  if (!f) return el.matches('a') ? (el.getAttribute('href') ?? '').trim() : readField(el, 'a@href');
  return f.includes('@') ? readField(el, f) : readField(el, f, 'href');
}

function all(doc: ParentNode, sel: string): Element[] {
  try {
    return [...doc.querySelectorAll(sel)];
  } catch {
    throw new Error(`Неправильний селектор: ${sel}`);
  }
}

const abs = (u: string, base: string) => {
  try {
    return u ? new URL(u, base).href : '';
  } catch {
    return '';
  }
};

/** Номер і том із назви розділу: «Том 2 Розділ 15.5», «Глава 7», «Chapter 12», «#3», інакше перше число. */
export function parseChapterLabel(s: string): { number: string; volume: string | null } {
  const num =
    s.match(/(?:розділ|глава|chapter|ch\.?|епізод|частина|#)\s*(\d+(?:[.,]\d+)?)/i) ??
    s.match(/(\d+(?:[.,]\d+)?)(?!.*\d)/);
  const vol = s.match(/(?:том|vol\.?|volume)\s*(\d+)/i);
  return { number: (num?.[1] ?? '0').replace(',', '.'), volume: vol?.[1] ?? null };
}

export function makeCustomSource(def: CustomSourceDef): ReadSource {
  const site = def.site;
  const toId = (url: string) => {
    const u = new URL(url, site);
    return u.origin === site ? u.pathname + u.search : '';
  };
  const titleUrl = (id: string) => new URL(id, site).href;
  const linkRe = new RegExp(`${site.replace(/^https:\/\//, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(/[^?#\\s]+)`);

  const src: ReadSource = {
    id: def.id,
    name: def.name,
    kinds: [def.kind],

    async search(query) {
      const q = query.trim();
      if (!q) return [];
      const url = def.search.replace('{q}', encodeURIComponent(q));
      const doc = await getDoc(url);
      const out: RemoteTitle[] = [];
      for (const el of all(doc, def.item)) {
        const link = abs(linkOf(el, def.itemLink), url);
        const id = link && toId(link);
        const title = readField(el, def.itemTitle);
        if (!id || !title || out.some((t) => t.id === id)) continue;
        const cover = def.itemCover ? abs(imageOf(el, def.itemCover), url) : undefined;
        out.push({ id, title, altTitles: [], cover: cover || undefined, format: def.format, url: link });
      }
      return out;
    },

    autoMatch(title) {
      return autoMatchBy(this, title, linkRe);
    },

    async getTitle(id) {
      const url = titleUrl(id);
      const doc = await getDoc(url);
      const og = (p: string) => doc.querySelector(`meta[property="og:${p}"]`)?.getAttribute('content')?.trim() ?? '';
      const title = og('title') || readField(doc.documentElement, 'h1') || doc.title.trim();
      if (!title) throw new Error(`Тайтл не знайдено на ${def.name}`);
      return { id, title, altTitles: [], cover: abs(og('image'), url) || undefined, format: def.format, url };
    },

    async getChapters(titleId) {
      const url = titleUrl(titleId);
      const doc = await getDoc(url);
      const seen = new Set<string>();
      const list: Chapter[] = [];
      for (const el of all(doc, def.chapter)) {
        const link = abs(linkOf(el, def.chapterLink), url);
        if (!link || seen.has(link)) continue;
        seen.add(link);
        const label = readField(el, def.chapterName) || link;
        const { number, volume } = parseChapterLabel(label);
        list.push({ id: toId(link) || link, volume, number, url: link });
      }
      list.sort((a, b) => Number(a.volume ?? 0) - Number(b.volume ?? 0) || chapterNum(a.number) - chapterNum(b.number));
      return renumberByVolume(list);
    },

    async getContent(chapter): Promise<ChapterContent> {
      const doc = await getDoc(chapter.url);
      if (def.text) {
        const box = all(doc, def.text)[0];
        if (!box) throw new Error(`Не знайшов текст розділу на ${def.name}`);
        return { type: 'text', html: box.innerHTML };
      }
      const f = def.pages ?? 'img';
      const at = f.lastIndexOf('@');
      const sel = (at >= 0 ? f.slice(0, at) : f).trim() || 'img';
      const urls = [
        ...new Set(
          all(doc, sel)
            .map((el) => abs(imageOf(el, at >= 0 ? f.slice(at) : ''), chapter.url))
            .filter(Boolean),
        ),
      ];
      if (!urls.length) throw new Error(`Не знайшов сторінок розділу на ${def.name} (можливо, сайт малює їх скриптом)`);
      return { type: 'images', pages: urls.map((u, i) => ({ id: String(i), url: () => u })) };
    },
  };
  return src;
}
