/*
 * Нові серії в озвучках і субтитрах (не нові серії взагалі — це є на Hikka, а нові серії в обраних командах).
 *
 * Що стежимо (`local:hp:dubs`, slug → DubTrack): тайтл і в ньому команди (`teams`, ключ — `teamKey`):
 *  - команду, яку користувач дивився в нашому плеєрі (є переглянута серія), — додаємо самі (`noteDubSeen`);
 *  - команди, на які підписались у блоці «Перегляд» (дзвіночок у плеєрі, `setDubTeams`), — скільки завгодно;
 *  - усі аніме списку «Дивлюсь» (`autoTrackDubs`, зі знімка кешу Hikka): команду обирає фон — найбільше серій (`auto`).
 * Плеєри (`pl`): серію рахуємо, лише коли вона є в обраних плеєрах (немає — у будь-якому з наших). Загальний фільтр
 * «озвучки / субтитри / усе» — `DubPrefs.kind`. Тайтли, про які не сповіщати взагалі, — `local:hp:dubOff`.
 *
 * Фон (dub-check.ts) раз на `dubEvery` хв питає публічний API Mikai (той самий запит, що й плеєр, Mikai дозволили) і
 * AnimeON для команд, яких на Mikai немає; більше серій → новина (`addNews`, src/core/news.ts). Прочитана новина не
 * зникає — тьмяніє. Відкриття тайтлу = усе побачене. Свого сервера немає; запити — лише з фону, без cookie.
 */
import { pickEvery } from '../core/check-every';
import { storage } from '#imports';
import { addNews, markSeen, unread, type NewsCounter } from '../core/news';
import { teamKey } from './team-key';

/** Плеєри, серії в яких рахуємо (ті, що вміє показувати наш плеєр). */
export const DUB_PLAYERS = ['moon', 'ashdi', 'fenix'] as const;
export type DubPlayer = (typeof DUB_PLAYERS)[number];

export type DubTeam = NewsCounter & {
  /** Назва команди для показу. */
  tn: string;
  /** Лого з Mikai (images.mikai.me) — значок на постері в сповіщеннях. */
  logo?: string;
  /** Id тайтлу на AnimeON, якщо команда там є: фон питає й AnimeON (команди, яких на Mikai немає). */
  ao?: number;
};

export type DubTrack = {
  /** Назва тайтлу (українська, інакше англійська/японська з Hikka). */
  name: string;
  /** Постер Hikka (https) — для пунктів сповіщень. */
  img?: string;
  /** Коли користувач востаннє відкривав тайтл. */
  at: number;
  /** Коли фон востаннє перевірив тайтл — першими перевіряємо найдавніші (перевірку могли перервати). */
  ck?: number;
  /** Зі списку «Дивлюсь»: команду обрав фон (найбільше серій), доки користувач не вибрав свою. */
  auto?: 1;
  /** Ключ команди (`teamKey`; ':sub' — субтитри) → лічильник. */
  teams: Record<string, DubTeam>;
  /** Рахувати серії лише в цих плеєрах; немає — у будь-якому з `DUB_PLAYERS`. */
  pl?: DubPlayer[];
};

export type DubMap = Record<string, DubTrack>;

/** Які команди сповіщають: усі, лише озвучки чи лише субтитри. */
export type DubKind = 'all' | 'dub' | 'sub';

export type DubPrefs = {
  /** Стежити за новими серіями. */
  on: boolean;
  /** Число нових серій на іконці розширення. */
  badge: boolean;
  /** Сповіщення браузера (потрібен дозвіл notifications, необов'язковий). */
  notify: boolean;
  /** Як часто перевіряти, хв (`CHECK_EVERY`). */
  every?: number;
  /** Пункти в списку «Сповіщення» самої Hikka; немає — увімкнено. */
  hikka?: boolean;
  /** Озвучки, субтитри чи все; немає — усе. */
  kind?: DubKind;
};

/** Навіть 15 хв × MAX_TRACK — ≈ 6 запитів на хвилину, ліміт Mikai — 300/хв. */
export const DEFAULT_EVERY = 30;
export const DEFAULT_DUB_PREFS: DubPrefs = { on: true, badge: true, notify: false, every: DEFAULT_EVERY };
export const MAX_TRACK = 80;
/** Команд на тайтл — більше не буває потрібно, а фон на кожну рахує серії. */
export const MAX_TEAMS = 8;
const MAX_OFF = 500;

