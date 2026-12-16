/*
 * Нові серії в озвучках (не нові серії взагалі — це є на Hikka, а нові серії в обраній озвучці).
 *
 * Що стежимо: тайтли, які користувач дивився в нашому плеєрі (є переглянута серія й обрана команда Mikai), і всі тайтли
 * його списку «Дивлюсь» (`autoTrackDubs`, зі знімка кешу Hikka): там команду не обирали — фон бере озвучку з найбільшим
 * числом серій (`auto`), перша перевірка — лише відлік (`n` = −1 → без сповіщення). Разом — до MAX_TRACK.
 * Content script при відкритті тайтлу записує `local:hp:dubs[slug]` = {назва, команда, скільки серій у команди на Mikai};
 * `seen` = те саме число (користувач бачив, що вийшло). Фон раз на `dubEvery` хв (налаштування) питає публічний API Mikai
 * (GET api.mikai.me/public/v1/anime/hikka:<slug>/player — той самий запит, що й плеєр, Mikai дозволили) і, якщо в команди
 * серій більше, ніж `n`, оновлює `n` → лічильник на іконці (n − seen по всіх тайтлах) і, за бажанням, сповіщення браузера.
 * Свого сервера немає; запити — лише з фону, без cookie.
 */
import { pickEvery } from '../core/check-every';
import { storage } from '#imports';
import { teamKey } from './team-key';

export type DubTrack = {
  /** Назва тайтлу (українська, інакше англійська/японська з Hikka). */
  name: string;
  /** Ключ команди — як у плеєрі (`teamKey`). */
  team: string;
  /** Назва команди для показу. */
  tn: string;
  /** Скільки серій у команди на Mikai (найбільший номер) — за останньою перевіркою. */
  n: number;
  /** Скільки серій було, коли користувач востаннє відкривав тайтл. */
  seen: number;
  /** Коли користувач востаннє відкривав тайтл. */
  at: number;
  /** Коли востаннє з'явилася нова серія (або коли почали стежити). */
  nu: number;
  /** Постер Hikka (https) — для пункту в «Сповіщеннях» Hikka. */
  img?: string;
  /** Лого команди з Mikai (images.mikai.me) — значок на постері в «Сповіщеннях» Hikka. */
  logo?: string;
  /** Id тайтлу на AnimeON, якщо команда є там: фон питає й AnimeON (команди, яких на Mikai немає). */
  ao?: number;
  /** Коли фон востаннє перевірив тайтл — першими перевіряємо найдавніші (перевірку могли перервати). */
  ck?: number;
  /** Зі списку «Дивлюсь»: команду обрав фон (найбільше серій), доки користувач не вибере свою в плеєрі. */
  auto?: 1;
};

export type DubMap = Record<string, DubTrack>;

export type DubPrefs = {
  /** Стежити за новими серіями в озвучках. */
  on: boolean;
  /** Число нових серій на іконці розширення. */
  badge: boolean;
  /** Сповіщення браузера (потрібен дозвіл notifications, необов'язковий). */
  notify: boolean;
  /** Як часто перевіряти, хв (`CHECK_EVERY`). */
  every?: number;
  /** Пункти в списку «Сповіщення» самої Hikka (dub-notes.tsx); немає — увімкнено. */
  hikka?: boolean;
};

/** Навіть 15 хв × MAX_TRACK — ≈ 6 запитів на хвилину, ліміт Mikai — 300/хв. */
export const DEFAULT_EVERY = 30;
export const DEFAULT_DUB_PREFS: DubPrefs = { on: true, badge: true, notify: false, every: DEFAULT_EVERY };
export const MAX_TRACK = 80;

/** Частота з налаштувань; зіпсоване чи старе значення — типова. */
export const dubEvery = (p: Pick<DubPrefs, 'every'>): number => pickEvery(p.every, DEFAULT_EVERY);

/** Тайтл без нових серій і без заходів так довго — перестаємо стежити (закінчився чи кинули). */
const STALE_MS = 60 * 86_400_000;

