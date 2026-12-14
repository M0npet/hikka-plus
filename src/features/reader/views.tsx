import DOMPurify from 'dompurify';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import type { ReaderSettings, TapScheme } from '../../core/store';
import type { ChapterContent } from '../../sources/types';
import type { Panel } from './panels';

const FONTS: Record<ReaderSettings['novel']['font'], string> = {
  site: 'inherit',
  serif: 'Literata, Georgia, "Times New Roman", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  mono: 'ui-monospace, "JetBrains Mono", Consolas, monospace',
};

export function NovelView({ html, title, s }: { html: string; title: string; s: ReaderSettings['novel'] }) {
  const clean = useMemo(
    () =>
      DOMPurify.sanitize(html, {
        FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input'],
        FORBID_ATTR: ['style', 'class', 'id'],
      }).replace(/<img /g, '<img referrerpolicy="no-referrer" loading="lazy" '),
    [html],
  );
  // Якщо розділ сам починається із заголовка — свій не дублюємо.
  const ownHeading = /^\s*<h[1-4][\s>]/i.test(clean);
  const cls = ['hp-novel', s.indent && 'hp-novel--indent', s.justify && 'hp-novel--justify'].filter(Boolean).join(' ');
  return (
    <article
      className={cls}
      lang="uk"
      style={{
        maxWidth: s.width,
        fontSize: s.fontSize,
        lineHeight: s.lineHeight,
        fontFamily: FONTS[s.font],
        ['--hp-pgap' as string]: `${s.paragraphGap}em`,
      }}
    >
      {!ownHeading && <h1 className="hp-novel__head">{title}</h1>}
      <div className="hp-novel__text" dangerouslySetInnerHTML={{ __html: clean }} />
    </article>
  );
}

type Images = Extract<ChapterContent, { type: 'images' }>;

/** Куди веде клік у точці (x, y — частки 0..1 від екрана/зображення): -1 назад, 1 далі, 0 — панелі. */
export function tapZone(scheme: TapScheme, x: number, y: number, rtl = false): -1 | 0 | 1 {
  if (rtl) x = 1 - x;
  const h = x < 1 / 3 ? -1 : x > 2 / 3 ? 1 : 0;
  const v = y < 1 / 3 ? -1 : y > 2 / 3 ? 1 : 0;
  if (scheme === 'lr') return h;
  if (scheme === 'tb') return v;
  if (scheme === 'l') return v !== 0 ? v : h;
  return 0;
}

/**
 * Спільні спостерігачі для картинок стрічки: «близько» (вантажимо заздалегідь, ~3 екрани вниз)
 * і «далеко» (вивантажуємо, щоб довга стрічка не їла пам'ять; висота лишається — без стрибків).
 */
type Nearness = { observe: (el: Element, cb: (near: boolean, far: boolean) => void) => () => void };

export function useNearness(root: HTMLElement | null): Nearness | null {
  return useMemo(() => {
    if (!root || typeof IntersectionObserver === 'undefined') return null;
    const cbs = new Map<Element, (near: boolean, far: boolean) => void>();
    const near = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && cbs.get(e.target)?.(true, false)),
      { root, rootMargin: '150% 0px 300% 0px' },
    );
    const far = new IntersectionObserver(
      (es) => es.forEach((e) => !e.isIntersecting && cbs.get(e.target)?.(false, true)),
      { root, rootMargin: '800% 0px 800% 0px' },
    );
    return {
      observe(el, cb) {
        cbs.set(el, cb);
        near.observe(el);
        far.observe(el);
        return () => {
          cbs.delete(el);
          near.unobserve(el);
          far.unobserve(el);
        };
      },
    };
  }, [root]);
}