/** Частота з налаштувань; зіпсоване чи старе значення — типова. */
export const dubEvery = (p: Pick<DubPrefs, 'every'>): number => pickEvery(p.every, DEFAULT_EVERY);

/** Тайтл без нових серій і без заходів так довго — перестаємо стежити (закінчився чи кинули). */
const STALE_MS = 60 * 86_400_000;
const DAY_MS = 86_400_000;

/** Запис до 0.8.8: одна команда прямо в тайтлі. */
type DubTrackV1 = {
  name: string;
  team: string;
  tn: string;
  n: number;
  seen: number;
  at: number;
  nu: number;
  img?: string;
  logo?: string;
  ao?: number;
  ck?: number;
  auto?: 1;
};

/**
 * v1 → v2: команда переїжджає в `teams`; непрочитане стає новиною (`nf`), щоб не зникло зі списку. Запис уже нового
 * виду (є `teams`) лишається як є — міграцію можуть запустити й над новими даними без позначки версії.
 */
export function migrateDubsV1(old: Record<string, DubTrackV1 | DubTrack> | null): DubMap {
  const out: DubMap = {};
  for (const [slug, raw] of Object.entries(old ?? {})) {
    if (!raw || typeof raw !== 'object') continue;
    if ('teams' in raw && raw.teams && typeof raw.teams === 'object') {
      out[slug] = raw;
      continue;
    }
    const o = raw as DubTrackV1;
    const t: DubTrack = { name: o.name ?? '', at: o.at ?? 0, teams: {} };
    if (o.img) t.img = o.img;
    if (o.ck) t.ck = o.ck;
    if (o.auto) t.auto = 1;
    if (o.team) {
      const team: DubTeam = { tn: o.tn || o.team, n: o.n ?? -1, seen: o.seen ?? 0, nu: o.nu ?? 0 };
      if (team.n > team.seen) team.nf = team.seen + 1;
      if (o.logo) team.logo = o.logo;
      if (o.ao) team.ao = o.ao;
      t.teams[o.team] = team;
    }
    out[slug] = t;
  }
  return out;
}

export const dubsItem = storage.defineItem<DubMap>('local:hp:dubs', {
  fallback: {},
  version: 2,
  migrations: { 2: migrateDubsV1 },
});
export const dubPrefsItem = storage.defineItem<DubPrefs>('local:hp:dubPrefs', { fallback: DEFAULT_DUB_PREFS });
/** Тайтли, про які не сповіщати зовсім (і не брати їх зі списку «Дивлюсь»). */
export const dubOffItem = storage.defineItem<string[]>('local:hp:dubOff', { fallback: [] });
/** Час останньої перевірки (мс) — щоб не питати Mikai частіше, ніж треба, і показати в налаштуваннях. */
export const dubCheckItem = storage.defineItem<number>('local:hp:dubCheck', { fallback: 0 });

export const getDubPrefs = async (): Promise<DubPrefs> => ({
  ...DEFAULT_DUB_PREFS,
  ...(await dubPrefsItem.getValue()),
});

/** Субтитри — за ключем команди. */
export const isSubTeam = (key: string) => key.endsWith(':sub');
/** Команда проходить загальний фільтр «озвучки / субтитри». */
export const kindAllows = (kind: DubKind | undefined, key: string) =>
  !kind || kind === 'all' || (kind === 'sub') === isSubTeam(key);

/** Команди тайтлу, що проходять фільтр. */
export const shownTeams = (t: DubTrack, kind?: DubKind): [string, DubTeam][] =>
  Object.entries(t.teams).filter(([k]) => kindAllows(kind, k));

/** Нових (непобачених) серій у тайтлі — по всіх командах, що проходять фільтр. */
export const dubNew = (t: DubTrack, kind?: DubKind) => shownTeams(t, kind).reduce((s, [, x]) => s + unread(x), 0);
export const dubNewTotal = (m: DubMap, kind?: DubKind) => Object.values(m).reduce((s, t) => s + dubNew(t, kind), 0);

