/*
 * Українські постери замість оригінальних — аніме, манґа й ранобе (усюди;
 * за замовчуванням увімкнено, вимикач — загальний, вкладка «Hikka»).
 *
 * Аніме: Mikai (публічний API, з дозволу Mikai) має окреме поле `images.uaPoster` — україномовні постери (команда
 * uaposters тощо). Шукаємо точно за slug Hikka, пакетом: `GET /anime/batch?source=hikka&ids=…` (до 100 за запит) для всіх
 * карток аніме, видимих на сторінці, — без відкриття тайтлу. Немає постера — пам'ятаємо «немає» 3 дні.
 * Тим самим пакетом — постери з каталогу VOC-ALL (src/voc/): автор каталогу кладе їх у файл, який фон уже тримає, тож
 * нових запитів немає. За замовчуванням — Mikai (у нього є зменшені картинки для карток), VOC-ALL — коли в Mikai постера
 * немає; у меню «UA» можна обрати будь-який. Картинки VOC-ALL — повнорозмірні, тож першим їх не ставимо.
 *
 * Манґа й ранобе:
 * Звідки: обкладинка тайтлу, ДО ЯКОГО ВЖЕ Є ПРИВ'ЯЗКА в блоці «Розділи» (автопідбір або вручну), — з першого з джерел
 * Zenko → Honey Manga → DGManga → manga.in.ua (у них обкладинки українські; UAManga й Animesvit дають оригінали —
 * розвідка `claude/research-ua-posters.md`). Шукати за назвою для кожної картки каталогу НЕ можна: десятки запитів
 * і хибні збіги. Тож постер з'являється після першого відкриття тайтлу.
 *
 * Лише ТОЧНІ прив'язки (щоб не було чужих обкладинок, як TBATE у «Героя щита»): ручна,
 * автопідбір за посиланням з блоку «Читати» на Hikka або з назвою, що майже збігається (`SourceLink.exact`, ≥ EXACT_MIN).
 * «Схоже» й неточний автопідбір — без постера з цього джерела (беремо наступне з COVER_SOURCES). Прив'язки до 0.6.1
 * без `exact` — перевіряємо назву прив'язаного тайтлу проти назв Hikka. У меню «UA» користувач може обрати будь-яке
 * прив'язане джерело — це його вибір.
 *
 * Запит — один `getTitle` на джерелі при відкритті тайтлу, далі раз на 14 днів (той самий запит, що й читалка,
 * через background, `credentials: 'omit'`). Сама картинка вантажиться звичайним <img> з сайту джерела (без Referer).
 *
 * Показ (src/cards/cards.ts): свій <hikka-plus-cover> зі Shadow DOM одразу після блоку з картинкою Hikka — поверх постера,
 * але під значками Hikka; pointer-events: none. Якщо постер уже підмінило інше розширення (картинка не з hikka.io) — не чіпаємо.
 */
import { storage } from '#imports';
import type { ReadKind } from '../core/page';
import { getJson, isRateLimit } from '../core/net';
import { getBinding, type SourceLink } from '../core/store';
import { bestSimilarity, EXACT_MIN } from '../sources/match';
import { getSource, sourcesFor } from '../sources/registry';
import { OG_CARD } from '../sources/mangainua';
import { getVocPosters, type VocPoster } from '../voc/voc';

/** `<manga|novel>:<slug>` → обкладинка. */
export type Cover = {
  /** Адреса картинки ('' — у Mikai немає українського постера, перевірено `at`). */
  u: string;
  /** Більша картинка для постера на сторінці тайтлу (Mikai). */
  b?: string;
  /** Автор / команда постера (Mikai) — для підказки. */
  a?: string;
  /** Джерело й id тайтлу на ньому. */
  s: string;
  id: string;
  /** Коли брали. */
  at: number;
  /** 1 — для цього тайтлу користувач обрав оригінальний постер Hikka. */
  o?: 1;
  /** Джерело постера, яке користувач обрав сам (меню кнопки «UA»); інакше — за COVER_SOURCES. Аніме: 'mikai' | 'voc:<i>'. */
  p?: string;
  /** Аніме: постер Mikai як прийшов — з нього й `v` збирається показаний (`u`/`b`/`a`/`s`) за вибором `p`. */
  mk?: { u: string; b?: string; a?: string; id?: string };
  /** Аніме: постери VOC-ALL, основний — першим. */
  v?: VocPoster[];
  /** Аніме: VOC-ALL уже питали (записи до 0.8.2 без нього — перепитати). */
  vc?: 1;
};
export type CoverMap = Record<string, Cover>;