function StripImg({
  url,
  i,
  eager,
  original,
  nearness,
  known,
}: {
  url: string;
  known?: { w: number; h: number };
  i: number;
  eager: boolean;
  original: boolean;
  nearness: Nearness | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(eager || !nearness);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  // Розмір від джерела — висота відома ще до завантаження (тло-заглушка лишається, доки картинка не прийде).
  const box = size ?? known ?? null;
  useEffect(() => {
    const el = ref.current;
    if (!el || !nearness) return;
    return nearness.observe(el, (near, far) => {
      if (near) setOn(true);
      else if (far) setOn(false);
    });
  }, [nearness]);
  return (
    <div
      ref={ref}
      className={`hp-strip__pg ${size ? 'hp-strip__pg--sized' : known ? 'hp-strip__pg--known' : ''}`}
      data-page={i}
      style={
        box
          ? { aspectRatio: `${box.w} / ${box.h}`, ...(original ? { width: `min(${box.w}px, 100vw)` } : {}) }
          : undefined
      }
    >
      {on && (
        <img
          src={url}
          alt={`Сторінка ${i + 1}`}
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onLoad={(e) => {
            const im = e.currentTarget;
            if (im.naturalWidth && im.naturalHeight) setSize({ w: im.naturalWidth, h: im.naturalHeight });
          }}
        />
      )}
    </div>
  );
}

export function StripView({
  content,
  s,
  width,
  nearness,
  zoom = 1,
  feed = false,
}: {
  feed?: boolean;
  content: Images;
  s: ReaderSettings['manga'];
  width: number;
  nearness: Nearness | null;
  /** Масштаб щипком (1 — звичайна ширина). */
  zoom?: number;
}) {
  const original = s.fit === 'original';
  return (
    <div
      className={['hp-strip', original && 'hp-strip--original', feed && 'hp-strip--feed'].filter(Boolean).join(' ')}
      style={{
        maxWidth: original || zoom > 1 ? 'none' : width,
        width: zoom > 1 ? `calc(min(100%, ${width}px) * ${zoom})` : undefined,
        gap: s.gap,
        filter: s.brightness !== 100 ? `brightness(${s.brightness}%)` : undefined,
      }}
    >
      {content.pages.map((p, i) => (
        <StripImg
          key={p.id}
          url={p.url(s.quality)}
          known={p.w && p.h && p.w > 0 && p.h > 0 ? { w: p.w, h: p.h } : undefined}
          i={i}
          eager={i < 3}
          original={original}
          nearness={nearness}
        />
      ))}
    </div>
  );
}

/** Камера: панель займає до 94 % екрана, але не більше ніж 4× від сторінки цілком. */
const CAM_FILL = 0.94;
const CAM_MAX = 4;

export function PagedView({
  content,
  page,
  s,
  zoom = 1,
  guided = false,
  cam = null,
  onZone,
}: {
  content: Images;
  page: number;
  s: ReaderSettings['manga'];
  /** Масштаб (Ctrl + колесо, клавіші). 1 — як задає «Вписати». */
  zoom?: number;
  /** «Камера по панелях»: сторінка цілком на екрані, `cam` — панель, до якої наближаємо (guided-view.ts). */
  guided?: boolean;
  cam?: Panel | null;
  /** -1 — назад, 1 — вперед, 0 — середина (показати/сховати панелі). */
  onZone: (dir: -1 | 0 | 1) => void;
}) {
  const cur = content.pages[page];
  // Розмір картинки при 1× (з природного розміру й екрана — так само, як вписують стилі .hp-page): від нього
  // рахуємо збільшену ширину, щоб нова сторінка відразу мала той самий масштаб.
  const [nat, setNat] = useState<{ id: string; nw: number; nh: number; cw: number } | null>(null);
  const measure = (img: HTMLImageElement) => {
    const cw = img.closest('.hp-page')?.parentElement?.clientWidth ?? window.innerWidth;
    if (img.naturalWidth && img.naturalHeight && cur)
      setNat({ id: cur.id, nw: img.naturalWidth, nh: img.naturalHeight, cw });
  };
  const fitW = (n: { nw: number; nh: number; cw: number }) =>
    s.fit === 'width'
      ? Math.min(n.cw, s.width)
      : s.fit === 'height'
        ? n.nw * Math.min(1, n.cw / n.nw, (window.innerHeight - 128) / n.nh)
        : n.nw * Math.min(1, n.cw / n.nw);
  const zw = zoom > 1 && nat && nat.id === cur?.id ? fitW(nat) * zoom : 0;

  // Попереднє завантаження наступних сторінок.
  useEffect(() => {
    for (const p of content.pages.slice(page + 1, page + 4)) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = p.url(s.quality);
    }
  }, [content, page, s.quality]);

  const zone = (e: MouseEvent<HTMLElement>, el: HTMLElement) => {
    // Зони — по видимій частині: сторінка буває вищою за екран, а збільшена — ще й ширшою. Тоді зони ті самі, що й
    // на екрані, а не на всій величезній картинці. Перетягування мишею кліком не вважається (pinch-zoom.ts).
    const r = el.getBoundingClientRect();
    const left = Math.max(r.left, 0);
    const top = Math.max(r.top, 0);
    const w = Math.max(1, Math.min(r.right, window.innerWidth) - left);
    const h = Math.max(1, Math.min(r.bottom, window.innerHeight) - top);
    onZone(tapZone(s.tapScheme, (e.clientX - left) / w, (e.clientY - top) / h, s.rtl));
  };

  // Свайп одним пальцем убік — сторінка вперед/назад.
  // Як у читалках: тягнемо вліво — наступна (справа наліво для RTL — навпаки). Вертикальний рух не чіпаємо.
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    swipe.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY, t: Date.now() } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const st = swipe.current;
    const t = e.changedTouches[0];
    swipe.current = null;
    // Збільшену сторінку тягнуть пальцем — свайп не гортає (гортають зони).
    if (!st || !t || e.touches.length || zoom > 1) return;
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx) * 0.6 || Date.now() - st.t > 800) return;
    const fwd = dx < 0 ? 1 : -1;
    onZone((s.rtl ? -fwd : fwd) as -1 | 1);
  };

  // Камера: transform картинки (відеокарта, без перерозкладки) — панель по центру екрана, якомога більша.
  // Рахуємо від розкладки картинки (offset* — без урахування transform); розмір рамки змінився — рахуємо знову.
  const camOn = guided && !zw;
  const imgRef = useRef<HTMLImageElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState('');
  useEffect(() => {
    const box = boxRef.current;
    if (!camOn || !box) return;
    const ro = new ResizeObserver(() => setBoxSize(`${box.clientWidth}x${box.clientHeight}`));
    ro.observe(box);
    return () => ro.disconnect();
  }, [camOn]);
  useLayoutEffect(() => {
    const img = imgRef.current;
    const box = boxRef.current;
    if (!img || !box) return;
    if (!camOn || !cam || !img.offsetWidth) {
      img.style.transform = '';
      return;
    }
    const [x, y, w, h] = cam;
    const iw = img.offsetWidth;
    const ih = img.offsetHeight;
    const bw = box.clientWidth;
    const bh = box.clientHeight;
    const k = Math.max(1, Math.min(CAM_MAX, (bw * CAM_FILL) / (w * iw), (bh * CAM_FILL) / (h * ih)));
    const tx = bw / 2 - img.offsetLeft - k * (x + w / 2) * iw;
    const ty = bh / 2 - img.offsetTop - k * (y + h / 2) * ih;
    img.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${k.toFixed(4)})`;
  }, [camOn, cam, boxSize, nat]);

  const fitCls = camOn
    ? 'hp-page--guided'
    : s.fit === 'height'
      ? 'hp-page--fit-height'
      : s.fit === 'width'
        ? 'hp-page--fit-width'
        : '';
  return (
    <div
      ref={boxRef}
      className={`hp-page ${fitCls} ${zw ? 'hp-page--zoomed' : ''}`}
      onClick={s.clickArea === 'screen' ? (e) => zone(e, e.currentTarget) : undefined}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => (swipe.current = null)}
      style={{ filter: s.brightness !== 100 ? `brightness(${s.brightness}%)` : undefined }}
    >
      {cur && (
        <img
          ref={imgRef}
          key={cur.id}
          data-cam={camOn && cam ? cam.map((v) => v.toFixed(3)).join(',') : undefined}
          src={cur.url(s.quality)}
          alt={`Сторінка ${page + 1}`}
          referrerPolicy="no-referrer"
          style={
            zw
              ? { width: zw, height: 'auto', maxWidth: 'none', maxHeight: 'none' }
              : s.fit === 'width' && !camOn
                ? { maxWidth: s.width }
                : undefined
          }
          onLoad={(e) => measure(e.currentTarget)}
          onClick={
            s.clickArea === 'image'
              ? (e) => {
                  e.stopPropagation();
                  zone(e, e.currentTarget);
                }
              : undefined
          }
        />
      )}
    </div>
  );
}
