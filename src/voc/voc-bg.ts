/**
 * Фонова частина VOC-ALL (src/voc/voc.ts): файл каталогу (~1,5 МБ) — раз на добу в IndexedDB фону, по запису на тайтл
 * (src/voc/voc-store.ts — чому не storage.local), сторінці — лише релізи її тайтлу. Формат файлу (від автора каталогу, перевірено 2026-12-03):
 * `{v, at, teams: {id: [назва, лого]}, anime: {slug: {id, p: [[шлях картинки, автор]], r: [{id, t, n, s, e, es, d, sb, vc, w, site, fex, tor, tl, ver, alt, u}`; `tl` — посилання або
 * `[посилання, назва роздачі]`]}}}`
 * (схема — claude/voc-all-hikka-tiny-builder.py у claude.ai-проєкті; основні версії релізу — першими, `alt` — не основна).
 * Дані чужі — беремо лише відомі поля потрібних типів, посилання — лише https.
 */
import { storage } from '#imports';
import { getText } from '../core/net';
import { getAnime, getMeta, putCatalog, type CatalogMeta } from './voc-store';
import {
  VOC_IMAGES,
  VOC_POSTERS_MAX,
  VOC_URL,
  type VocPoster,
  type VocRelease,
  type VocTeam,
  type VocTitle,
  type VocTorrent,
} from './voc';

type RawFile = {
  at?: unknown;
  teams?: Record<string, unknown>;
  anime?: Record<string, unknown>;
};

/** Коли файл востаннє вдалося взяти і коли пробували — маленький ключ; сам каталог — у voc-store. */
type VocAt = { fetched: number; tried: number };

const DAY = 24 * 60 * 60_000;
/** Файл не завантажився (немає мережі, ще не викладено) — наступна спроба не раніше. */
const RETRY = 60 * 60_000;
/** Захист від завеликого файлу: справжній ~1,5 МБ. */
const MAX_BYTES = 8 * 1024 * 1024;

const atItem = storage.defineItem<VocAt>('local:hp:vocAt', { fallback: { fetched: 0, tried: 0 } });
/** До 0.8.8 каталог лежав тут цілим разом із часом спроб — переносимо в IndexedDB один раз. */
const legacyItem = storage.defineItem<{ fetched?: number; tried?: number; data?: RawFile | null } | null>(
  'local:hp:voc',
  { fallback: null },
);

let at: VocAt | null = null;
/** Довідник команд і дата файлу — малі, тримаємо в пам'яті фону. */
let meta: CatalogMeta | undefined;
let loading: Promise<void> | null = null;

async function migrate() {
  const old = await legacyItem.getValue();
  if (!old) return;
  if (old.data?.anime && typeof old.data.anime === 'object')
    await putCatalog(old.data.anime, { at: old.data.at, teams: old.data.teams });
  await atItem.setValue({ fetched: old.fetched ?? 0, tried: old.tried ?? 0 });
  await legacyItem.removeValue();
}

async function refresh(prev: VocAt): Promise<VocAt> {
  try {
    const text = await getText(VOC_URL);
    if (text.length > MAX_BYTES) throw new Error('завеликий файл');
    const data = JSON.parse(text) as RawFile;
    if (!data || typeof data !== 'object' || typeof data.anime !== 'object' || !data.anime) throw new Error('формат');
    // Той самий файл (автор не перезбирав) — каталог не переписуємо.
    const old = meta ?? (await getMeta());
    if (!old || old.at !== data.at || !data.at) {
      meta = { at: data.at, teams: data.teams };
      await putCatalog(data.anime as Record<string, unknown>, meta);
    }
    const next = { fetched: Date.now(), tried: Date.now() };
    await atItem.setValue(next);
    return next;
  } catch {
    // Лишаємо старі дані (якщо були) і пробуємо пізніше.
    const next = { ...prev, tried: Date.now() };
    await atItem.setValue(next);
    return next;
  }
}

/** Каталог не старший за добу (або недавно пробували) — тоді можна читати. */
async function ensure(): Promise<void> {
  if (!at) {
    await migrate().catch(() => {});
    at = await atItem.getValue();
  }
  const now = Date.now();
  if (now - at.fetched < DAY || now - at.tried < RETRY) return;
  loading ??= refresh(at)
    .then((n) => void (at = n))
    .finally(() => (loading = null));
  await loading;
}

async function teams(): Promise<CatalogMeta | undefined> {
  return (meta ??= await getMeta());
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
  await ensure();
  const a = (await getAnime([slug]))[slug] as { id?: unknown; r?: unknown } | undefined;
  const id = int(a?.id);
  if (!a || id == null || !Array.isArray(a.r)) return null;
  const m = await teams();
  const seen = new Set<number>();
  const releases = a.r
    .map((r) => release(m?.teams, r))
    .filter((r): r is VocRelease => !!r && !seen.has(r.id) && !!seen.add(r.id))
    .slice(0, 40);
  return releases.length ? { id, at: str(m?.at, 40) ?? '', releases } : null;
}

/** Постерів одного тайтлу в меню «UA» більше не треба. */
const POSTERS_PER_TITLE = 6;
/** Сирі, ще не відсортовані постери автор у файл не кладе — але й ми їх не показуємо, якщо раптом потраплять. */
const UNSORTED = 'Постери/Невідсортовані/';

/**
 * Шлях з поля `p` → адреса картинки на GitHub Pages каталогу. Лише відносний шлях усередині `images/` (без `..`,
 * без зворотних слешів і схем) — чужий рядок не має вивести картинку з іншого сайту.
 */
export function vocPosterUrl(v: unknown): string | undefined {
  const path = str(v, 400)
    ?.replace(/^\/+/, '')
    .replace(/^images\//, '');
  if (!path || path.startsWith(UNSORTED) || /\\|:|\?|#/.test(path)) return undefined;
  const parts = path.split('/');
  if (parts.some((x) => !x || x === '.' || x === '..')) return undefined;
  return VOC_IMAGES + parts.map(encodeURIComponent).join('/');
}

function posters(v: unknown): VocPoster[] {
  const out: VocPoster[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const [path, by] = Array.isArray(x) ? [x[0], x[1]] : [x, undefined];
    const u = vocPosterUrl(path);
    if (u && !out.some((o) => o.u === u)) out.push({ u, a: str(by, 80) });
    if (out.length >= POSTERS_PER_TITLE) break;
  }
  return out;
}

/** Постери тайтлів Hikka з каталогу (src/cards/covers.ts); основний — першим, як у файлі. */
export async function vocPostersFor(slugs: unknown): Promise<Record<string, VocPoster[]> | null> {
  if (!Array.isArray(slugs)) return null;
  await ensure();
  if (!(await teams())) return null; // каталогу ще немає
  const want = slugs
    .slice(0, VOC_POSTERS_MAX)
    .filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]{1,200}$/.test(s));
  const raw = await getAnime(want);
  const out: Record<string, VocPoster[]> = {};
  for (const slug of want) {
    const list = posters((raw[slug] as { p?: unknown } | undefined)?.p);
    if (list.length) out[slug] = list;
  }
  return out;
}