/** Відповідь /player публічного API Mikai — лише те, що треба для підрахунку. */
export type MikaiPlayerLite = {
  licensed?: boolean;
  releases?: {
    kind?: string;
    teams?: { name?: string; avatar?: { small?: { webp?: string } } | null }[];
    episodes?: { number: number; sources?: { provider: string }[] }[];
  }[];
};

/** Лого лише з картинок самого Mikai — інших адрес не показуємо. */
export const safeLogo = (u: string | null | undefined) =>
  u && /^https:\/\/images\.mikai\.me\//.test(u) ? u : undefined;

const playersOf = (pl?: DubPlayer[]): ReadonlySet<string> => new Set(pl?.length ? pl : DUB_PLAYERS);

/** Команда `team` у відповіді плеєра Mikai: найбільший номер серії в плеєрах `pl` (0 — немає) і лого. */
export function mikaiTeam(
  r: MikaiPlayerLite | undefined,
  team: string,
  pl?: DubPlayer[],
): { max: number; logo?: string } {
  if (!r || r.licensed) return { max: 0 };
  const ok = playersOf(pl);
  let max = 0;
  let logo: string | undefined;
  for (const rel of r.releases ?? []) {
    const names = (rel.teams ?? []).map((t) => t?.name?.trim()).filter(Boolean) as string[];
    if (!names.length || teamKey(names.join(' & '), rel.kind === 'sub') !== team) continue;
    logo ??= safeLogo(rel.teams?.find((t) => t?.avatar?.small?.webp)?.avatar?.small?.webp);
    for (const ep of rel.episodes ?? [])
      if (Number.isFinite(ep.number) && ep.number > max && (ep.sources ?? []).some((s) => ok.has(s.provider)))
        max = ep.number;
  }
  return { max, logo };
}

/** Відповідь AnimeON `/api/player/<id>/translations` — лише потрібні поля (без імпорту providers.ts у фон). */
export type AnimeonLite = {
  translations?: {
    translation?: { name?: string; isSub?: boolean };
    player?: { name?: string; episodesCount?: number }[];
  }[];
};

/** Команда `team` на AnimeON: скільки серій у плеєрах `pl` (0 — немає). Плеєри AnimeON — «Moon», «Ashdi», «Fenix». */
export function animeonTeam(r: AnimeonLite | undefined, team: string, pl?: DubPlayer[]): number {
  const ok = playersOf(pl);
  let max = 0;
  for (const t of r?.translations ?? []) {
    const name = t.translation?.name?.trim();
    if (!name || teamKey(name, !!t.translation?.isSub) !== team) continue;
    for (const p of t.player ?? [])
      if (p.name && ok.has(p.name.toLowerCase()) && (p.episodesCount ?? 0) > max) max = p.episodesCount!;
  }
  return max;
}

/** Озвучка з найбільшим числом серій (для `auto`); субтитри — лише якщо озвучки немає чи фільтр «лише субтитри». */
export function bestMikaiTeam(
  r: MikaiPlayerLite | undefined,
  kind?: DubKind,
  pl?: DubPlayer[],
): { team: string; tn: string; max: number; logo?: string } | null {
  let best: { team: string; tn: string; max: number; logo?: string; sub: boolean } | null = null;
  for (const rel of r?.releases ?? []) {
    const names = (rel.teams ?? []).map((t) => t?.name?.trim()).filter(Boolean) as string[];
    if (!names.length) continue;
    const sub = rel.kind === 'sub';
    const team = teamKey(names.join(' & '), sub);
    if (!kindAllows(kind, team)) continue;
    const { max, logo } = mikaiTeam(r, team, pl);
    if (!max) continue;
    if (!best || (best.sub && !sub) || (best.sub === sub && max > best.max))
      best = { team, tn: names.join(' & '), max, logo, sub };
  }
  return best && { team: best.team, tn: best.tn, max: best.max, logo: best.logo };
}