export const coversItem = storage.defineItem<CoverMap>('local:hp:covers', { fallback: {} });
/** Порядок = пріоритет. */
export const COVER_SOURCES: Record<ReadKind, readonly string[]> = {
  manga: ['zenko', 'honeymanga', 'dgmanga', 'mangainua'],
  // Ранобе (перевірено 2026-11-25): на Баці частина обкладинок українські (решта — оригінал), у Honey/DGManga — переважно українські.
  novel: ['baka', 'honeymanga', 'dgmanga'],
};
const NONE_TTL_MS = 3 * 86400_000;
const MIKAI = 'https://api.mikai.me/public/v1';
const TTL_MS = 14 * 86400_000;
const MAX = 1000;

export type CoverKind = ReadKind | 'anime';
const coverKey = (kind: CoverKind, slug: string) => `${kind}:${slug}`;

let queue: Promise<unknown> = Promise.resolve();
function patch(fn: (m: CoverMap) => CoverMap) {
  queue = queue
    .then(async () => {
      let m = fn({ ...(await coversItem.getValue()) });
      const keys = Object.keys(m);
      if (keys.length > MAX) {
        const keep = keys.sort((a, b) => m[b]!.at - m[a]!.at).slice(0, MAX);
        m = Object.fromEntries(keep.map((k) => [k, m[k]!]));
      }
      await coversItem.setValue(m);
    })
    .catch(() => {});
  return queue;
}

/**
 * До 0.7.5 з manga.in.ua бралася og:image — згенерована картка з назвою, а не обкладинка.
 * Такі записи прибираємо: постер підтягнеться знову (передзавантаження з карток / сторінка тайтлу).
 */
export function dropBadCovers(m: CoverMap): { m: CoverMap; bad: string[] } {
  const bad = Object.keys(m).filter((k) => OG_CARD.test(m[k]!.u ?? '') || OG_CARD.test(m[k]!.b ?? ''));
  if (!bad.length) return { m, bad };
  void patch((x) => {
    for (const k of bad) if (OG_CARD.test(x[k]?.u ?? '') || OG_CARD.test(x[k]?.b ?? '')) delete x[k];
    return x;
  });
  const out = { ...m };
  for (const k of bad) delete out[k];
  return { m: out, bad };
}

/** Zenko віддає мініатюру 180 px — для постера на сторінці тайтлу беремо 480. */
function sized(u: string): string {
  return /^https:\/\/storage\.zenko\.online\//.test(u) ? u.replace(/([?&]width=)\d+/, '$1480') : u;
}

/** Чи певні ми, що прив'язаний тайтл — той самий (ручна прив'язка або точний автопідбір). `names` — назви тайтлу на Hikka. */
export function sure(l: SourceLink | null | undefined, names?: string[]): l is SourceLink {
  if (!l) return false;
  if (l.manual || l.exact) return true;
  if (l.exact === false) return false;
  // Прив'язка до 0.6.1 (без позначки): назва на джерелі має майже збігатися з назвою на Hikka.
  return !!names?.length && bestSimilarity([l.title], names) >= EXACT_MIN;
}

/** Після відкриття тайтлу (і ручної прив'язки): запам'ятати українську обкладинку з прив'язаного джерела. */
export async function noteCover(
  kind: ReadKind,
  slug: string,
  force = false,
  names?: string[],
  /** Тайтл щойно знайдено пошуком джерела з обкладинкою (передзавантаження з карток) — без окремого запиту getTitle. */
  known?: { s: string; id: string; cover?: string },
): Promise<boolean> {
  const key = coverKey(kind, slug);
  const b = await getBinding(kind, slug);
  const enabled = new Set(sourcesFor(kind).map((s) => s.id));
  const cur = (await coversItem.getValue())[key];
  // Обране користувачем джерело — якщо прив'язка до нього ще є; інакше — перше з COVER_SOURCES.
  const chosen = cur?.p && enabled.has(cur.p) && b.links[cur.p] ? cur.p : undefined;
  const pick = chosen ?? COVER_SOURCES[kind].find((id) => enabled.has(id) && sure(b.links[id], names));
  if (!pick) {
    // Точних прив'язок немає — і постера немає (вибір «оригінал» без постера не потрібен).
    if (cur) await patch((m) => (delete m[key], m));
    return false;
  }
  const link = b.links[pick]!;
  if (!force && cur && cur.s === pick && cur.id === link.remoteId && Date.now() - cur.at < TTL_MS) return true;
  const t =
    known && known.s === pick && known.id === link.remoteId && known.cover
      ? { cover: known.cover }
      : await getSource(pick)
          ?.getTitle(link.remoteId)
          .catch((e) => {
            // 429 при виборі в меню — сказати «почекайте», а не «немає обкладинки».
            if (force && isRateLimit(e)) throw e;
            return null;
          });
  const u = t?.cover && /^https:\/\//.test(t.cover) ? sized(t.cover) : null;
  if (!u) return false;
  await patch((m) => {
    const p = m[key]?.p;
    return {
      ...m,
      [key]: {
        u,
        s: pick,
        id: link.remoteId,
        at: Date.now(),
        ...(m[key]?.o ? { o: 1 as const } : {}),
        ...(p ? { p } : {}),
      },
    };
  });
  return true;
}

