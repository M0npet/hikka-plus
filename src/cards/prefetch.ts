/**
 * Передзавантаження для карток манґи/манхви/ранобе (MK 2026-12-01: «чтобы расширение само подгружало сколько розділів
 * и постеры сразу, а не на заходе на тайтл… максимально оптимизированно»).
 *
 * Плашка «▶ N нових розділів» і український постер тримаються на прив'язці до джерела, а її досі робив лише автопідбір
 * на сторінці тайтлу. Тут — той самий автопідбір (`autoBind`), але з карток, які користувач бачить:
 *  - видимість — IntersectionObserver на посиланні картки (без замірів розкладки й без слухача прокрутки);
 *  - одна черга на всі вкладки (замок `local:hp:prefetchLock`), по одному тайтлу, пауза між тайтлами, вкладка у фоні — стоп;
 *  - спершу «Читаю» (для плашки), потім решта (лише постер);
 *  - для плашки — джерела за пріоритетом до ПЕРШОГО знайденого (далі шукає сторінка тайтлу, як і раніше), потім
 *    найновіші розділи одним запитом (`getLatest`); для постера — лише джерела постерів (`COVER_SOURCES`) до першого
 *    ТОЧНОГО збігу, обкладинка — з результату пошуку (без окремого getTitle);
 *  - «не знайдено» — на 3 дні (як і на сторінці тайтлу), спробу тайтлу пам'ятаємо 3 дні (`local:hp:prefetch`);
 *  - 429 — net.ts ставить паузу на сайт, це джерело пропускаємо.
 */
import { storage } from '#imports';
import { fetchHikkaTitle, titleNames } from '../core/hikka';
import { isRateLimit } from '../core/net';
import type { ReadKind } from '../core/page';
import { getBinding } from '../core/store';
import { autoBind, knownMiss } from '../features/auto-bind';
import { getSource, sourcesFor } from '../sources/registry';
import type { RemoteTitle } from '../sources/types';
import { COVER_SOURCES, coversItem, noteCover, sure } from './covers';
import { latestChapters, noteReleased, releasedItem } from './released';

const TRIED_TTL = 3 * 24 * 3600 * 1000;
const MAX_TRIED = 1500;
const GAP_MS = 500; // між тайтлами — не навантажувати сайти
const LOCK_MS = 30_000;

const triedItem = storage.defineItem<Record<string, number>>('local:hp:prefetch', { fallback: {} });
const lockItem = storage.defineItem<number>('local:hp:prefetchLock', { fallback: 0 });

export interface BookWant {
  /** `<manga|novel>:<slug>` */
  key: string;
  /** Потрібне число розділів (тайтл у «Читаю»). */
  count: boolean;
  /** Потрібен український постер. */
  cover: boolean;
}

let tried: Record<string, number> | null = null;
const loadTried = async () => (tried ??= await triedItem.getValue().catch(() => ({})));
let triedDirty = false;
/** Забути спроби цих тайтлів — щоб передзавантаження взяло їх знову (напр. після очистки кривих постерів). */
export async function forgetTried(keys: string[]) {
  await loadTried();
  for (const k of keys) delete tried![k];
  flushTried();
}
function flushTried() {
  if (triedDirty || !tried) return;
  triedDirty = true;
  // Пачкою: один запис на кілька тайтлів.
  setTimeout(() => {
    triedDirty = false;
    const m = tried!;
    const keys = Object.keys(m);
    const now = Date.now();
    for (const k of keys) if (now - m[k]! > TRIED_TTL) delete m[k];
    const left = Object.keys(m);
    if (left.length > MAX_TRIED)
      for (const k of left.sort((a, b) => m[a]! - m[b]!).slice(0, left.length - MAX_TRIED)) delete m[k];
    void triedItem.setValue(m).catch(() => {});
  }, 3000);
}

/** Синхронно, без сховища: чи варто взагалі стежити за цією карткою (спроба ще не відома — так). */
export const fresh = (key: string) => !tried || !(Date.now() - (tried[key] ?? 0) < TRIED_TTL);

const queue = new Map<string, BookWant>();
let running = false;