// Записи з різних вкладок і фону — по черзі.
let queue: Promise<unknown> = Promise.resolve();
export function updateDubs(fn: (m: DubMap) => DubMap): Promise<void> {
  const next = queue.then(async () => {
    const cur = await dubsItem.getValue();
    const nx = fn(structuredClone(cur));
    // Без змін — без запису (будив би слухачів і перераховував значок).
    if (JSON.stringify(nx) !== JSON.stringify(cur)) await dubsItem.setValue(nx);
  });
  queue = next.catch(() => {});
  return next;
}

const lastMove = (t: DubTrack) => Math.max(t.at, ...Object.values(t.teams).map((x) => x.nu));

/** Найменш потрібні тайтли — геть, щоб лишилось ≤ MAX_TRACK і без давно мертвих. */
export function pruneDubs(m: DubMap, now = Date.now()): DubMap {
  const live = Object.entries(m).filter(([, t]) => now - lastMove(t) < STALE_MS);
  live.sort(([, a], [, b]) => lastMove(b) - lastMove(a));
  return Object.fromEntries(live.slice(0, MAX_TRACK));
}

/** Що бачить плеєр про команду: ключ, назва, лого, скільки серій у кожному плеєрі, id на AnimeON. */
export type SeenTeam = { key: string; tn: string; logo?: string; eps: Partial<Record<DubPlayer, number>>; ao?: number };

const countIn = (eps: SeenTeam['eps'], pl?: DubPlayer[]) =>
  Math.max(0, ...[...playersOf(pl)].map((p) => eps[p as DubPlayer] ?? 0));

/**
 * Content script, тайтл відкрито: усе, що вийшло в командах тайтлу, — побачене. `watching` — команда, яку дивляться
 * (є переглянута серія): її додаємо до стеження; решту команд, на які підписані, лише оновлюємо.
 */
export async function noteDubSeen(
  slug: string,
  t: { name: string; img?: string | null; teams: SeenTeam[]; watching?: string },
) {
  if (!(await getDubPrefs()).on || (await dubOffItem.getValue()).includes(slug)) return;
  const img = t.img && /^https:\/\//.test(t.img) ? t.img : undefined;
  const now = Date.now();
  await updateDubs((m) => {
    const cur = m[slug];
    const watching = t.teams.find((x) => x.key === t.watching);
    if (!cur && !watching) return m;
    const track: DubTrack = cur ?? { name: t.name, at: now, teams: {} };
    // Команду обрали в плеєрі — запис уже не «з Дивлюсь»: фон більше не міняє команду сам.
    if (watching && track.auto) {
      delete track.auto;
      for (const k of Object.keys(track.teams)) if (k !== watching.key) delete track.teams[k];
    }
    if (watching && !track.teams[watching.key] && Object.keys(track.teams).length < MAX_TEAMS)
      track.teams[watching.key] = { tn: watching.tn, n: -1, seen: 0, nu: now };
    let changed = !cur;
    for (const st of t.teams) {
      const x = track.teams[st.key];
      if (!x) continue;
      const n = countIn(st.eps, track.pl);
      if (!n) continue;
      const next: DubTeam = { ...x, tn: st.tn, n: Math.max(n, x.n), seen: Math.max(n, x.n) };
      const logo = safeLogo(st.logo);
      if (logo) next.logo = logo;
      if (st.ao) next.ao = st.ao;
      if (JSON.stringify(next) !== JSON.stringify(x)) {
        track.teams[st.key] = next;
        changed = true;
      }
    }
    // «at» — лише для чистки через 60 днів: освіжаємо раз на добу, щоб не писати сховище щоразу.
    if (track.name !== t.name || (img && track.img !== img) || now - track.at > DAY_MS) changed = true;
    if (!changed) return m;
    m[slug] = { ...track, name: t.name, at: now, ...(img ? { img } : {}) };
    return pruneDubs(m, now);
  });
}

/**
 * Підписка тайтлу з блоку «Перегляд»: які команди (≤ MAX_TEAMS) і в яких плеєрах. Нова команда починає з відліку
 * (наступна перевірка — без новини), інакше всі вже вийшлі серії стали б «новими».
 */
