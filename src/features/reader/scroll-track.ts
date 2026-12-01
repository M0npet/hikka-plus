import { useRef, type RefObject } from 'react';
import type { Chapter } from '../../sources/types';
import { moveReader } from '../reader-url';
import { DONE_AT } from './chapter-load';
import type { FeedNext, Seg } from './feed';
import { lastAbove, pageAt, pagesRatio } from './page-math';

const SAVE_DELAY = 600;

/** Частка для смужки й відсотків: показуємо цілі відсотки, тож стан змінюється раз на 1 % — читалка не перемальовується щокадру. */
const roundPos = (r: number) => Math.round(r * 100) / 100;

/** За скільки екранів до кінця стрічки підвантажувати наступний розділ. */
const PRELOAD_SCREENS = 3;

type SaveFor = (
  chapter: Chapter | undefined,
  p: number,
  forceRead?: boolean,
  keepRead?: boolean,
  pg?: { page: number; pages: number },
) => void;

/**
 * Прокрутка стрічки/ранобе: ховає панелі, рахує позицію й сторінку, зберігає (з затримкою), відмічає дочитане,
 * у безкінечній стрічці — переводить адресу на розділ посередині екрана й догружає наступний.
 */
export function useScrollTracking({
  scrollRef,
  active,
  isNovel,
  feed,
  autoHide,
  pageNumbers,
  chapter,
  sourceId,
  load: { programmaticTop, finishedRef, save, saveFor },
  strip: { segs, doneRef, moveRef, feedNext, appendNext },
  view: { setBarsHidden, setPos, setStripPage, setPageInfo },
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  /** Стрічка або ранобе з уже завантаженим розділом (посторінково прокрутку не стежимо). */
  active: boolean;
  isNovel: boolean;
  /** Безкінечна стрічка з кількох розділів. */
  feed: boolean;
  /** Чи можна зараз ховати панелі прокруткою. */
  autoHide: boolean;
  pageNumbers: boolean;
  chapter: Chapter | undefined;
  sourceId: string;
  load: {
    programmaticTop: RefObject<number | null>;
    finishedRef: RefObject<boolean>;
    save: (p: number, forceRead?: boolean, keepRead?: boolean, pg?: { page: number; pages: number }) => void;
    saveFor: SaveFor;
  };
  strip: {
    segs: Seg[];
    doneRef: RefObject<Set<string>>;
    moveRef: RefObject<string | null>;
    feedNext: FeedNext;
    appendNext: () => void;
  };
  view: {
    setBarsHidden: (v: boolean) => void;
    setPos: (p: number) => void;
    setStripPage: (p: number) => void;
    setPageInfo: (t: string) => void;
  };
}) {
  const saveTimer = useRef<number | undefined>(undefined);
  const lastTop = useRef(0);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || !active) return;
    const top = el.scrollTop;
    const max = Math.max(1, el.scrollHeight - el.clientHeight);
    // Стрибок від відновлення позиції — не прокрутка користувача: панелі лишаються.
    const own = programmaticTop.current != null && Math.abs(top - programmaticTop.current) < 2;
    programmaticTop.current = null;
    if (autoHide && !own) {
      if (top - lastTop.current > 12 && top > 80) setBarsHidden(true);
      else if (lastTop.current - top > 12) setBarsHidden(false);
    }
    lastTop.current = top;

    // Стрічка з кількох розділів рахує частку сама — за сторінками поточного розділу.
    if (feed) return onFeedScroll(el, top, own);

    const viewTop = el.getBoundingClientRect().top;
    const atEnd = max - top < 40;
    const imgs = isNovel ? null : el.querySelectorAll<HTMLElement>('[data-page]');
    const ratio = !imgs ? Math.min(1, top / max) : atEnd ? 1 : pagesRatio(imgs, viewTop);
    setPos(roundPos(ratio));

    let pg: { page: number; pages: number } | undefined;
    if (imgs) {
      const cur = pageAt(imgs, viewTop + el.clientHeight / 2);
      pg = { page: cur, pages: imgs.length };
      setStripPage(cur);
      if (pageNumbers) setPageInfo(`${cur + 1} / ${imgs.length}`);
    }

    if ((ratio >= DONE_AT || max - top < 40) && !finishedRef.current) {
      finishedRef.current = true;
      save(1, true, false, pg && { page: pg.pages - 1, pages: pg.pages });
      return;
    }
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => save(ratio, false, false, pg), SAVE_DELAY);
  };

  /** Стрічка з кількох розділів: поточний — той, що посередині екрана; адреса й прогрес — за ним. */
  const onFeedScroll = (el: HTMLDivElement, top: number, own: boolean) => {
    const box = el.getBoundingClientRect();
    const mid = box.top + el.clientHeight / 2;
    const sections = el.querySelectorAll<HTMLElement>('[data-seg]');
    const cur = sections[Math.max(0, lastAbove(sections, mid))];
    if (!cur) return;
    const id = cur.dataset.seg;
    const seg = segs.find((x) => x.chapter.id === id);
    if (!seg) return;
    const r = cur.getBoundingClientRect();
    const pages = cur.querySelectorAll<HTMLElement>('[data-page]');
    const segEnd = r.bottom - (box.top + el.clientHeight) < 40;
    const ratio = segEnd ? 1 : pagesRatio(pages, box.top);
    setPos(roundPos(ratio));

    const pgNo = pageAt(pages, mid);
    const pg = { page: pgNo, pages: pages.length };
    setStripPage(pgNo);
    if (pageNumbers) setPageInfo(`${pgNo + 1} / ${pages.length}`);

    // Перейшли в наступний розділ: попередні — прочитані, адреса — на новий.
    if (seg.chapter.id !== chapter?.id) {
      const k = segs.indexOf(seg);
      const was = segs.findIndex((x) => x.chapter.id === chapter?.id);
      if (was >= 0 && k > was)
        for (const x of segs.slice(was, k))
          if (!doneRef.current.has(x.chapter.id)) {
            doneRef.current.add(x.chapter.id);
            saveFor(x.chapter, 1, true, false, { page: x.content.pages.length - 1, pages: x.content.pages.length });
          }
      moveRef.current = seg.chapter.id;
      moveReader({ sourceId, chapterId: seg.chapter.id });
    }

    if ((ratio >= DONE_AT || segEnd) && !doneRef.current.has(seg.chapter.id)) {
      doneRef.current.add(seg.chapter.id);
      saveFor(seg.chapter, 1, true, false, { page: pg.pages - 1, pages: pg.pages });
    } else if (!doneRef.current.has(seg.chapter.id) && !own) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => saveFor(seg.chapter, ratio, false, false, pg), SAVE_DELAY);
    }

    // Наближаємось до кінця — підвантажуємо наступний розділ.
    if (el.scrollHeight - top - el.clientHeight < PRELOAD_SCREENS * el.clientHeight && feedNext === 'idle')
      appendNext();
  };

  return onScroll;
}
