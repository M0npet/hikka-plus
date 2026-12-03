import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { chapterKey, getProgress, updateProgress } from '../../core/store';
import { chapterLabel, type Chapter, type ChapterContent, type ReadSource } from '../../sources/types';
import type { TitleState } from '../title-state';
import type { Seg } from './feed';

export type Load =
  { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; content: ChapterContent };

/** Позиція, з якої вважаємо розділ дочитаним. */
export const DONE_AT = 0.985;

/**
 * Відкритий розділ: завантаження вмісту, місце, з якого продовжити, і збереження прогресу.
 * Розділ, на який стрічка перейшла сама прокруткою, не перезавантажуємо — він уже на екрані.
 */
export function useChapterLoad({
  s,
  source,
  chapter,
  scrollRef,
  feed,
  view,
}: {
  s: TitleState | null | undefined;
  source: ReadSource | undefined;
  chapter: Chapter | undefined;
  scrollRef: RefObject<HTMLDivElement | null>;
  feed: { takeOwnMove: (id: string) => boolean; reset: () => void; begin: (seg: Seg) => void };
  view: { setPage: (p: number) => void; setPos: (p: number) => void; setPageInfo: (t: string) => void };
}) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  /** Частка, з якої продовжити розділ (null — з початку). */
  const restoreRef = useRef<number | null>(null);
  /** Сторінка, з якої продовжити, — точніше за частку, поки картинки не завантажились. */
  const restorePageRef = useRef<number | null>(null);
  /** Куди ми самі прокрутили при відновленні позиції — такий стрибок не ховає панелі. */
  const programmaticTop = useRef<number | null>(null);
  /** «Назад» з першої сторінки: попередній розділ відкриваємо з останньої сторінки. */
  const atEndRef = useRef(false);
  const finishedRef = useRef(false);
  const { takeOwnMove, reset: resetFeed, begin: beginFeed } = feed;
  const { setPage, setPos, setPageInfo } = view;

  /** Зберегти позицію в розділі (і «прочитано», якщо дочитали). */
  const saveFor = useCallback(
    (
      chapter: Chapter | undefined,
      p: number,
      forceRead = false,
      keepRead = false,
      pg?: { page: number; pages: number },
    ) => {
      if (!s || !chapter || !source) return;
      const key = chapterKey(chapter.number);
      const done = !keepRead && (forceRead || p >= DONE_AT);
      void updateProgress(s.page.kind, s.page.slug, (pr) => {
        const prevCh = pr.chapters[key];
        return {
          ...pr,
          last: { key, label: chapterLabel(chapter), sourceId: source.id, chapterId: chapter.id },
          chapters: {
            ...pr.chapters,
            [key]: {
              pos: Math.max(0, Math.min(1, p)),
              read: done || !!prevCh?.read,
              at: Date.now(),
              ...(pg ? { page: pg.page, pages: pg.pages } : {}),
            },
          },
        };
      });
    },
    [s, source],
  );
  const save = useCallback(
    (p: number, forceRead = false, keepRead = false, pg?: { page: number; pages: number }) =>
      saveFor(chapter, p, forceRead, keepRead, pg),
    [saveFor, chapter],
  );

  // Розділ вантажимо лише при зміні розділу чи джерела — решту беремо з ref на момент зміни.
  const argsRef = useRef({ s, source, chapter, save, takeOwnMove, resetFeed, beginFeed, setPage, setPos, setPageInfo });
  argsRef.current = { s, source, chapter, save, takeOwnMove, resetFeed, beginFeed, setPage, setPos, setPageInfo };
  const chapterId = chapter?.id;
  const sourceId = source?.id;

  // Завантаження розділу.
  useEffect(() => {
    const { s, source, chapter, save, takeOwnMove, resetFeed, beginFeed, setPage, setPos, setPageInfo } =
      argsRef.current;
    if (!s || !source || !chapter) return;
    // Перейшли на цей розділ самі, прокручуючи стрічку, — він уже на екрані.
    if (takeOwnMove(chapter.id)) return;
    let alive = true;
    resetFeed();
    setLoad({ status: 'loading' });
    setPos(0);
    setPageInfo('');
    finishedRef.current = false;
    scrollRef.current?.scrollTo({ top: 0 });

    (async () => {
      // Відновлюємо місце, якщо розділ почали, але не дочитали.
      const pr = await getProgress(s.page.kind, s.page.slug);
      const cp = pr.chapters[chapterKey(chapter.number)];
      const atEnd = atEndRef.current;
      atEndRef.current = false;
      restoreRef.current = atEnd ? null : cp && !cp.read && cp.pos > 0.01 && cp.pos < DONE_AT ? cp.pos : null;
      const restorePage = restoreRef.current != null && cp?.page != null ? cp.page : null;
      restorePageRef.current = restorePage;
      try {
        const content = await source.getContent(chapter);
        if (!alive) return;
        const r = restoreRef.current;
        if (atEnd && content.type === 'images' && content.pages.length > 0) {
          // Остання сторінка; сам перехід назад не відмічає розділ прочитаним.
          const n = content.pages.length;
          setPage(n - 1);
          setPos(1);
          setLoad({ status: 'ready', content });
          save(1, false, true, { page: n - 1, pages: n });
          return;
        }
        if (content.type === 'images') {
          const n = content.pages.length;
          const p =
            restorePage != null && restorePage < n ? restorePage : r != null ? Math.round(r * Math.max(0, n - 1)) : 0;
          setPage(p);
          setPos(r ?? 0);
          beginFeed({ chapter, content });
          setLoad({ status: 'ready', content });
          save(r ?? 0, false, false, { page: p, pages: n });
          return;
        }
        setPos(r ?? 0);
        setLoad({ status: 'ready', content });
        save(r ?? 0);
      } catch (e) {
        if (alive) setLoad({ status: 'error', error: String(e instanceof Error ? e.message : e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [chapterId, sourceId, scrollRef]);

  return { load, saveFor, save, restoreRef, restorePageRef, programmaticTop, atEndRef, finishedRef };
}

/** Відновлення позиції прокрутки стрічки/ранобе (картинки догружаються — пробуємо кілька разів). */
export function useRestoreScroll({
  load,
  paged,
  scrollRef,
  restoreRef,
  restorePageRef,
  programmaticTop,
}: {
  load: Load;
  paged: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  restoreRef: RefObject<number | null>;
  restorePageRef: RefObject<number | null>;
  programmaticTop: RefObject<number | null>;
}) {
  useEffect(() => {
    if (load.status !== 'ready' || paged) return;
    const ratio = restoreRef.current;
    const el = scrollRef.current;
    if (ratio == null || !el) return;
    let userMoved = false;
    const mark = () => (userMoved = true);
    el.addEventListener('wheel', mark, { once: true });
    el.addEventListener('touchstart', mark, { once: true });
    el.addEventListener('keydown', mark, { once: true });
    let applied: number | null = null;
    const apply = () => {
      // Прокрутили після нашого стрибка (зони кліку, автопрокрутка, перетягування) — більше не чіпаємо.
      if (applied != null && Math.abs(el.scrollTop - applied) > 2) userMoved = true;
      if (userMoved) return;
      // Спершу — за номером сторінки (висоти ще не завантажених картинок приблизні), інакше — за часткою.
      const box = el.getBoundingClientRect();
      const base = el.querySelector<HTMLElement>('[data-seg]');
      const pg = restorePageRef.current;
      const pgEl = pg != null ? el.querySelector<HTMLElement>(`[data-page="${pg}"]`) : null;
      let top: number;
      if (pgEl) top = pgEl.getBoundingClientRect().top - box.top + el.scrollTop;
      else if (base) {
        const r = base.getBoundingClientRect();
        top = r.top - box.top + el.scrollTop + ratio * Math.max(0, r.height - el.clientHeight);
      } else top = ratio * (el.scrollHeight - el.clientHeight);
      if (Math.abs(el.scrollTop - top) < 1) return;
      programmaticTop.current = top;
      el.scrollTop = top;
      applied = el.scrollTop;
    };
    const timers = [50, 400, 1200, 2500].map((t) => window.setTimeout(apply, t));
    return () => {
      timers.forEach(clearTimeout);
      el.removeEventListener('wheel', mark);
      el.removeEventListener('touchstart', mark);
      el.removeEventListener('keydown', mark);
    };
  }, [load, paged, scrollRef, restoreRef, restorePageRef, programmaticTop]);
}
