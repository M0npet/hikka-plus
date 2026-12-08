/*
 * Фон: перевірка нових серій в озвучках (див. dub-alerts.ts), сповіщення браузера; число на іконці — src/core/notify.ts.
 * Будильник раз на `dubEvery` хв з налаштувань (дозвіл alarms), змінили частоту — будильник перестворюємо; між тайтлами
 * пауза GAP_MS — Mikai дозволяє 300 запитів/хв, ми робимо ≤ MAX_TRACK раз на ≥ 15 хв.
 *
 * Чому по одному й одразу пишемо: фон (service worker у Chrome, event page у Firefox) браузер зупиняє після ~30 с без
 * подій розширення, а 40 тайтлів × (запит + пауза) — довше. Раніше все писалося наприкінці — перервана перевірка губила
 * знайдені серії, і сповіщення «не доходили». Тепер: кожен тайтл — свій запис і своє сповіщення, перед кожним — дешевий
 * виклик API розширення (тримає фон живим), найдавніше перевірені — першими (`ck`), тож перервана перевірка
 * продовжиться з того місця. Команди, яких немає на Mikai, — з AnimeON (`ao`).
 */
import { everyMs, syncAlarm } from '../core/check-every';
import { browser } from '#imports';
import { hookNotes, notesApi } from '../core/notify';
import {
  dubCheckItem,
  dubEvery,
  dubPrefsItem,
  animeonTeam,
  dubsItem,
  getDubPrefs,
  mikaiTeam,
  type AnimeonLite,
  type DubTrack,
  pruneDubs,
  updateDubs,
  type DubCheckResult,
} from './dub-alerts';

const ALARM = 'hp-dubs';
const GAP_MS = 1500;
const TIMEOUT_MS = 20_000;
const NOTE_PREFIX = 'hp-dub:';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function onNoteClick(id: string) {
  if (!id.startsWith(NOTE_PREFIX)) return;
  const slug = id.slice(NOTE_PREFIX.length);
  const url = slug
    ? `https://hikka.io/anime/${encodeURIComponent(slug)}`
    : browser.runtime.getURL('/options.html#player');
  void browser.tabs.create({ url });
}

type Fresh = { slug: string; name: string; tn: string; n: number; added: number };

async function notify(fresh: Fresh[]) {
  const api = notesApi();
  if (!api || !fresh.length) return;
  const iconUrl = browser.runtime.getURL('/icon/128.png');
  try {
    if (fresh.length <= 3) {
      for (const f of fresh)
        await api.create(`${NOTE_PREFIX}${f.slug}`, {
          type: 'basic',
          iconUrl,
          title: f.added > 1 ? `Нові серії в озвучці: ${f.added}` : 'Нова серія в озвучці',
          message: `${f.name}\n${f.tn} · серія ${f.n}`,
        });
    } else {
      await api.create(NOTE_PREFIX, {
        type: 'basic',
        iconUrl,
        title: `Нові серії в озвучках: ${fresh.length} тайтлів`,
        message: fresh
          .slice(0, 4)
          .map((f) => `${f.name} — серія ${f.n}`)
          .join('\n'),
      });
    }
  } catch {
    /* дозвіл забрали посеред перевірки */
  }
}

async function fetchJson(url: string): Promise<{ status: number; body?: unknown }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      credentials: 'omit',
      signal: ctrl.signal,
    });
    return { status: res.status, body: res.ok ? await res.json() : undefined };
  } catch {
    return { status: 0 };
  } finally {
    clearTimeout(timer);
  }
}

const syncDubAlarm = async () => syncAlarm(ALARM, dubEvery(await getDubPrefs()));

let running: Promise<DubCheckResult> | null = null;

/** Перевірити всі тайтли. force — не дивитися на час останньої перевірки (кнопка «Перевірити зараз»). */
export function checkDubs(force = false): Promise<DubCheckResult> {
  running ??= run(force).finally(() => (running = null));
  return running;
}

async function run(force: boolean): Promise<DubCheckResult> {
  const prefs = await getDubPrefs();
  if (!prefs.on) return { ok: true, found: 0 };
  const now = Date.now();
  if (!force && now - (await dubCheckItem.getValue()) < everyMs(dubEvery(prefs))) return { ok: true, found: 0 };
  await dubCheckItem.setValue(now);

  const tracked = pruneDubs(await dubsItem.getValue(), now);
  // Найдавніше перевірені — першими: перервану перевірку наступна продовжить.
  const order = Object.entries(tracked).sort(([, a], [, b]) => (a.ck ?? 0) - (b.ck ?? 0));
  let found = 0;
  let error: string | undefined;
  for (const [i, [slug, t]] of order.entries()) {
    if (i) await sleep(GAP_MS);
    void browser.runtime.getPlatformInfo().catch(() => {}); // подія розширення — фон не заснув посеред перевірки
    const r = await checkOne(slug, t);
    if (r === 'limit') {
      error = 'Mikai просить почекати — решту перевіримо наступного разу';
      break;
    }
    if (r === 'down') error = 'Mikai не відповів';
    else found += r;
  }
  await updateDubs((m) => pruneDubs(m, Date.now()));
  // Число на іконці перерахує watchBadge (src/core/notify.ts), якщо список змінився.
  return { ok: !error, found, error };
}

/**
 * Один тайтл: Mikai (+ AnimeON, якщо команда там) → одразу запис і сповіщення. Повертає, скільки тайтлів з новими
 * серіями (0 / 1), або 'limit' (429 — зупинитись) / 'down' (сайт не відповів).
 */
async function checkOne(slug: string, t: DubTrack): Promise<number | 'limit' | 'down'> {
  const mk = await fetchJson(`https://api.mikai.me/public/v1/anime/hikka:${encodeURIComponent(slug)}/player`);
  if (mk.status === 429) return 'limit';
  const fromMikai =
    mk.status === 200
      ? mikaiTeam((mk.body as { result?: Parameters<typeof mikaiTeam>[0] })?.result, t.team)
      : { max: 0, logo: undefined };
  let max = fromMikai.max;
  if (t.ao) {
    const ao = await fetchJson(`https://animeon.club/api/player/${t.ao}/translations`);
    if (ao.status === 200) max = Math.max(max, animeonTeam(ao.body as AnimeonLite, t.team));
  }
  const down = mk.status === 0 || mk.status >= 500;
  const now = Date.now();
  const hit: { f?: Fresh } = {};
  await updateDubs((m) => {
    const cur = m[slug];
    if (!cur) return m;
    cur.ck = now;
    if (fromMikai.logo && fromMikai.logo !== cur.logo) cur.logo = fromMikai.logo;
    // max ≤ n — користувач щойно відкрив тайтл і вже побачив; або сайт ще не віддав.
    if (max > cur.n) {
      hit.f = { slug, name: cur.name, tn: cur.tn, n: max, added: max - cur.n };
      m[slug] = { ...cur, n: max, nu: now };
    }
    return m;
  });
  if (hit.f) {
    if ((await getDubPrefs()).notify) await notify([hit.f]);
    return 1;
  }
  return down && !max ? 'down' : 0;
}

/** Запуск у фоні: будильник і клік по сповіщенню (число на іконці — src/core/notify.ts, watchBadge). */
export function startDubAlerts() {
  void syncDubAlarm();
  dubPrefsItem.watch(() => void syncDubAlarm());
  browser.alarms.onAlarm.addListener((a) => {
    if (a.name === ALARM) void checkDubs();
  });
  hookNotes(onNoteClick);
}
