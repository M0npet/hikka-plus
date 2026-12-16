/*
 * Нові розділи (chapter-alerts.ts) — пунктами у виспадному списку «Сповіщення» самої Hikka, поруч із новими серіями
 * в озвучках (спільна розмітка — src/ui/hikka-notes.tsx). Відкриття тайтлу позначає розділи побаченими
 * (`noteChapSeen`). Постер — з Hikka; записам без нього дописуємо тут (`fillImg`).
 */
import { useEffect, useState } from 'react';
import { fetchHikkaTitle } from '../core/hikka';
import type { ReadKind } from '../core/page';
import { IconBook } from '../ui/icons';
import { markChapsSeen, NOTES_ANCHORS, NoteGroup, NoteItem, notesOpen } from '../ui/hikka-notes';
import {
  chapNew,
  chapPrefsItem,
  chapsItem,
  getChapPrefs,
  setChapImg,
  type ChapMap,
  type ChapPrefs,
} from './chapter-alerts';

// Знімок для shouldMount (синхронний): чи є що показати.
let snap: { chaps: ChapMap; prefs: ChapPrefs } | null = null;
const hasNews = () =>
  !!snap && snap.prefs.on && snap.prefs.hikka !== false && Object.values(snap.chaps).some((t) => chapNew(t) > 0);

/** Скільки пунктів покажемо в «Сповіщеннях» (тайтл = пункт) — для числа на дзвіночку (src/ui/hikka-bell.ts). */
export const chapNoteCount = () =>
  snap && snap.prefs.on && snap.prefs.hikka !== false
    ? Object.values(snap.chaps).filter((t) => chapNew(t) > 0).length
    : 0;

/** Content script: стежити за даними; onChange — перевірити монтування. Повертає відписку. */
export function watchChapNotes(onChange: () => void): () => void {
  const load = async () => {
    snap = { chaps: await chapsItem.getValue(), prefs: await getChapPrefs() };
    onChange();
  };
  void load();
  const a = chapsItem.watch(() => void load());
  const b = chapPrefsItem.watch(() => void load());
  return () => {
    a();
    b();
  };
}

export const shouldMountChapNotes = () => hasNews() && notesOpen();

/** `<kind>:<slug>` → частини. */
const splitKey = (key: string): [ReadKind, string] => {
  const i = key.indexOf(':');
  return [key.slice(0, i) as ReadKind, key.slice(i + 1)];
};

/** Під новими серіями в озвучках, якщо вони є; інакше — першими у списку. */
export const CHAP_NOTES_ANCHORS = [{ selector: 'hikka-plus-dub-notes', append: 'after' }, ...NOTES_ANCHORS] as const;

// Тайтли, яким уже пробували дописати постер на цій сторінці, — щоб не питати знову при кожному відкритті меню.
const tried = new Set<string>();

async function fillImg(key: string) {
  if (tried.has(key)) return;
  tried.add(key);
  const img = await fetchHikkaTitle(...splitKey(key)).then(
    (t) => t.image,
    () => undefined,
  );
  if (img) await setChapImg(key, img);
}

export function ChapNotes() {
  const [chaps, setChaps] = useState<ChapMap>(snap?.chaps ?? {});
  useEffect(() => {
    void chapsItem.getValue().then(setChaps);
    return chapsItem.watch((v) => setChaps(v ?? {}));
  }, []);
  const rows = Object.entries(chaps)
    .filter(([, t]) => chapNew(t) > 0)
    .sort(([, a], [, b]) => b.nu - a.nu);
  const missing = rows
    .filter(([, t]) => !t.img)
    .map(([key]) => key)
    .join('|');
  useEffect(() => {
    for (const key of missing ? missing.split('|') : []) void fillImg(key);
  }, [missing]);
  if (!rows.length) return null;
  return (
    <NoteGroup label="Нові розділи" onRead={() => void markChapsSeen()}>
      {rows.map(([key, t]) => {
        const [kind, slug] = splitKey(key);
        return (
          <NoteItem
            key={key}
            path={`/${kind}/${encodeURIComponent(slug)}`}
            title={t.name}
            img={t.img}
            icon={<IconBook />}
            badge={
              <span className="hp-dnotes__badge">
                <IconBook />
              </span>
            }
            at={t.nu}
          >
            {/* Номери розділів бувають дробові й з пропусками — «a–b», як у серій, збрехало б. */}
            {chapNew(t) > 1 ? 'Вийшли нові розділи, останній — ' : 'Вийшов розділ '}
            <b>{t.n}</b> на {t.sn}
            {t.t ? ` · ${t.t}` : ''}
          </NoteItem>
        );
      })}
    </NoteGroup>
  );
}
