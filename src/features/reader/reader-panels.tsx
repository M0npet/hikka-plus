/** Панелі читалки: список розділів і підказка зон дотику. Винесено з reader.tsx. */
import { useEffect, useRef, useState } from 'react';
import { chapterKey, posText, useSettings, type ChapterProgress } from '../../core/store';
import { setChapterRead } from '../title-state';
import { chapterLabel, type Chapter } from '../../sources/types';
import { IconClose } from '../../ui/icons';
import { Button, Progress } from '../../ui/kit';
import { StatusRing } from '../../ui/status-ring';
import { tapZone } from './views';

export function ChaptersPanel(props: {
  chapters: Chapter[];
  currentId: string;
  progress: Record<string, ChapterProgress>;
  summary: { read: number; total: number };
  onPick: (c: Chapter) => void;
  onClose: () => void;
}) {
  const curRef = useRef<HTMLDivElement>(null);
  useEffect(() => curRef.current?.scrollIntoView({ block: 'center' }), []);
  const pct = props.summary.total ? Math.round((props.summary.read / props.summary.total) * 100) : 0;
  return (
    <aside className="hp-panel hp-panel--left" aria-label="Розділи">
      <div className="hp-panel__head">
        <span className="hp-panel__title">Розділи</span>
        <Button variant="ghost" size="sm" icon onClick={props.onClose} title="Закрити (Esc)" aria-label="Закрити">
          <IconClose />
        </Button>
      </div>
      <div className="hp-panel__summary">
        <div className="hp-row hp-small">
          <span className="hp-grow">
            Прочитано <b>{props.summary.read}</b> з {props.summary.total}
          </span>
          <span className="hp-muted hp-tnum">{pct}%</span>
        </div>
        <Progress value={pct} />
      </div>
      <div className="hp-panel__body hp-panel__body--list">
        {props.chapters.map((c) => {
          const cur = c.id === props.currentId;
          const p = props.progress[chapterKey(c.number)];
          const read = !!p?.read;
          const pos = p?.pos ?? 0;
          // Як у блоці «Розділи»: кружечок ліворуч — відмітити прочитаним/непрочитаним, решта рядка — відкрити.
          return (
            <div
              key={c.id}
              ref={cur ? curRef : undefined}
              role="button"
              tabIndex={0}
              className={['hp-ch', read && 'hp-ch--read', cur && 'hp-ch--current'].filter(Boolean).join(' ')}
              aria-current={cur || undefined}
              onClick={() => props.onPick(c)}
              onKeyDown={(e) => e.key === 'Enter' && props.onPick(c)}
            >
              <button
                type="button"
                className={`hp-status ${read ? 'hp-status--read' : ''}`}
                title={read ? 'Позначити непрочитаним' : 'Позначити прочитаним'}
                onClick={(e) => {
                  e.stopPropagation();
                  void setChapterRead(c, !read);
                }}
              >
                <StatusRing pos={pos} read={read} />
              </button>
              <span className="hp-ellipsis hp-ch__title">{chapterLabel(c)}</span>
              {!read && p && pos > 0.01 && <span className="hp-ch__pct">{posText(p)}</span>}
            </div>
          );
        })}
      </div>
    </aside>
  );
}

/**
 * Підсвітка зон кліку поверх сторінки (як у Senkuro) — коротко після зміни схеми зон чи «Де працюють зони».
 * Геометрія та сама, що в обробниках кліку: стрічка — зони від екрана читалки (на «На сторінці» — лише над картинкою),
 * посторінково — від сторінки (видима частина), з урахуванням напряму гортання.
 */
export function ZoneOverlay({
  root,
  scroll,
  paged,
}: {
  root: HTMLElement | null;
  scroll: HTMLElement | null;
  paged: boolean;
}) {
  const settings = useSettings();
  const m = settings.manga;
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number; clip?: [number, number] } | null>(null);
  const first = useRef(true);
  // Підсвічуємо лише на зміну схеми чи області зон — розмітку беремо ту, що є в цей момент.
  const domRef = useRef({ root, scroll, paged });
  domRef.current = { root, scroll, paged };
  const { tapScheme, clickArea } = m;
  useEffect(() => {
    const { root, scroll, paged } = domRef.current;
    if (first.current) {
      first.current = false;
      return;
    }
    if (!root || !scroll || tapScheme === 'off') return setBox(null);
    const rr = root.getBoundingClientRect();
    let r: DOMRect;
    let clip: [number, number] | undefined;
    if (paged) {
      const el = scroll.querySelector<HTMLElement>(clickArea === 'image' ? '.hp-page img' : '.hp-page');
      if (!el) return;
      const b = el.getBoundingClientRect();
      const top = Math.max(b.top, rr.top);
      r = new DOMRect(b.left, top, b.width, Math.min(b.bottom, rr.bottom) - top);
    } else {
      r = scroll.getBoundingClientRect();
      if (clickArea === 'image') {
        const pg = scroll.querySelector<HTMLElement>('.hp-strip__pg');
        if (pg) {
          const b = pg.getBoundingClientRect();
          clip = [Math.max(0, b.left - r.left), Math.max(0, r.right - b.right)];
        }
      }
    }
    setBox({ x: r.left - rr.left, y: r.top - rr.top, w: r.width, h: r.height, clip });
    const t = window.setTimeout(() => setBox(null), 2200);
    return () => window.clearTimeout(t);
  }, [tapScheme, clickArea]);
  if (!box) return null;
  const rtl = paged && m.rtl;
  const cells = [1 / 6, 1 / 2, 5 / 6].flatMap((y) => [1 / 6, 1 / 2, 5 / 6].map((x) => tapZone(m.tapScheme, x, y, rtl)));
  return (
    <div
      className="hp-zones"
      aria-hidden="true"
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        clipPath: box.clip ? `inset(0 ${box.clip[1]}px 0 ${box.clip[0]}px)` : undefined,
      }}
    >
      {cells.map((d, i) => (
        <span key={i} className={`hp-zones__c hp-zones__c--${d < 0 ? 'prev' : d > 0 ? 'next' : 'menu'}`} />
      ))}
      {/* Підписи — по центру зон «Назад»/«Далі» (як у Senkuro), «Меню» — у середній клітинці. */}
      {(['prev', 'menu', 'next'] as const).map((k) => {
        const idx = cells
          .map((d, i) => ((d < 0 ? 'prev' : d > 0 ? 'next' : 'menu') === k ? i : -1))
          .filter((i) => i >= 0);
        if (!idx.length || (k === 'menu' && !idx.includes(4))) return null;
        const at = k === 'menu' ? [4] : idx;
        const cx = at.reduce((a, i) => a + (i % 3), 0) / at.length;
        const cy = at.reduce((a, i) => a + Math.floor(i / 3), 0) / at.length;
        return (
          <b
            key={k}
            className="hp-zones__label"
            style={{ left: `${((cx + 0.5) / 3) * 100}%`, top: `${((cy + 0.5) / 3) * 100}%` }}
          >
            {k === 'prev' ? 'Назад' : k === 'next' ? 'Далі' : 'Меню'}
          </b>
        );
      })}
    </div>
  );
}