/** Варіанти для меню кнопки «UA»: аніме — Mikai; манґа/ранобе — усі ввімкнені джерела з прив'язкою. */
export async function coverChoices(kind: CoverKind, slug: string): Promise<{ id: string; name: string }[]> {
  if (kind === 'anime') {
    const c = (await coversItem.getValue())[coverKey(kind, slug)];
    const by = (a?: string) => (a ? ` (${a})` : '');
    const mk = c?.mk ?? legacyMikai(c);
    return [
      ...(mk ? [{ id: 'mikai', name: `Mikai${by(mk.a)}` }] : []),
      ...(c?.v ?? []).map((x, i) => ({ id: `voc:${i}`, name: `VOC-ALL${by(x.a)}` })),
    ];
  }
  const b = await getBinding(kind, slug);
  return sourcesFor(kind)
    .filter((x) => b.links[x.id])
    .map((x) => ({ id: x.id, name: x.name }));
}

/**
 * Вибір у меню кнопки «UA»: 'orig' — оригінал Hikka; інакше — постер з цього джерела (запит getTitle одразу).
 * false — на джерелі немає обкладинки, 'limit' — сайт просить почекати (429); в обох випадках вибір не змінюється.
 */
export async function setCoverSource(kind: CoverKind, slug: string, id: string): Promise<boolean | 'limit'> {
  if (id === 'orig') return (await setCoverOriginal(kind, slug, true), true);
  if (kind === 'anime') return setAnimeCover(slug, id);
  const key = coverKey(kind, slug);
  const prev = (await coversItem.getValue())[key];
  await patch((m) => {
    const c = m[key];
    if (!c) return m;
    const { o: _o, ...rest } = c;
    return { ...m, [key]: { ...rest, p: id } };
  });
  let res: boolean | 'limit';
  try {
    res = await noteCover(kind, slug, true);
  } catch (e) {
    if (!isRateLimit(e)) throw e;
    res = 'limit';
  }
  if (res === true) return true;
  // Обкладинки немає / сайт просить почекати — повернути, як було.
  if (prev) await patch((m) => ({ ...m, [key]: prev }));
  return res;
}

/** Показаний постер аніме з того, що відомо (Mikai, VOC-ALL), за вибором користувача `p`; інакше Mikai, потім VOC-ALL. */
export function pickAnimeCover(c: Cover): Cover {
  const mk = c.mk ?? legacyMikai(c);
  const { v } = c;
  const vi = c.p?.startsWith('voc:') ? Number(c.p.slice(4)) : -1;
  const voc = (i: number): Cover => ({ ...c, u: v![i]!.u, b: v![i]!.u, a: v![i]!.a, s: `voc:${i}`, id: '' });
  const mikai = (): Cover => ({ ...c, u: mk!.u, b: mk!.b ?? mk!.u, a: mk!.a, s: 'mikai', id: mk!.id ?? '' });
  if (c.p === 'mikai' && mk) return mikai();
  if (vi >= 0 && v?.[vi]) return voc(vi);
  if (mk) return mikai();
  if (v?.length) return voc(0);
  return { ...c, u: '', b: undefined, a: undefined, s: 'mikai', id: '' };
}

type MikaiImg = { big?: { webp?: string; jpg?: string }; medium?: { webp?: string; jpg?: string } };
type MikaiAnime = {
  ids?: { mikai?: number };
  images?: { uaPoster?: { author?: string | null; team?: { name?: string } | null; images?: MikaiImg } | null };
} | null;

const pending = new Set<string>();
/** Mikai не відповів — ці slug не просимо до `failUntil` (раніше просили знову кожні 2 с, поки сторінка відкрита). */
const failed = new Map<string, number>();
const FAIL_MS = 10 * 60_000;
let flushTimer = 0;
let lastFlush = 0;
let inflight = false;

/** Аніме-картки на сторінці: дізнатися в Mikai українські постери тих, яких ще не знаємо (пакетом, не частіше ніж раз на 2 с). */
export function wantAnimeCovers(slugs: string[], known: CoverMap) {
  const now = Date.now();
  for (const slug of slugs) {
    const c = known[coverKey('anime', slug)];
    if (c?.vc && now - c.at < (c.u ? TTL_MS : NONE_TTL_MS)) continue;
    if ((failed.get(slug) ?? 0) > now) continue;
    pending.add(slug);
  }
  if (!pending.size || flushTimer || inflight) return;
  flushTimer = window.setTimeout(flushAnime, Math.max(300, 2000 - (now - lastFlush)));
}

