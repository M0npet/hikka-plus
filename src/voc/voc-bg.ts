/**
 * Фонова частина VOC-ALL (src/voc/voc.ts): файл каталогу (~1 МБ) — раз на добу у сховище, сторінці — лише релізи
 * її тайтлу. Формат файлу (від автора каталогу, перевірено 2026-12-03):
 * `{v, at, teams: {id: [назва, лого]}, anime: {slug: {id, r: [{id, t, n, s, e, es, d, sb, vc, w, site, fex, tor, tl, ver, alt, u}`; `tl` — посилання або
 * `[посилання, назва роздачі]`]}}}`
 * (схема — claude/voc-all-hikka-tiny-builder.py у claude.ai-проєкті; основні версії релізу — першими, `alt` — не основна).
 * Дані чужі — беремо лише відомі поля потрібних типів, посилання — лише https.
 */
import { storage } from '#imports';
import { getText } from '../core/net';
import { VOC_URL, type VocRelease, type VocTeam, type VocTitle, type VocTorrent } from './voc';

type RawFile = {
  at?: unknown;
  teams?: Record<string, unknown>;
  anime?: Record<string, unknown>;
};

type Cache = { fetched: number; tried: number; data: RawFile | null };

const DAY = 24 * 60 * 60_000;
/** Файл не завантажився (немає мережі, ще не викладено) — наступна спроба не раніше. */
const RETRY = 60 * 60_000;
/** Захист від завеликого файлу: справжній ~1 МБ. */
const MAX_BYTES = 8 * 1024 * 1024;

const cacheItem = storage.defineItem<Cache>('local:hp:voc', { fallback: { fetched: 0, tried: 0, data: null } });

let mem: Cache | null = null;
let loading: Promise<Cache> | null = null;

async function refresh(c: Cache): Promise<Cache> {
  try {
    const text = await getText(VOC_URL);
    if (text.length > MAX_BYTES) throw new Error('завеликий файл');
    const data = JSON.parse(text) as RawFile;
    if (!data || typeof data !== 'object' || typeof data.anime !== 'object' || !data.anime) throw new Error('формат');
    const next: Cache = { fetched: Date.now(), tried: Date.now(), data };
    await cacheItem.setValue(next);
    return next;
  } catch {
    // Лишаємо старі дані (якщо були) і пробуємо пізніше.
    const next: Cache = { ...c, tried: Date.now() };
    await cacheItem.setValue(next);
    return next;
  }
}

async function ensure(): Promise<Cache> {
  if (!mem) mem = await cacheItem.getValue();
  const now = Date.now();
  if (now - mem.fetched < DAY || now - mem.tried < RETRY) return mem;
  loading ??= refresh(mem).finally(() => (loading = null));
  mem = await loading;
  return mem;
}

const str = (v: unknown, max = 200): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
const int = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined;
const https = (v: unknown): string | undefined => {
  const s = str(v, 500);
  if (!s) return undefined;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' ? u.href : undefined;
  } catch {
    return undefined;
  }
};

/** Роздача на Толоці — лише її сайт (поле підписане як Толока, інше туди потрапити не має). */
const toloka = (v: unknown): string | undefined => {
  const u = https(v);
  if (!u) return undefined;
  const h = new URL(u).hostname;
  return h === 'toloka.to' || h.endsWith('.toloka.to') ? u : undefined;
};

/** Роздача з `tl`: рядок-посилання або `[посилання, назва]` / `{href, text}` (назва — якість, «BDRip 1080p»). */
function torrent(v: unknown): VocTorrent | null {
  const [href, text] = Array.isArray(v)
    ? [v[0], v[1]]
    : v && typeof v === 'object'
      ? [(v as { href?: unknown }).href, (v as { text?: unknown }).text]
      : [v, undefined];
  const url = toloka(href);
  return url ? { url, label: str(text, 40) } : null;
}

function team(teams: Record<string, unknown> | undefined, id: unknown): VocTeam | null {
  const raw = teams?.[String(id)];
  if (!Array.isArray(raw)) return null;
  const name = str(raw[0], 80);
  return name ? { name, logo: https(raw[1]) } : null;
}

function release(teams: Record<string, unknown> | undefined, r: unknown): VocRelease | null {
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  const id = int(o.id);
  const status = str(o.s, 40);
  if (id == null || !status) return null;
  const ts = (Array.isArray(o.t) ? o.t : []).map((t) => team(teams, t)).filter((t): t is VocTeam => !!t);
  // `n` — як команду підписано в самому релізі (інша назва, ніж у довіднику); без команди в довіднику — лише вона.
  const n = str(o.n, 80);
  if (!ts.length && n) ts.push({ name: n });
  if (!ts.length) return null;
  return {
    id,
    teams: ts.slice(0, 6),
    shownName: n,
    version: str(o.ver, 60),
    status,
    dub: str(o.e, 20),
    subs: str(o.es, 20),
    isDub: o.d === 1 || o.d === true,
    isSub: o.sb === 1 || o.sb === true,
    voices: int(o.vc),
    where: (Array.isArray(o.w) ? o.w : [])
      .map((w) => str(w, 30))
      .filter((w): w is string => !!w)
      .slice(0, 12),
    site: https(o.site),
    fex: https(o.fex),
    torrents: int(o.tor),
    toloka: (Array.isArray(o.tl) ? o.tl : [])
      .map(torrent)
      .filter((t, i, all): t is VocTorrent => !!t && all.findIndex((x) => x?.url === t.url) === i)
      .slice(0, 12),
    updated: typeof o.u === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.u) ? o.u : undefined,
  };
}

/** Релізи тайтлу Hikka з каталогу. */
export async function vocFor(slug: string): Promise<VocTitle | null> {
  if (typeof slug !== 'string' || !/^[a-z0-9-]{1,200}$/.test(slug)) return null;
  const { data } = await ensure();
  const a = data?.anime?.[slug] as { id?: unknown; r?: unknown } | undefined;
  const id = int(a?.id);
  if (!a || id == null || !Array.isArray(a.r)) return null;
  const seen = new Set<number>();
  const releases = a.r
    .map((r) => release(data?.teams, r))
    .filter((r): r is VocRelease => !!r && !seen.has(r.id) && !!seen.add(r.id))
    .slice(0, 40);
  return releases.length ? { id, at: str(data?.at, 40) ?? '', releases } : null;
}