export async function setDubTeams(
  slug: string,
  t: { name: string; img?: string | null; teams: SeenTeam[]; on: string[]; pl?: DubPlayer[] },
) {
  const now = Date.now();
  if (t.on.length) await setDubOff(slug, false);
  await updateDubs((m) => {
    if (!t.on.length) {
      delete m[slug];
      return m;
    }
    const cur = m[slug];
    const track: DubTrack = cur ? { ...cur, teams: {} } : { name: t.name, at: now, teams: {} };
    delete track.auto;
    if (t.img && /^https:\/\//.test(t.img)) track.img = t.img;
    if (t.pl?.length && t.pl.length < DUB_PLAYERS.length) track.pl = [...t.pl];
    else delete track.pl;
    for (const key of t.on.slice(0, MAX_TEAMS)) {
      const st = t.teams.find((x) => x.key === key);
      const old = cur?.teams[key];
      const n = st ? countIn(st.eps, track.pl) : 0;
      const team: DubTeam = old ? { ...old } : { tn: st?.tn ?? key, n: n || -1, seen: n || 0, nu: now };
      if (st?.logo && safeLogo(st.logo)) team.logo = safeLogo(st.logo);
      if (st?.ao) team.ao = st.ao;
      track.teams[key] = team;
    }
    m[slug] = track;
    return pruneDubs(m, now);
  });
}

/** Не сповіщати про тайтл зовсім (і не брати його зі списку «Дивлюсь») чи повернути. */
export async function setDubOff(slug: string, off: boolean) {
  const list = await dubOffItem.getValue();
  const has = list.includes(slug);
  if (off === has) return;
  await dubOffItem.setValue(off ? [slug, ...list].slice(0, MAX_OFF) : list.filter((s) => s !== slug));
  if (off)
    await updateDubs((m) => {
      delete m[slug];
      return m;
    });
}

/**
 * Тайтли зі статусом «Дивлюсь» у списку Hikka (знімок кешу Hikka, src/cards/cards.ts) — під нагляд, навіть якщо їх
 * не відкривали з розширенням: команду дописує фон (`auto`). Наявні записи не чіпаємо, лише освіжаємо `at` раз на добу —
 * інакше їх прибрала б чистка через 60 днів. Вимкнені тайтли (`dubOff`) — ні.
 */
export async function autoTrackDubs(slugs: string[]) {
  if (!slugs.length || !(await getDubPrefs()).on) return;
  const off = new Set(await dubOffItem.getValue());
  const now = Date.now();
  await updateDubs((m) => {
    for (const slug of slugs) {
      if (off.has(slug)) continue;
      const cur = m[slug];
      if (cur) {
        if (now - cur.at > DAY_MS) cur.at = now;
        continue;
      }
      if (Object.keys(m).length >= MAX_TRACK) break;
      m[slug] = { name: '', at: now, teams: {}, auto: 1 };
    }
    return m;
  });
}

/** Нова серія в команді (фон): `max` більше, ніж було, — новина. Перша перевірка (n = −1) — лише відлік. */
export function growTeam(x: DubTeam, max: number, now: number): { team: DubTeam; added: number } {
  if (x.n < 0) return { team: { ...x, n: max, seen: max }, added: 0 };
  if (max <= x.n) return { team: x, added: 0 };
  return { team: addNews(x, max, now), added: max - x.n };
}

/** Усі новини серій побачено (лишаються в списку тьмяними). */
export const markDubsSeen = (slug?: string) =>
  updateDubs((m) => {
    for (const [s, t] of Object.entries(m))
      if (!slug || s === slug) for (const [k, x] of Object.entries(t.teams)) t.teams[k] = markSeen(x);
    return m;
  });

/** Повідомлення сторінки налаштувань фону: перевірити зараз. */
export type DubCheckRequest = { type: 'hp-dubs'; op: 'check' };
export type DubCheckResult = { ok: boolean; found: number; error?: string };

/** Дописати постер тайтлу й лого команд, яким їх бракує (записи до 0.8.4); лічильників не міняє. */
export const setDubArt = (slug: string, art: { img?: string; logos?: Record<string, string | undefined> }) =>
  updateDubs((m) => {
    const t = m[slug];
    if (!t) return m;
    if (art.img && /^https:\/\//.test(art.img)) t.img = art.img;
    for (const [k, u] of Object.entries(art.logos ?? {})) {
      const logo = safeLogo(u);
      if (logo && t.teams[k]) t.teams[k].logo = logo;
    }
    return m;
  });