export const dubsItem = storage.defineItem<DubMap>('local:hp:dubs', { fallback: {} });
export const dubPrefsItem = storage.defineItem<DubPrefs>('local:hp:dubPrefs', { fallback: DEFAULT_DUB_PREFS });
/** Час останньої перевірки (мс) — щоб не питати Mikai частіше, ніж треба, і показати в налаштуваннях. */
export const dubCheckItem = storage.defineItem<number>('local:hp:dubCheck', { fallback: 0 });

export const getDubPrefs = async (): Promise<DubPrefs> => ({
  ...DEFAULT_DUB_PREFS,
  ...(await dubPrefsItem.getValue()),
});

/** Нових (непобачених) серій у тайтлі. */
export const dubNew = (t: DubTrack) => Math.max(0, t.n - t.seen);
export const dubNewTotal = (m: DubMap) => Object.values(m).reduce((s, t) => s + dubNew(t), 0);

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

const PROVIDERS = new Set(['moon', 'ashdi', 'fenix']);

/**
 * Команда `team` (ключ `teamKey`) у відповіді плеєра Mikai: найбільший номер серії — лише серії з плеєрами, які ми
 * показуємо (0 — немає), і її лого.
 */
/** Відповідь AnimeON `/api/player/<id>/translations` — лише потрібні поля (без імпорту providers.ts у фон). */
export type AnimeonLite = {
  translations?: {
    translation?: { name?: string; isSub?: boolean };
    player?: { name?: string; episodesCount?: number }[];
  }[];
};
const AO_PLAYERS = new Set(['Moon', 'Ashdi', 'Fenix']);

/** Команда `team` на AnimeON: скільки серій у її плеєрах, які ми показуємо (0 — немає). */
export function animeonTeam(r: AnimeonLite | undefined, team: string): number {
  let max = 0;
  for (const t of r?.translations ?? []) {
    const name = t.translation?.name?.trim();
    if (!name || teamKey(name, !!t.translation?.isSub) !== team) continue;
    for (const p of t.player ?? [])
      if (p.name && AO_PLAYERS.has(p.name) && (p.episodesCount ?? 0) > max) max = p.episodesCount!;
  }
  return max;
}

export function mikaiTeam(r: MikaiPlayerLite | undefined, team: string): { max: number; logo?: string } {
  if (!r || r.licensed) return { max: 0 };
  let max = 0;
  let logo: string | undefined;
  for (const rel of r.releases ?? []) {
    const names = (rel.teams ?? []).map((t) => t?.name?.trim()).filter(Boolean) as string[];
    if (!names.length || teamKey(names.join(' & '), rel.kind === 'sub') !== team) continue;
    logo ??= safeLogo(rel.teams?.find((t) => t?.avatar?.small?.webp)?.avatar?.small?.webp);
    for (const ep of rel.episodes ?? [])
      if (Number.isFinite(ep.number) && ep.number > max && (ep.sources ?? []).some((s) => PROVIDERS.has(s.provider)))
        max = ep.number;
  }
  return { max, logo };
}

const DAY_MS = 24 * 3600_000;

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

/** Найменш потрібні тайтли — геть, щоб лишилось ≤ MAX_TRACK і без давно мертвих. */
export function pruneDubs(m: DubMap, now = Date.now()): DubMap {
  const live = Object.entries(m).filter(([, t]) => now - Math.max(t.at, t.nu) < STALE_MS);
  live.sort(([, a], [, b]) => Math.max(b.at, b.nu) - Math.max(a.at, a.nu));
  return Object.fromEntries(live.slice(0, MAX_TRACK));
}

/**
 * Content script, тайтл відкрито: стежити за командою, яку користувач дивиться (якщо вже щось переглянув),
 * і вважати все, що вийшло, побаченим. n — серій у команди на Mikai (0 — команди на Mikai немає: не стежимо).
 */
