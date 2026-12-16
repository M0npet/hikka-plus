/*
 * Стрічка наших новин одним списком: нові серії (src/watch/dub-alerts.ts, пункт = команда тайтлу) і нові розділи
 * (src/features/chapter-alerts.ts, пункт = тайтл) — за часом, найновіші згори. Прочитані лишаються тьмяними.
 * Показують її: група в «Сповіщеннях» Hikka (src/ui/notes-list.tsx) і наша кнопка поруч із дзвіночком
 * (src/ui/notes-button.tsx). Тут — лише дані й синхронний знімок для монтування; без запитів.
 */
import { chapPrefsItem, chapsItem, getChapPrefs, type ChapMap, type ChapPrefs } from '../features/chapter-alerts';
import type { ReadKind } from '../core/page';
import { unread } from '../core/news';
import { dubPrefsItem, dubsItem, getDubPrefs, shownTeams, type DubMap, type DubPrefs } from '../watch/dub-alerts';

type Base = {
  /** Унікальний ключ пункту. */
  id: string;
  /** Шлях тайтлу на hikka.io. */
  path: string;
  title: string;
  img?: string;
  /** Коли прийшла новина. */
  at: number;
  unread: boolean;
};
export type DubEntry = Base & {
  type: 'dub';
  slug: string;
  team: string;
  tn: string;
  logo?: string;
  from: number;
  to: number;
};
export type ChapEntry = Base & { type: 'chap'; key: string; sn: string; t: string; n: number; many: boolean };
export type NoteEntry = DubEntry | ChapEntry;

/** `<kind>:<slug>` → частини. */
export const splitChapKey = (key: string): [ReadKind, string] => {
  const i = key.indexOf(':');
  return [key.slice(0, i) as ReadKind, key.slice(i + 1)];
};

/** Де показуємо: `hikka` — у «Сповіщеннях» Hikka (свої вимикачі), `own` — наша кнопка (усе, що відстежується). */
export type FeedWhere = 'hikka' | 'own';

/** Усі новини одним списком, найновіші згори. */
export function buildFeed(dubs: DubMap, chaps: ChapMap, dp: DubPrefs, cp: ChapPrefs, where: FeedWhere): NoteEntry[] {
  const out: NoteEntry[] = [];
  if (dp.on && (where === 'own' || dp.hikka !== false))
    for (const [slug, t] of Object.entries(dubs))
      for (const [team, x] of shownTeams(t, dp.kind)) {
        if (!x.nf || !t.name) continue;
        out.push({
          type: 'dub',
          id: `d:${slug}:${team}`,
          path: `/anime/${encodeURIComponent(slug)}`,
          title: t.name,
          img: t.img,
          at: x.nu,
          unread: unread(x) > 0,
          slug,
          team,
          tn: x.tn,
          logo: x.logo,
          from: x.nf,
          to: x.n,
        });
      }
  if (cp.on && (where === 'own' || cp.hikka !== false))
    for (const [key, t] of Object.entries(chaps)) {
      if (!t.nf) continue;
      const [kind, slug] = splitChapKey(key);
      out.push({
        type: 'chap',
        id: `c:${key}`,
        path: `/${kind}/${encodeURIComponent(slug)}`,
        title: t.name,
        img: t.img,
        at: t.nu,
        unread: unread(t) > 0,
        key,
        sn: t.sn,
        t: t.t,
        n: t.n,
        many: t.n - t.nf > 0,
      });
    }
  return out.sort((a, b) => Number(b.unread) - Number(a.unread) || b.at - a.at);
}

export const unreadCount = (feed: NoteEntry[]) => feed.reduce((s, e) => s + Number(e.unread), 0);

type Snap = { dubs: DubMap; chaps: ChapMap; dp: DubPrefs; cp: ChapPrefs };
let snap: Snap | null = null;

/** Стежимо хоч за чимось (серії чи розділи) — показувати нашу кнопку сповіщень. */
export const notesOn = () => !!snap && (snap.dp.on || snap.cp.on);
export const feedOf = (where: FeedWhere) =>
  snap ? buildFeed(snap.dubs, snap.chaps, snap.dp, snap.cp, where) : ([] as NoteEntry[]);

const subs = new Set<() => void>();
let stop: (() => void) | null = null;

/** Одна підписка на сховище на весь content script, скільки б не було слухачів. */
function start(): () => void {
  const load = async () => {
    const [dubs, chaps, dp, cp] = await Promise.all([
      dubsItem.getValue(),
      chapsItem.getValue(),
      getDubPrefs(),
      getChapPrefs(),
    ]);
    snap = { dubs, chaps, dp, cp };
    subs.forEach((cb) => cb());
  };
  void load();
  const offs = [dubsItem.watch(load), chapsItem.watch(load), dubPrefsItem.watch(load), chapPrefsItem.watch(load)];
  return () => offs.forEach((f) => f());
}

/** Слухати зміни стрічки (є знімок — одразу викликає). Повертає відписку; останній відписався — підписку знято. */
export function watchFeed(onChange: () => void): () => void {
  subs.add(onChange);
  if (!stop) stop = start();
  else if (snap) onChange();
  return () => {
    subs.delete(onChange);
    if (subs.size) return;
    stop?.();
    stop = null;
    snap = null;
  };
}