async function flushAnime() {
  flushTimer = 0;
  if (inflight || !pending.size) return;
  const batch = [...pending].slice(0, 100);
  for (const s of batch) pending.delete(s);
  inflight = true;
  lastFlush = Date.now();
  try {
    const [mikai, voc] = await Promise.allSettled([
      getJson<{ result?: Record<string, MikaiAnime> }>(
        `${MIKAI}/anime/batch?source=hikka&ids=${batch.map(encodeURIComponent).join(',')}`,
      ),
      getVocPosters(batch),
    ]);
    const mk = mikai.status === 'fulfilled' ? mikai.value : null;
    const vc = voc.status === 'fulfilled' ? voc.value : null;
    // Хтось не відповів — ці тайтли не просимо 10 хв (а те, що прийшло, запам'ятовуємо).
    if (!mk || !vc) {
      const until = Date.now() + FAIL_MS;
      for (const s of batch) failed.set(s, until);
    }
    if (!mk && !vc) return;
    const at = Date.now();
    await patch((m) => {
      for (const slug of batch) {
        const key = coverKey('anime', slug);
        const prev = m[key];
        const next: Cover = {
          u: '',
          s: 'mikai',
          id: '',
          at,
          mk: mk ? mikaiPoster(mk.result?.[slug]) : (prev?.mk ?? legacyMikai(prev)),
          v: vc ? vc[slug] : prev?.v,
          ...(vc || prev?.vc ? { vc: 1 as const } : {}),
          ...(prev?.o ? { o: 1 as const } : {}),
          ...(prev?.p ? { p: prev.p } : {}),
        };
        if (!next.mk) delete next.mk;
        if (!next.v?.length) delete next.v;
        m[key] = pickAnimeCover(next);
      }
      return m;
    });
  } finally {
    inflight = false;
    if (pending.size) flushTimer = window.setTimeout(flushAnime, 2000);
  }
}

function mikaiPoster(a: MikaiAnime | undefined): Cover['mk'] {
  const up = a?.images?.uaPoster;
  const pic = (x?: { webp?: string; jpg?: string }) => x?.webp ?? x?.jpg ?? '';
  const u = pic(up?.images?.medium) || pic(up?.images?.big);
  if (!u) return undefined;
  return {
    u,
    b: pic(up?.images?.big) || u,
    a: up?.author || up?.team?.name || undefined,
    id: String(a?.ids?.mikai ?? ''),
  };
}

/** Запис до 0.8.2 (Mikai без `mk`) — щоб постер не зник, поки Mikai не відповідає. */
function legacyMikai(c: Cover | undefined): Cover['mk'] {
  return c && c.s === 'mikai' && c.u && !c.mk ? { u: c.u, b: c.b, a: c.a, id: c.id } : undefined;
}

/** Аніме: обрати постер Mikai чи один з VOC-ALL — без запитів, обидва вже відомі. */
async function setAnimeCover(slug: string, id: string): Promise<boolean> {
  const key = coverKey('anime', slug);
  let ok = false;
  await patch((m) => {
    const c = m[key];
    if (!c) return m;
    const { o: _o, ...rest } = c;
    const next = pickAnimeCover({ ...rest, p: id });
    ok = next.s === id;
    if (ok) m[key] = next;
    return m;
  });
  return ok;
}

/** Оригінальний постер Hikka чи український (кнопка «UA» на постері, src/cards/cards.ts). */
function setCoverOriginal(kind: CoverKind, slug: string, original: boolean) {
  const key = coverKey(kind, slug);
  return patch((m) => {
    const c = m[key];
    if (!c) return m;
    const { o: _o, ...rest } = c;
    return { ...m, [key]: original ? { ...rest, o: 1 } : rest };
  });
}

const COVER_SOURCE_NAMES: Record<string, string> = {
  mikai: 'Mikai',
  baka: 'Бака',
  zenko: 'Zenko',
  honeymanga: 'Honey Manga',
  dgmanga: 'DGManga',
  mangainua: 'Manga.in.ua',
};

/** Назва джерела постера для підказки (будь-яке джерело — користувач міг обрати й не з COVER_SOURCES). */
export const coverSourceName = (id: string) =>
  id.startsWith('voc:') ? 'VOC-ALL' : (COVER_SOURCE_NAMES[id] ?? getSource(id)?.name ?? id);