export async function noteDubSeen(
  slug: string,
  t: { name: string; team: string; tn: string; n: number; img?: string | null; logo?: string; ao?: number },
) {
  const img = t.img && /^https:\/\//.test(t.img) ? t.img : undefined;
  const logo = safeLogo(t.logo);
  if (!(await getDubPrefs()).on) return;
  const now = Date.now();
  await updateDubs((m) => {
    const cur = m[slug];
    if (!t.n) {
      if (cur?.team === t.team) delete m[slug];
      return m;
    }
    const keep = cur && cur.team === t.team && cur.n === t.n;
    // Те саме й «at» свіже (до доби) — нічого не міняємо: at потрібен лише для чистки через 60 днів.
    const same = cur?.name === t.name && cur.tn === t.tn && cur.img === img && cur.logo === logo && cur.ao === t.ao;
    if (keep && cur.seen === t.n && same && now - cur.at < DAY_MS) return m;
    m[slug] = { name: t.name, team: t.team, tn: t.tn, n: t.n, seen: t.n, at: now, nu: keep ? cur.nu : now };
    if (img) m[slug].img = img;
    if (logo) m[slug].logo = logo;
    if (t.ao) m[slug].ao = t.ao;
    if (cur?.ck) m[slug].ck = cur.ck;
    return pruneDubs(m, now);
  });
}

/**
 * Тайтли зі статусом «Дивлюсь» у списку Hikka (знімок кешу Hikka, src/cards/cards.ts) — під нагляд, навіть якщо їх
 * не відкривали з розширенням: команда — та, де найбільше серій (`auto`), назву й постер дописує фон. Наявні записи
 * (команду обрано в плеєрі) не чіпаємо, лише освіжаємо `at` раз на добу — інакше їх прибрала б чистка через 60 днів.
 */
export async function autoTrackDubs(slugs: string[]) {
  if (!slugs.length || !(await getDubPrefs()).on) return;
  const now = Date.now();
  await updateDubs((m) => {
    for (const slug of slugs) {
      const cur = m[slug];
      if (cur) {
        if (now - cur.at > DAY_MS) cur.at = now;
        continue;
      }
      if (Object.keys(m).length >= MAX_TRACK) break;
      m[slug] = { name: '', team: '', tn: '', n: -1, seen: 0, at: now, nu: now, auto: 1 };
    }
    return m;
  });
}

/** Озвучка з найбільшим числом серій у відповіді плеєра Mikai (для `auto`); субтитри — лише якщо озвучки немає. */
export function bestMikaiTeam(
  r: MikaiPlayerLite | undefined,
): { team: string; tn: string; max: number; logo?: string } | null {
  let best: { team: string; tn: string; max: number; logo?: string; sub: boolean } | null = null;
  for (const rel of r?.releases ?? []) {
    const names = (rel.teams ?? []).map((t) => t?.name?.trim()).filter(Boolean) as string[];
    if (!names.length) continue;
    const sub = rel.kind === 'sub';
    const team = teamKey(names.join(' & '), sub);
    const { max, logo } = mikaiTeam(r, team);
    if (!max) continue;
    if (!best || (best.sub && !sub) || (best.sub === sub && max > best.max))
      best = { team, tn: names.join(' & '), max, logo, sub };
  }
  return best && { team: best.team, tn: best.tn, max: best.max, logo: best.logo };
}

export const forgetDub = (slug: string) =>
  updateDubs((m) => {
    delete m[slug];
    return m;
  });

/** Повідомлення сторінки налаштувань фону: перевірити зараз. */
export type DubCheckRequest = { type: 'hp-dubs'; op: 'check' };
export type DubCheckResult = { ok: boolean; found: number; error?: string };

/** Дописати постер і лого тайтлу, яким їх бракує (записи до 0.8.4); не міняє n, seen, nu. */
export const setDubArt = (slug: string, art: { img?: string; logo?: string }) =>
  updateDubs((m) => {
    const t = m[slug];
    if (!t) return m;
    if (art.img && /^https:\/\//.test(art.img)) t.img = art.img;
    const logo = safeLogo(art.logo);
    if (logo) t.logo = logo;
    return m;
  });
