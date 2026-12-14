import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chapterKey, posText, updateSettings, useSettings } from '../../core/store';
import { getSource } from '../../sources/registry';
import { chapterLabel, type Chapter, type ContentFormat } from '../../sources/types';
import {
  IconClose,
  IconExpand,
  IconExternal,
  IconLeft,
  IconList,
  IconPause,
  IconPlay,
  IconRight,
  IconSettings,
} from '../../ui/icons';
import { closeReader, moveReader } from '../reader-url';
import {
  contentFormat,
  neighbor,
  setTeam,
  teamCounts,
  titleProgress,
  useReaderRequest,
  useTitleState,
} from '../title-state';
import { SettingsPanel } from './settings-panel';
import { pickTitle } from '../../core/title-lang';
import { useTitleLang } from '../../ui/use-title-lang';
import { Button, btn, Select } from '../../ui/kit';
import { NovelView, PagedView, StripView, tapZone, useNearness } from './views';
import { ReaderGlow } from './glow';
import { ChaptersPanel, ZoneOverlay } from './reader-panels';
import { usePinchZoom } from './pinch-zoom';
import { openGuidedPermission, useGuidedView } from './guided-view';
import { useReaderKeys } from './reader-keys';
import { useAutoScroll } from './auto-scroll';
import { useFeed } from './feed';
import { useChapterLoad, useRestoreScroll } from './chapter-load';
import { useScrollTracking } from './scroll-track';

// Один порожній масив на всі рендери — інакше `useMemo` від нього перераховувався б щоразу.
const NO_CHAPTERS: Chapter[] = [];

type Auto = 'off' | 'run' | 'pause';

