/*
 * Свої плеєри користувача → команди блоку «Перегляд» (src/core/custom.ts):
 *  - шаблон сайту (AnimeTemplate) — для всіх тайтлів: адреса з {mal_id} / {slug} / {ep}…;
 *  - свій плеєр тайтлу (TitlePlayer) — посилання на серії одного аніме (підряд, «N посилання» або один шаблон з {ep}).
 * Позицію, мітки й підсвітку свій плеєр не дає (хіба що підтримує відкритий протокол {hp:1, event…} — adapters.ts);
 * серії відмічаються вручну (глазок у сітці) або за протоколом.
 */
import { isTelegram, type AnimeTemplate, type TitlePlayer } from '../core/custom';
import { safeFrameSrc, type WatchTeam } from './types';

export type TemplateAnime = {
  slug: string;
  mal_id: number | null;
  title_en?: string | null;
  title_ja?: string | null;
  title_ua?: string | null;
  /** Скільки серій показувати, якщо шаблон із {ep}. */
  count: number;
};

const pad = (n: number, w: number) => String(n).padStart(w, '0');

/** Підставити змінні; null — бракує потрібної (напр. {mal_id} у тайтлу без MAL). */
export function fillTemplate(url: string, a: Omit<TemplateAnime, 'count'>, ep: number): string | null {
  const vars: Record<string, string | null> = {
    mal_id: a.mal_id ? String(a.mal_id) : null,
    slug: a.slug,
    ep: String(ep),
    ep2: pad(ep, 2),
    ep3: pad(ep, 3),
    title_en: a.title_en ?? null,
    title_ja: a.title_ja ?? null,
    title_ua: a.title_ua ?? null,
  };
  let miss = false;
  const out = url.replace(/\{([a-z_0-9]+)\}/g, (all, k: string) => {
    if (!(k in vars)) return all;
    const v = vars[k];
    if (v == null || v === '') miss = true;
    return encodeURIComponent(v ?? '');
  });
  return miss ? null : safeFrameSrc(out, 'custom');
}

const range = (n: number) => Array.from({ length: Math.max(1, n) }, (_, i) => i + 1);

/** Шаблони сайтів → команди (по одній на шаблон). Без потрібної змінної (MAL) — шаблон пропускаємо. */
export function templateTeams(list: AnimeTemplate[], a: TemplateAnime): WatchTeam[] {
  const out: WatchTeam[] = [];
  for (const t of list) {
    const perEp = /\{ep[23]?\}/.test(t.url);
    if (!fillTemplate(t.url, a, 1)) continue;
    out.push({
      id: `custom:${t.id}`,
      name: t.name,
      sub: !!t.sub,
      players: [
        {
          id: `custom:${t.id}`,
          kind: 'custom',
          site: 'custom',
          label: t.name,
          // Без {ep} — один плеєр на весь тайтл (зі своїм списком серій): та сама адреса на будь-яку серію.
          episodes: range(perEp ? a.count : a.count || 1),
          src: async (n) => fillTemplate(t.url, a, perEp ? n : 1),
          open: t.open || isTelegram,
        },
      ],
    });
  }
  return out;
}

/**
 * Рядки свого плеєра тайтлу → {серія: адреса}. «N посилання» / «N. посилання» — явний номер, інакше підряд.
 * Одне посилання на Telegram без номера (канал, чат чи гілка — серії там зазвичай підряд, MK 2026-11-29 17:27) —
 * `whole`: на будь-яку серію відкриваємо його.
 */
export function parseLines(lines: string): { eps: Map<number, string>; template: string | null; whole: string | null } {
  const eps = new Map<number, string>();
  let next = 1;
  let template: string | null = null;
  const urls = lines.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (urls.length === 1 && isTelegram(urls[0]!) && /^https:\/\/\S+$/i.test(urls[0]!)) return { eps, template: null, whole: urls[0]! };
  for (const raw of lines.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(\d{1,4})\s*[.):\-–—]?\s+(\S+)$/) ?? line.match(/^()(\S+)$/);
    const url = m?.[2];
    if (!url || !/^https:\/\//i.test(url)) continue;
    if (/\{ep[23]?\}/.test(url)) {
      template = url;
      continue;
    }
    const n = m?.[1] ? Number(m[1]) : next;
    eps.set(n, url);
    next = n + 1;
  }
  return { eps, template, whole: null };
}

/** Свої плеєри тайтлу → команди. count — серій тайтлу (для шаблону з {ep}). */
export function titleTeams(list: TitlePlayer[], a: TemplateAnime): WatchTeam[] {
  const out: WatchTeam[] = [];
  for (const t of list) {
    const { eps, template, whole } = parseLines(t.lines);
    const episodes = template || whole ? range(a.count) : [...eps.keys()].sort((x, y) => x - y);
    if (!episodes.length) continue;
    out.push({
      id: `custom:${t.id}`,
      name: t.name,
      sub: !!t.sub,
      players: [
        {
          id: `custom:${t.id}`,
          kind: 'custom',
          site: 'custom',
          label: t.name,
          episodes,
          src: async (n) =>
            whole ? safeFrameSrc(whole, 'custom') : eps.has(n) ? safeFrameSrc(eps.get(n), 'custom') : template ? fillTemplate(template, a, n) : null,
          open: t.open || isTelegram,
        },
      ],
    });
  }
  return out;
}
