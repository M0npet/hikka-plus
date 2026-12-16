/*
 * Нові серії в озвучках (dub-alerts.ts) — пунктами у виспадному списку «Сповіщення» самої Hikka, у її стилі:
 * постер зі значком, назва, «Вийшла N серія в озвучці …», час (спільна розмітка — src/ui/hikka-notes.tsx).
 * Відкриття тайтлу позначає серії побаченими (`noteDubSeen`). Значок на постері — лого команди з Mikai; записам
 * без постера чи лого дописуємо їх тут (`fillArt`), фон — лого під час перевірки.
 */
import { useEffect, useState } from 'react';
import { IconMic } from '../ui/icons';
import { markDubsSeen, NoteGroup, NoteItem, notesOpen } from '../ui/hikka-notes';
import { getJson } from '../core/net';
import { fetchHikkaAnime } from './hikka-anime';
import {
  dubNew,
  dubsItem,
  getDubPrefs,
  dubPrefsItem,
  mikaiTeam,
  setDubArt,
  type DubMap,
  type DubPrefs,
  type MikaiPlayerLite,
} from './dub-alerts';

// Знімок для shouldMount (синхронний): чи є що показати.
let snap: { dubs: DubMap; prefs: DubPrefs } | null = null;
const hasNews = () =>
  !!snap && snap.prefs.on && snap.prefs.hikka !== false && Object.values(snap.dubs).some((t) => dubNew(t) > 0);

/** Скільки пунктів покажемо в «Сповіщеннях» (тайтл = пункт) — для числа на дзвіночку (src/ui/hikka-bell.ts). */
export const dubNoteCount = () =>
  snap && snap.prefs.on && snap.prefs.hikka !== false
    ? Object.values(snap.dubs).filter((t) => dubNew(t) > 0).length
    : 0;

export const shouldMountDubNotes = () => hasNews() && notesOpen();

/** Content script: стежити за даними; onChange — перевірити монтування. Повертає відписку. */
export function watchDubNotes(onChange: () => void): () => void {
  const load = async () => {
    snap = { dubs: await dubsItem.getValue(), prefs: await getDubPrefs() };
    onChange();
  };
  void load();
  const a = dubsItem.watch(() => void load());
  const b = dubPrefsItem.watch(() => void load());
  return () => {
    a();
    b();
  };
}

// Тайтли, яким уже пробували дописати постер/лого на цій сторінці, — щоб не питати знову при кожному відкритті меню.
const tried = new Set<string>();

/** Постер (Hikka) і лого команди (Mikai) для записів, що стежаться ще з 0.8.3 і раніше, — один раз, лише показаних. */
async function fillArt(slug: string, team: string, need: { img: boolean; logo: boolean }) {
  if (tried.has(slug)) return;
  tried.add(slug);
  const [img, logo] = await Promise.all([
    need.img
      ? fetchHikkaAnime(slug).then(
          (a) => a.image ?? undefined,
          () => undefined,
        )
      : undefined,
    need.logo
      ? getJson<{ result?: MikaiPlayerLite }>(
          `https://api.mikai.me/public/v1/anime/hikka:${encodeURIComponent(slug)}/player`,
        ).then(
          (r) => mikaiTeam(r.result, team).logo,
          () => undefined,
        )
      : undefined,
  ]);
  if (img || logo) await setDubArt(slug, { img, logo });
}

export function DubNotes() {
  const [dubs, setDubs] = useState<DubMap>(snap?.dubs ?? {});
  useEffect(() => {
    void dubsItem.getValue().then(setDubs);
    return dubsItem.watch((v) => setDubs(v ?? {}));
  }, []);
  const rows = Object.entries(dubs)
    .filter(([, t]) => dubNew(t) > 0)
    .sort(([, a], [, b]) => b.nu - a.nu);
  const missing = rows
    .filter(([, t]) => !t.img || !t.logo)
    .map(([slug, t]) => `${slug}\n${t.team}\n${t.img ? 1 : 0}${t.logo ? 1 : 0}`)
    .join('|');
  useEffect(() => {
    for (const row of missing ? missing.split('|') : []) {
      const [slug, team, flags] = row.split('\n') as [string, string, string];
      void fillArt(slug, team, { img: flags[0] === '0', logo: flags[1] === '0' });
    }
  }, [missing]);
  if (!rows.length) return null;
  return (
    <NoteGroup label="Нові серії в озвучках" onRead={() => void markDubsSeen()}>
      {rows.map(([slug, t]) => (
        <NoteItem
          key={slug}
          path={`/anime/${encodeURIComponent(slug)}`}
          title={t.name}
          img={t.img}
          icon={<IconMic />}
          badge={
            <span className={t.logo ? 'hp-dnotes__badge hp-dnotes__badge--logo' : 'hp-dnotes__badge'}>
              {t.logo ? <img src={t.logo} alt={t.tn} title={t.tn} loading="lazy" /> : <IconMic />}
            </span>
          }
          at={t.nu}
        >
          {dubNew(t) > 1 ? (
            <>
              Вийшли серії{' '}
              <b>
                {t.seen + 1}–{t.n}
              </b>
            </>
          ) : (
            <>
              Вийшла <b>{t.n}</b> серія
            </>
          )}{' '}
          в озвучці {t.tn}
        </NoteItem>
      ))}
    </NoteGroup>
  );
}