export function Reader() {
  const s = useTitleState();
  const req = useReaderRequest();
  const settings = useSettings();
  const lang = useTitleLang();

  const [panel, setPanel] = useState<'none' | 'chapters' | 'settings'>('none');
  const [barsHidden, setBarsHidden] = useState(false);
  const [page, setPage] = useState(0);
  const [pos, setPos] = useState(0); // прогрес поточного розділу 0..1
  const [stripPage, setStripPage] = useState(0); // сторінка під серединою екрана в режимі стрічки
  const [pageInfo, setPageInfo] = useState('');
  const [auto, setAuto] = useState<Auto>('off');
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const ptrType = useRef('mouse');
  const lastTapRef = useRef(0);
  const nearness = useNearness(scrollEl);
  const setScroll = useCallback((el: HTMLDivElement | null) => {
    scrollRef.current = el;
    setScrollEl(el);
  }, []);

  const sourceId = req?.sourceId ?? '';
  const source = getSource(sourceId);
  const srcState = s?.sources[sourceId];
  const team = s?.teams[sourceId] ?? '';
  const all = srcState?.chapters ?? NO_CHAPTERS;
  const list = team ? all.filter((c) => c.team === team) : all;
  const chapter: Chapter | undefined = all.find((c) => c.id === req?.chapterId);
  // Той самий розділ від інших команд — для вибору, у кого читати.
  const versions = chapter ? all.filter((c) => chapterKey(c.number) === chapterKey(chapter.number) && c.team) : [];
  const teamChoice = new Set(versions.map((c) => c.team)).size > 1;
  // Скільки розділів у кожної команди — підказка у виборі «у кого читати».
  const counts = useMemo(() => teamCounts(all), [all]);
  const pickTeam = (t: string) => {
    const c = versions.find((v) => v.team === t);
    if (!c || c.id === chapter?.id) return;
    // Обраний фільтр команди в блоці «Розділи» теж переводимо, щоб «далі/назад» ішли за нею.
    if (team && s?.activeId === sourceId) void setTeam(t);
    moveReader({ sourceId, chapterId: c.id });
  };
  const prev = chapter ? neighbor(list.length ? list : all, chapter, -1) : undefined;
  const next = chapter ? neighbor(list.length ? list : all, chapter, 1) : undefined;

  const chList = list.length ? list : all;
  const {
    segs,
    feedNext,
    hasNext: feedHasNext,
    reset: resetFeed,
    begin: beginFeed,
    takeOwnMove,
    moveRef: feedMoveRef,
    doneRef,
    appendNext,
    retry: retryFeed,
  } = useFeed(source, chList);

  const { load, saveFor, save, restoreRef, restorePageRef, programmaticTop, atEndRef, finishedRef } = useChapterLoad({
    s,
    source,
    chapter,
    scrollRef,
    feed: { takeOwnMove, reset: resetFeed, begin: beginFeed },
    view: { setPage, setPos, setPageInfo },
  });
  const format: ContentFormat =
    load.status === 'ready' && load.content.type === 'text' ? 'novel' : s ? contentFormat(s) : 'manga';
  const isNovel = format === 'novel';
  const paged = !isNovel && (format === 'manga' ? settings.manga.modeManga : settings.manga.modeWebtoon) === 'paged';
  useRestoreScroll({ load, paged, scrollRef, restoreRef, restorePageRef, programmaticTop });
  const { zoom, holdRef, resetZoom, zoomStep, touch, drag } = usePinchZoom(
    scrollRef,
    !isNovel,
    paged && settings.manga.wheelZoom,
  );
  const feed = !paged && !isNovel && settings.manga.endless;
  const curSeg = feed ? segs.find((x) => x.chapter.id === chapter?.id) : undefined;
  const pageCount = curSeg
    ? curSeg.content.pages.length
    : load.status === 'ready' && load.content.type === 'images'
      ? load.content.pages.length
      : 0;
  const stripWidth = format === 'manga' ? settings.manga.width : settings.manga.widthWebtoon;

  // Блокуємо прокрутку сторінки під оверлеєм.
  useEffect(() => {
    const el = document.documentElement;
    const prevOverflow = el.style.overflow;
    el.style.overflow = 'hidden';
    scrollRef.current?.focus({ preventScroll: true });
    return () => {
      el.style.overflow = prevOverflow;
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const goChapter = useCallback(
    (c?: Chapter) => {
      if (!c) return;
      setPanel('none');
      // У стрічці розділ уже підвантажений — просто прокрутити до нього.
      const el = scrollRef.current?.querySelector<HTMLElement>(`[data-seg="${CSS.escape(c.id)}"]`);
      if (el && scrollRef.current) {
        const box = scrollRef.current.getBoundingClientRect();
        scrollRef.current.scrollTo({ top: el.getBoundingClientRect().top - box.top + scrollRef.current.scrollTop });
        return;
      }
      restoreRef.current = null;
      restorePageRef.current = null;
      moveReader({ sourceId, chapterId: c.id });
    },
    [sourceId, restoreRef, restorePageRef],
  );

  const setPageAndSave = useCallback(
    (p: number) => {
      setPage(p);
      const ratio = pageCount > 1 ? p / (pageCount - 1) : 1;
      setPos(ratio);
      save(ratio, p >= pageCount - 1, false, { page: p, pages: pageCount });
    },
    [pageCount, save],
  );

  const goPage = useCallback(
    (dir: -1 | 1) => {
      if (dir === 1) {
        if (page + 1 < pageCount) setPageAndSave(page + 1);
        else goChapter(next);
      } else if (page > 0) setPageAndSave(page - 1);
      else if (prev) {
        atEndRef.current = true;
        goChapter(prev);
      }
      scrollRef.current?.scrollTo({ top: 0 });
    },
    [page, pageCount, next, prev, goChapter, setPageAndSave, atEndRef],
  );

  // «Камера по панелях» — лише манґа посторінково й без ручного масштабу (guided-view.ts).
  const pages = load.status === 'ready' && load.content.type === 'images' ? load.content.pages : null;
  const guided = useGuidedView({
    on: paged && format === 'manga' && settings.manga.guided && zoom === 1,
    url: pages?.[page]?.url(settings.manga.quality),
    nextUrl: pages?.[page + 1]?.url(settings.manga.quality),
    rtl: settings.manga.rtl,
  });
  const guidedStep = guided.step;
  /** Гортання: спершу камера по панелях, після останньої панелі — сторінка. */
  const turn = useCallback((dir: -1 | 1) => guidedStep(dir) || goPage(dir), [guidedStep, goPage]);
  /**
   * Середня зона — показати/сховати панелі. Збільшено й подвійний тап пальцем — назад до 100 % (лише в середині:
   * по краях перший тап уже гортав би). Другий тап повертає панелі, як були до першого.
   */
  const middleTap = () => {
    const now = Date.now();
    const double = zoom > 1 && ptrType.current === 'touch' && now - lastTapRef.current < 320;
    lastTapRef.current = double ? 0 : now;
    if (double) resetZoom();
    setBarsHidden((v) => !v);
  };

  const onScroll = useScrollTracking({
    scrollRef,
    active: !paged && load.status === 'ready',
    isNovel,
    feed,
    autoHide: settings.autoHideBars && panel === 'none' && auto !== 'run',
    pageNumbers: settings.manga.pageNumbers,
    chapter,
    sourceId,
    load: { programmaticTop, finishedRef, save, saveFor },
    strip: { segs, doneRef, moveRef: feedMoveRef, feedNext, appendNext },
    view: { setBarsHidden, setPos, setStripPage, setPageInfo },
  });

  useAutoScroll({
    on: auto === 'run' && !paged,
    speed: settings.manga.autoSpeed,
    scrollRef,
    holdRef,
    waitMore: feed && feedNext === 'loading',
    setAuto,
    setBarsHidden,
  });

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  useReaderKeys({
    rootRef,
    panel,
    setPanel,
    paged,
    rtl: settings.manga.rtl,
    auto,
    setAuto,
    goPage: turn,
    goChapter,
    next,
    prev,
    toggleFullscreen,
    zoomStep: isNovel ? undefined : zoomStep,
    resetZoom,
  });

  if (!s || !req) return null;

  const themeCls = isNovel && settings.novel.theme !== 'site' ? `hp-theme-${settings.novel.theme}` : '';
  // Для манґи/ранобе «оригінальна» назва Hikka — title_original.
  const title =
    (s.hikka && pickTitle({ ua: s.hikka.title_ua, en: s.hikka.title_en, ja: s.hikka.title_original }, lang)) ||
    srcState?.remote?.title ||
    '';
  const label = chapter ? chapterLabel(chapter) : '';
  const idx = chapter ? [...new Set(list.map((c) => chapterKey(c.number)))].indexOf(chapterKey(chapter.number)) : -1;
  const total = new Set(list.map((c) => chapterKey(c.number))).size;

  return (
    <div
      ref={rootRef}
      className={`hp-reader ${themeCls} ${barsHidden ? 'hp-bars-hidden' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Читалка: ${title}`}
    >
      {/* Прогрес розділу — видно завжди, навіть коли панелі сховані */}
      <div className="hp-chbar" aria-hidden="true">
        <div style={{ width: `${Math.round(pos * 100)}%` }} />
      </div>
      {!isNovel && <ZoneOverlay root={rootRef.current} scroll={scrollEl} paged={paged} />}
      {!isNovel && settings.manga.glow && (
        <ReaderGlow
          root={rootRef.current}
          scroll={scrollEl}
          level={settings.manga.glowLevel}
          bright={settings.manga.glowBright}
          tick={`${req?.chapterId}:${page}:${load.status}:${zoom}`}
        />
      )}

      {/* Верхня панель */}
      <header className="hp-bar hp-bar--top">
        <Button variant="ghost" size="md" icon title="Закрити (Esc)" aria-label="Закрити" onClick={closeReader}>
          <IconClose />
        </Button>
        <div className="hp-bar__title hp-grow">
          <b className="hp-ellipsis">{title}</b>
          <span className="hp-ellipsis">
            {label}
            {chapter?.team ? ` · ${chapter.team}` : ''}
            {source ? ` · ${source.name}` : ''}
          </span>
        </div>
        {teamChoice && chapter?.team && (
          <Select
            className="hp-bar__team"
            title="Команда перекладу цього розділу"
            value={chapter.team}
            onChange={pickTeam}
            options={[...new Set(versions.map((v) => v.team!))].map((t) => ({
              value: t,
              label: t,
              hint: String(counts.get(t) ?? ''),
            }))}
          />
        )}
        <span className="hp-small hp-muted hp-tnum hp-bar__pct">
          {posText(pageCount > 0 ? { pos, page: paged ? page : stripPage, pages: pageCount } : { pos })}
        </span>
        {chapter && (
          <a
            className={btn('ghost', 'md', true)}
            href={chapter.url}
            target="_blank"
            rel="noreferrer"
            title={`Відкрити на ${source?.name}`}
          >
            <IconExternal />
          </a>
        )}
        <Button
          variant="ghost"
          size="md"
          icon
          title="Повний екран (F)"
          aria-label="Повний екран"
          onClick={toggleFullscreen}
        >
          <IconExpand />
        </Button>
      </header>

      {/* Вміст */}
      <div
        ref={setScroll}
        className={[
          'hp-reader__scroll',
          !isNovel && 'hp-reader__scroll--touch',
          zoom > 1 && 'hp-reader__scroll--zoomed',
          zoom > 1 && !isNovel && 'hp-reader__scroll--grab',
        ]
          .filter(Boolean)
          .join(' ')}
        tabIndex={-1}
        onScroll={onScroll}
        {...touch}
        {...drag}
        onPointerDown={(e) => {
          ptrType.current = e.pointerType;
          drag.onPointerDown(e);
        }}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('a,button,input')) return;
          // Посторінково зони гортання — у PagedView (і збільшеної сторінки теж).
          if (paged) return;
          if (panel !== 'none') return setPanel('none');
          // Дотик під час автопрокрутки — пауза.
          if (auto === 'run') {
            setAuto('pause');
            setBarsHidden(false);
            return;
          }
          if (window.getSelection()?.toString()) return;
          const el = e.currentTarget;
          if (!isNovel) {
            // Область «Зображення»: зони лише по самій сторінці, поза нею — тільки панелі. Збільшено — так само:
            // зони рахуємо по екрану, тож сторінка ширша за екран їх не зсуває.
            const onImage = !!(e.target as HTMLElement).closest('.hp-strip__pg');
            if (settings.manga.clickArea === 'screen' || onImage) {
              const r = el.getBoundingClientRect();
              const d = tapZone(
                settings.manga.tapScheme,
                (e.clientX - r.left) / r.width,
                (e.clientY - r.top) / r.height,
              );
              if (d !== 0) {
                el.scrollBy({ top: d * el.clientHeight * 0.67, behavior: 'smooth' });
                return;
              }
            }
          }
          middleTap();
        }}
      >
        {!chapter && <div className="hp-error">Розділ не знайдено у списку джерела.</div>}
        {chapter && load.status === 'loading' && (
          <div className="hp-error">
            <span className="hp-spinner" aria-hidden="true" />
            Завантаження…
          </div>
        )}
        {chapter && load.status === 'error' && (
          <div className="hp-error">
            <div>{load.error}</div>
            <a className={btn('secondary', 'md')} href={chapter.url} target="_blank" rel="noreferrer">
              Відкрити на {source?.name}
            </a>
          </div>
        )}
        {load.status === 'ready' && load.content.type === 'text' && (
          <NovelView html={load.content.html} title={label} s={settings.novel} />
        )}
        {load.status === 'ready' && load.content.type === 'images' && !paged && !feed && (
          <StripView content={load.content} s={settings.manga} width={stripWidth} nearness={nearness} zoom={zoom} />
        )}
        {load.status === 'ready' && feed && (
          <div className="hp-feed">
            {segs.map((sg, k) => (
              <section
                key={sg.chapter.id}
                data-seg={sg.chapter.id}
                style={k > 0 && !settings.manga.feedSep ? { paddingTop: settings.manga.gap } : undefined}
              >
                {k > 0 && settings.manga.feedSep && (
                  <div className="hp-feed__sep">
                    <span className="hp-xs hp-muted">Кінець «{chapterLabel(segs[k - 1]!.chapter)}»</span>
                    <b>{chapterLabel(sg.chapter)}</b>
                    {sg.chapter.team && <span className="hp-xs hp-muted">переклад: {sg.chapter.team}</span>}
                  </div>
                )}
                <StripView
                  feed
                  content={sg.content}
                  s={settings.manga}
                  width={stripWidth}
                  nearness={nearness}
                  zoom={zoom}
                />
              </section>
            ))}
            {feedNext === 'loading' && (
              <div className="hp-error">
                <span className="hp-spinner" aria-hidden="true" />
                Завантаження наступного розділу…
              </div>
            )}
          </div>
        )}
        {load.status === 'ready' && load.content.type === 'images' && paged && (
          <PagedView
            content={load.content}
            page={page}
            s={settings.manga}
            zoom={zoom}
            guided={paged && format === 'manga' && settings.manga.guided}
            cam={guided.cam}
            onZone={(d) => (d === 0 ? middleTap() : turn(d))}
          />
        )}
        {paged && guided.need && (
          <div className="hp-guided-need" role="status">
            <span>Камера по панелях: потрібен дозвіл на картинки з {new URL(guided.need).host}</span>
            <Button size="sm" onClick={openGuidedPermission}>
              Дозволити
            </Button>
          </div>
        )}
        {load.status === 'ready' && !paged && (!feed || (feedNext !== 'loading' && !feedHasNext)) && (
          <div className="hp-end">
            <div className="hp-muted hp-small">Кінець розділу{chapter?.team ? ` · переклад: ${chapter.team}` : ''}</div>
            {feed && feedNext === 'error' && <div className="hp-small">Не вдалося завантажити наступний розділ.</div>}
            {feed && feedNext === 'error' && segs.length > 0 && neighbor(chList, segs[segs.length - 1]!.chapter, 1) ? (
              <Button variant="default" size="lg" onClick={retryFeed}>
                Спробувати ще раз
              </Button>
            ) : next && !feed ? (
              <Button variant="default" size="lg" onClick={() => goChapter(next)}>
                Далі: {chapterLabel(next)}
                <IconRight />
              </Button>
            ) : (
              <div className="hp-small">Це останній доступний розділ.</div>
            )}
            <Button variant="ghost" size="md" onClick={closeReader}>
              До сторінки тайтлу
            </Button>
          </div>
        )}
      </div>

      {!paged && auto !== 'off' && (
        <div className="hp-auto" role="group" aria-label="Автопрокрутка">
          <Button
            variant="ghost"
            size="sm"
            icon
            title={auto === 'run' ? 'Пауза (Пробіл)' : 'Продовжити (Пробіл)'}
            aria-label={auto === 'run' ? 'Пауза' : 'Продовжити'}
            onClick={() => setAuto(auto === 'run' ? 'pause' : 'run')}
          >
            {auto === 'run' ? <IconPause /> : <IconPlay />}
          </Button>
          <input
            type="range"
            min={20}
            max={400}
            step={10}
            value={settings.manga.autoSpeed}
            aria-label="Швидкість автопрокрутки"
            title="Швидкість"
            onChange={(e) => {
              const autoSpeed = Number(e.currentTarget.value);
              void updateSettings((x) => ({ ...x, manga: { ...x.manga, autoSpeed } }));
            }}
          />
          <span className="hp-xs hp-muted hp-tnum">{settings.manga.autoSpeed}</span>
          <Button
            variant="ghost"
            size="sm"
            icon
            title="Вимкнути автопрокрутку"
            aria-label="Вимкнути автопрокрутку"
            onClick={() => setAuto('off')}
          >
            <IconClose />
          </Button>
        </div>
      )}
      {paged && settings.manga.pageNumbers && pageCount > 0 && (
        <div className="hp-pagenum">
          {page + 1} / {pageCount}
        </div>
      )}
      {!paged && !isNovel && settings.manga.pageNumbers && pageInfo && <div className="hp-pagenum">{pageInfo}</div>}
      {zoom > 1 && !isNovel && (
        <button
          type="button"
          className="hp-zoompill hp-tnum"
          title="Масштаб · натисніть, щоб повернути 100 % (клавіша 0)"
          onClick={resetZoom}
        >
          {Math.round(zoom * 100)} %
        </button>
      )}

      {/* Нижня панель */}
      <nav className="hp-bar hp-bar--bottom" aria-label="Навігація по розділах">
        <Button
          variant="ghost"
          size="md"
          icon
          disabled={!prev}
          title={prev ? `Попередній: ${chapterLabel(prev)}` : 'Немає попереднього'}
          aria-label="Попередній розділ"
          onClick={() => goChapter(prev)}
        >
          <IconLeft />
        </Button>
        <Button
          variant="ghost"
          size="md"
          icon
          aria-pressed={panel === 'chapters'}
          title="Усі розділи"
          aria-label="Усі розділи"
          onClick={() => setPanel(panel === 'chapters' ? 'none' : 'chapters')}
        >
          <IconList />
        </Button>
        <span className="hp-small hp-muted hp-tnum hp-bar__count">
          {idx + 1} / {total}
        </span>
        {!paged && (
          <Button
            variant="ghost"
            size="md"
            icon
            aria-pressed={auto !== 'off'}
            title={auto === 'off' ? 'Автопрокрутка' : 'Вимкнути автопрокрутку'}
            aria-label="Автопрокрутка"
            onClick={() => setAuto(auto === 'off' ? 'run' : 'off')}
          >
            {auto === 'run' ? <IconPause /> : <IconPlay />}
          </Button>
        )}
        <Button
          variant="ghost"
          size="md"
          icon
          aria-pressed={panel === 'settings'}
          title="Налаштування"
          aria-label="Налаштування"
          onClick={() => setPanel(panel === 'settings' ? 'none' : 'settings')}
        >
          <IconSettings />
        </Button>
        <Button
          variant="ghost"
          size="md"
          icon
          disabled={!next}
          title={next ? `Наступний: ${chapterLabel(next)}` : 'Немає наступного'}
          aria-label="Наступний розділ"
          onClick={() => goChapter(next)}
        >
          <IconRight />
        </Button>
      </nav>

      {panel === 'settings' && <SettingsPanel settings={settings} format={format} onClose={() => setPanel('none')} />}
      {panel === 'chapters' && (
        <ChaptersPanel
          chapters={list}
          currentId={chapter?.id ?? ''}
          progress={s.progress.chapters}
          summary={titleProgress(s)}
          onPick={goChapter}
          onClose={() => setPanel('none')}
        />
      )}
    </div>
  );
}
