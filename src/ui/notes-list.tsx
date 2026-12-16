/*
 * Стрічка наших новин (src/ui/notes-feed.ts) пунктами в стилі Hikka: група в «Сповіщеннях» Hikka (`HikkaNotes`) і
 * вміст меню нашої кнопки (`NotesList`, src/ui/notes-button.tsx). Пункт — постер зі значком (лого команди чи книжка),
 * назва, що вийшло, час; прочитані — тьмяні. Записам без постера чи лого дописуємо їх тут (`fillArt`) — лише показаним
 * і раз на сторінку.
 */
import { useEffect, useRef, useState } from 'react';
import { fetchHikkaTitle } from '../core/hikka';
import { getJson } from '../core/net';
import { setChapImg } from '../features/chapter-alerts';
import { fetchHikkaAnime } from '../watch/hikka-anime';
import { mikaiTeam, setDubArt, type MikaiPlayerLite } from '../watch/dub-alerts';
import { markAllNotesSeen, NoteGroup, NoteItem, notesOpen } from './hikka-notes';
import { feedOf, splitChapKey, unreadCount, watchFeed, type FeedWhere, type NoteEntry } from './notes-feed';
import { IconBook, IconMic } from './icons';

/** У списку Hikka — усе непрочитане й кілька останніх прочитаних (її список і так довгий). */
const HIKKA_READ_KEEP = 5;
const OWN_MAX = 40;

// Пункти, яким уже пробували дописати постер/лого на цій сторінці, — щоб не питати знову при кожному відкритті.
const tried = new Set<string>();

async function fillArt(e: NoteEntry) {
  if (tried.has(e.id)) return;
  tried.add(e.id);
  if (e.type === 'chap') {
    const img = await fetchHikkaTitle(...splitChapKey(e.key)).then(
      (t) => t.image,
      () => undefined,
    );
    if (img) await setChapImg(e.key, img);
    return;
  }
  const [img, logo] = await Promise.all([
    e.img
      ? undefined
      : fetchHikkaAnime(e.slug).then(
          (a) => a.image ?? undefined,
          () => undefined,
        ),
    e.logo
      ? undefined
      : getJson<{ result?: MikaiPlayerLite }>(
          `https://api.mikai.me/public/v1/anime/hikka:${encodeURIComponent(e.slug)}/player`,
        ).then(
          (r) => mikaiTeam(r.result, e.team).logo,
          () => undefined,
        ),
  ]);
  if (img || logo) await setDubArt(e.slug, { img, logos: { [e.team]: logo } });
}

/** Стрічка з підпискою на зміни (знімок у notes-feed.ts уже тримає content script). */
function useFeed(where: FeedWhere): NoteEntry[] {
  const [feed, setFeed] = useState(() => feedOf(where));
  useEffect(() => watchFeed(() => setFeed(feedOf(where))), [where]);
  return feed;
}

function Entry({ e, onGo }: { e: NoteEntry; onGo?: () => void }) {
  if (e.type === 'chap')
    return (
      <NoteItem
        path={e.path}
        title={e.title}
        img={e.img}
        icon={<IconBook />}
        badge={
          <span className="hp-dnotes__badge">
            <IconBook />
          </span>
        }
        at={e.at}
        read={!e.unread}
        onGo={onGo}
      >
        {/* Номери розділів бувають дробові й з пропусками — «a–b», як у серій, збрехало б. */}
        {e.many ? 'Вийшли нові розділи, останній — ' : 'Вийшов розділ '}
        <b>{e.n}</b> на {e.sn}
        {e.t ? ` · ${e.t}` : ''}
      </NoteItem>
    );
  const sub = e.team.endsWith(':sub');
  return (
    <NoteItem
      path={e.path}
      title={e.title}
      img={e.img}
      icon={<IconMic />}
      badge={
        <span className={e.logo ? 'hp-dnotes__badge hp-dnotes__badge--logo' : 'hp-dnotes__badge'}>
          {e.logo ? <img src={e.logo} alt={e.tn} title={e.tn} loading="lazy" /> : <IconMic />}
        </span>
      }
      at={e.at}
      read={!e.unread}
      onGo={onGo}
    >
      {e.to > e.from ? (
        <>
          Вийшли серії{' '}
          <b>
            {e.from}–{e.to}
          </b>
        </>
      ) : (
        <>
          Вийшла <b>{e.to}</b> серія
        </>
      )}{' '}
      {sub ? 'в субтитрах' : 'в озвучці'} {e.tn}
    </NoteItem>
  );
}

/** Дописати постер/лого показаним пунктам, яким бракує. Ефект — лише коли змінився склад таких пунктів (список — через ref). */
function useFillArt(list: NoteEntry[]) {
  const listRef = useRef(list);
  listRef.current = list;
  const missing = list
    .filter((e) => !e.img || (e.type === 'dub' && !e.logo))
    .map((e) => e.id)
    .join('|');
  useEffect(() => {
    if (!missing) return;
    const ids = new Set(missing.split('|'));
    for (const e of listRef.current) if (ids.has(e.id)) void fillArt(e);
  }, [missing]);
}

/** Група «Hikka Plus» у виспадному списку «Сповіщення» Hikka. */
export function HikkaNotes() {
  const feed = useFeed('hikka');
  let read = 0;
  const list = feed.filter((e) => e.unread || read++ < HIKKA_READ_KEEP);
  useFillArt(list);
  if (!list.length) return null;
  return (
    <NoteGroup label="Hikka Plus" hikka onRead={unreadCount(list) ? () => void markAllNotesSeen() : undefined}>
      {list.map((e) => (
        <Entry key={e.id} e={e} />
      ))}
    </NoteGroup>
  );
}

/** Вміст меню нашої кнопки: уся стрічка (до OWN_MAX). */
export function NotesList({ onGo }: { onGo: () => void }) {
  const feed = useFeed('own').slice(0, OWN_MAX);
  useFillArt(feed);
  if (!feed.length)
    return (
      <p className="hp-notes__empty">
        Тут з'являться нові серії в озвучках і нові розділи тайтлів, за якими ви стежите.
      </p>
    );
  return (
    <div className="hp-notes__list">
      {feed.map((e) => (
        <Entry key={e.id} e={e} onGo={onGo} />
      ))}
    </div>
  );
}

/** Монтувати групу в списку Hikka: список відкрито й є що показати. */
export const shouldMountHikkaNotes = () => notesOpen() && feedOf('hikka').length > 0;