export function wantBooks(list: BookWant[]) {
  for (const w of list) {
    const q = queue.get(w.key);
    queue.set(w.key, q ? { key: w.key, count: q.count || w.count, cover: q.cover || w.cover } : w);
  }
  void run();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const visible = () =>
  document.hidden
    ? new Promise<void>((r) => document.addEventListener('visibilitychange', () => r(), { once: true }))
    : null;

async function run() {
  if (running || !queue.size) return;
  running = true;
  try {
    await loadTried();
    while (queue.size) {
      const wait = visible();
      if (wait) {
        await wait;
        continue;
      }
      // Інша вкладка вже працює — лишаємо чергу; наступний прохід карток спробує знову.
      const now = Date.now();
      const held = await lockItem.getValue().catch(() => 0);
      if (held && now - held < LOCK_MS && held !== lockMine) return;
      lockMine = now;
      await lockItem.setValue(now).catch(() => {});
      // «Читаю» — першими: плашка важливіша за постер.
      const w = [...queue.values()].find((x) => x.count) ?? queue.values().next().value!;
      queue.delete(w.key);
      if (!fresh(w.key)) continue;
      await one(w).catch(() => {});
      tried![w.key] = Date.now();
      flushTried();
      await sleep(GAP_MS);
    }
  } finally {
    running = false;
    if (lockMine) {
      lockMine = 0;
      await lockItem.setValue(0).catch(() => {});
    }
  }
}
let lockMine = 0;
let kickAt = 0;

async function one(w: BookWant) {
  const i = w.key.indexOf(':');
  const kind = w.key.slice(0, i) as ReadKind;
  const slug = w.key.slice(i + 1);
  // Стан могли вже заповнити (сторінка тайтлу в іншій вкладці, фон) — тоді нічого не робимо.
  const [rel, cov] = await Promise.all([releasedItem.getValue(), coversItem.getValue()]);
  const needCount = w.count && !rel[w.key];
  const needCover = w.cover && !cov[w.key];
  if (!needCount && !needCover) return;

  const hikka = await fetchHikkaTitle(kind, slug); // 1 запит до Hikka (кеш на сторінку)
  const names = titleNames(hikka);
  const b = await getBinding(kind, slug);
  const srcs = sourcesFor(kind);
  const writes: Promise<unknown>[] = [];
  const found: Record<string, RemoteTitle> = {};
  const bound = (id: string) =>
    found[id] ? { remoteId: found[id]!.id, exact: !!found[id]!.exact, manual: false } : b.links[id];
  const tryBind = async (id: string) => {
    const src = srcs.find((x) => x.id === id);
    // Прив'язка вже є або «не знайдено» свіже — не шукаємо (застаріле «не знайдено» — шукаємо знову, як сторінка тайтлу).
    if (!src || found[id] || b.links[id] || knownMiss(b, id)) return;
    const r = await autoBind(kind, slug, src, hikka, b, 0).catch(() => null);
    if (!r || r.limited) return;
    writes.push(r.write);
    if (r.remote) found[id] = r.remote;
  };

  if (needCount) {
    // Джерела за пріоритетом — до першого з прив'язкою (воно й стане активним на сторінці тайтлу).
    for (const s of srcs) {
      if (bound(s.id)) break;
      if (knownMiss(b, s.id)) continue;
      await tryBind(s.id);
      if (found[s.id]) break;
    }
  }
  if (needCover) {
    const enabled = new Set(srcs.map((s) => s.id));
    for (const id of COVER_SOURCES[kind]) {
      if (!enabled.has(id)) continue;
      const l = bound(id);
      if (l && (l.manual || l.exact || sure(b.links[id], names))) break; // точна прив'язка вже є
      if (l) continue; // прив'язка є, але неточна — постер з неї не беремо, шукати знову не треба
      if (knownMiss(b, id)) continue;
      await tryBind(id);
      if (found[id]?.exact) break;
    }
  }
  await Promise.all(writes);

  if (needCount) {
    const nb = await getBinding(kind, slug);
    const s = srcs.find((x) => nb.links[x.id]);
    const link = s && nb.links[s.id];
    if (s && link) {
      try {
        // Найновіші розділи одним запитом (getLatest), де джерело вміє.
        const list = await latestChapters(getSource(s.id)!, link.remoteId);
        await noteReleased(kind, slug, s.id, link.remoteId, nb.teams[s.id] ?? '', list);
      } catch (e) {
        if (!isRateLimit(e)) {
          /* сайт не відповів — спробуємо через 3 дні або на сторінці тайтлу */
        }
      }
    }
  }
  if (needCover) {
    const hit = Object.entries(found).find(([, r]) => r.exact && r.cover);
    await noteCover(
      kind,
      slug,
      false,
      names,
      hit ? { s: hit[0], id: hit[1].id, cover: hit[1].cover } : undefined,
    ).catch(() => {});
  }
}

/**
 * Стежимо за картками, яким бракує плашки/постера: щойно посилання з'являється біля екрана (±300 px) — у чергу.
 * Повертає функцію, яку перебір карток кличе для кожного кандидата, і dispose.
 */
export function createBookWatcher() {
  const wants = new WeakMap<Element, BookWant>();
  const io = new IntersectionObserver(
    (entries) => {
      const list: BookWant[] = [];
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const w = wants.get(e.target);
        wants.delete(e.target);
        if (w) list.push(w);
      }
      if (list.length) wantBooks(list);
    },
    { rootMargin: '300px 0px' },
  );
  void loadTried();
  return {
    watch(a: Element, w: BookWant) {
      if (!fresh(w.key)) return;
      if (queue.has(w.key)) {
        // Черга стоїть (працювала інша вкладка) — раз на 5 с пробуємо знову.
        if (!running && Date.now() - kickAt > 5000) {
          kickAt = Date.now();
          void run();
        }
        return;
      }
      // Одне посилання може прийти й за плашкою, й за постером — об'єднуємо.
      const prev = wants.get(a);
      wants.set(a, prev ? { key: w.key, count: prev.count || w.count, cover: prev.cover || w.cover } : w);
      if (!prev) io.observe(a);
    },
    dispose: () => io.disconnect(),
  };
}
