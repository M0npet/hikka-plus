import { useCallback, useRef, useState } from 'react';
import type { ReadSource } from '../../sources/types';
import type { Chapter, ChapterContent } from '../../sources/types';
import { neighbor } from '../title-state';

export type Images = Extract<ChapterContent, { type: 'images' }>;
/** Розділ у безкінечній стрічці. */
export type Seg = { chapter: Chapter; content: Images };
export type FeedNext = 'idle' | 'loading' | 'error';

/**
 * Безкінечна стрічка манґи: розділи підряд, наступний догружається в кінець.
 * `gen` — покоління стрічки: відповідь від стрічки, яку вже скинули (відкрили інший розділ), відкидаємо.
 */
export function useFeed(source: ReadSource | undefined, chList: Chapter[]) {
  const [segs, setSegs] = useState<Seg[]>([]);
  const [feedNext, setFeedNext] = useState<FeedNext>('idle');
  const gen = useRef(0);
  const appending = useRef(false);
  /** Розділи стрічки, вже відмічені прочитаними, — щоб не писати двічі. */
  const doneRef = useRef(new Set<string>());
  /** Розділ, на який ми самі перейшли прокруткою стрічки, — його не перезавантажуємо. */
  const moveRef = useRef<string | null>(null);

  /** Нова стрічка (відкрили розділ не прокруткою): усе попереднє — геть. */
  const reset = useCallback(() => {
    gen.current++;
    appending.current = false;
    doneRef.current = new Set();
    setSegs([]);
    setFeedNext('idle');
  }, []);

  /** Перший розділ стрічки. */
  const begin = useCallback((seg: Seg) => setSegs([seg]), []);

  /** Чи це розділ, на який стрічка перейшла сама (і забути позначку). */
  const takeOwnMove = useCallback((id: string) => {
    const own = moveRef.current === id;
    moveRef.current = null;
    return own;
  }, []);

  /** Підвантажити наступний розділ у кінець стрічки. */
  const appendNext = useCallback(() => {
    const last = segs[segs.length - 1];
    if (!source || !last || appending.current) return;
    const nx = neighbor(chList, last.chapter, 1);
    if (!nx || segs.some((x) => x.chapter.id === nx.id)) return;
    appending.current = true;
    const g = gen.current;
    setFeedNext('loading');
    source
      .getContent(nx)
      .then((c) => {
        if (g !== gen.current) return;
        if (c.type !== 'images') return setFeedNext('error');
        setSegs((x) => (x.some((y) => y.chapter.id === nx.id) ? x : [...x, { chapter: nx, content: c }]));
        setFeedNext('idle');
      })
      .catch(() => g === gen.current && setFeedNext('error'))
      .finally(() => {
        if (g === gen.current) appending.current = false;
      });
  }, [segs, source, chList]);

  const retry = useCallback(() => {
    setFeedNext('idle');
    appendNext();
  }, [appendNext]);

  const last = segs[segs.length - 1];
  /** Чи є ще розділ після останнього в стрічці. */
  const hasNext = !!last && !!neighbor(chList, last.chapter, 1);

  return { segs, feedNext, hasNext, reset, begin, takeOwnMove, moveRef, doneRef, appendNext, retry };
}
