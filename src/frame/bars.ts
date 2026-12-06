/**
 * Підсвітка в чорних смугах самого плеєра. Коли рамка ширша (чи вища) за кадр — у «Ширше» на всю ширину вікна,
 * на весь екран, у старого аніме 4:3 — плеєр малює чорні смуги. Ці смуги — всередині iframe, тож підсвітка hikka.io
 * туди не дістає: малюємо її тут, тим самим зменшеним кадром, що йде на hikka.io (ambient.ts).
 *
 * Свій елемент `hikka-plus-bars` (Shadow DOM, pointer-events: none) одразу ПІСЛЯ <video> — панель плеєра йде далі
 * в розмітці й лишається поверх нього; самого плеєра й відео не чіпаємо. Смуги — лише там, де вони справді є:
 * object-fit відео `contain` (типово) і смуга ширша за MIN_BAR.
 */
const MIN_BAR = 8;
/** Скільки стовпчиків (рядків) кадру з краю беремо для смуги: колір того, що біля самого краю картинки. */
const EDGE = 3;

type Side = 'l' | 'r' | 't' | 'b';

export function letterboxGlow() {
  let host: HTMLElement | null = null;
  let canvases: Record<Side, HTMLCanvasElement> | null = null;
  let video: HTMLVideoElement | null = null;
  let ro: ResizeObserver | null = null;
  let last: HTMLCanvasElement | null = null;
  let dims = '';
  // Смуги вздовж (true — ліворуч/праворуч) і їхня товщина в px; null — смуг немає.
  let layout: { side: boolean; size: number } | null = null;

  const clear = () => {
    ro?.disconnect();
    ro = null;
    host?.remove();
    host = null;
    canvases = null;
    video = null;
    layout = null;
  };

  const mount = (v: HTMLVideoElement) => {
    clear();
    video = v;
    host = document.createElement('hikka-plus-bars');
    host.style.cssText = 'position:absolute;pointer-events:none;display:block;margin:0;padding:0;border:0';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    // Смуга яскравіша біля картинки й гасне до краю — як світло, що виходить з кадру.
    style.textContent = `canvas{position:absolute;opacity:.9;filter:blur(6px) saturate(1.2)}
canvas[data-s=l]{left:0;top:0;height:100%;mask-image:linear-gradient(to left,#000 10%,transparent)}
canvas[data-s=r]{right:0;top:0;height:100%;mask-image:linear-gradient(to right,#000 10%,transparent)}
canvas[data-s=t]{top:0;left:0;width:100%;mask-image:linear-gradient(to top,#000 10%,transparent)}
canvas[data-s=b]{bottom:0;left:0;width:100%;mask-image:linear-gradient(to bottom,#000 10%,transparent)}`;
    root.append(style);
    const make = (s: Side) => {
      const c = document.createElement('canvas');
      c.dataset.s = s;
      root.append(c);
      return c;
    };
    canvases = { l: make('l'), r: make('r'), t: make('t'), b: make('b') };
    v.after(host);
    ro = new ResizeObserver(() => {
      place();
      if (last) paint(last);
    });
    ro.observe(v);
  };

  /** Де картинка всередині <video> і де смуги; host — на місці відео (координати відносно offsetParent). */
  const place = () => {
    if (!video || !host || !canvases) return;
    const v = video;
    layout = null;
    host.style.display = 'none';
    const fit = getComputedStyle(v).objectFit;
    if ((fit && fit !== 'contain') || !v.videoWidth || !v.videoHeight) return;
    const bw = v.clientWidth;
    const bh = v.clientHeight;
    if (!bw || !bh) return;
    const ka = v.videoWidth / v.videoHeight;
    const side = bw / bh > ka;
    const size = side ? (bw - bh * ka) / 2 : (bh - bw / ka) / 2;
    if (size < MIN_BAR) return;
    layout = { side, size };
    const op = (host.offsetParent as HTMLElement | null) ?? document.body;
    const vr = v.getBoundingClientRect();
    const pr = op.getBoundingClientRect();
    Object.assign(host.style, {
      display: 'block',
      left: `${vr.left - pr.left - op.clientLeft + op.scrollLeft}px`,
      top: `${vr.top - pr.top - op.clientTop + op.scrollTop}px`,
      width: `${vr.width}px`,
      height: `${vr.height}px`,
    });
    for (const s of ['l', 'r', 't', 'b'] as const) {
      const c = canvases[s];
      const on = side === (s === 'l' || s === 'r');
      c.style.display = on ? 'block' : 'none';
      if (on) c.style[side ? 'width' : 'height'] = `${Math.ceil(size)}px`;
    }
  };

  /** Край кадру (EDGE стовпчиків/рядків) — у смугу, дзеркально: колір біля картинки там, де смуга торкається її. */
  const paint = (src: HTMLCanvasElement) => {
    if (!canvases || !layout) return;
    const { width: w, height: h } = src;
    const strip = (s: Side) => {
      const c = canvases![s];
      const vert = s === 'l' || s === 'r';
      const cw = vert ? EDGE : w;
      const ch = vert ? h : EDGE;
      if (c.width !== cw) c.width = cw;
      if (c.height !== ch) c.height = ch;
      const x = c.getContext('2d');
      if (!x) return;
      x.save();
      // Ліва смуга: стовпчик 0 кадру — біля картинки, тобто праворуч у смузі; так само для інших боків.
      if (s === 'l') x.setTransform(-1, 0, 0, 1, cw, 0);
      if (s === 't') x.setTransform(1, 0, 0, -1, 0, ch);
      const sx = s === 'r' ? w - EDGE : 0;
      const sy = s === 'b' ? h - EDGE : 0;
      x.drawImage(src, sx, sy, cw, ch, 0, 0, cw, ch);
      x.restore();
    };
    if (layout.side) {
      strip('l');
      strip('r');
    } else {
      strip('t');
      strip('b');
    }
  };

  return {
    /** Новий кадр (32×18) з відео `v`. */
    draw(v: HTMLVideoElement, src: HTMLCanvasElement) {
      last = src;
      // Інше відео (реклама → серія) чи інший розмір кадру — перерахувати смуги; розмір блоку стежить ResizeObserver.
      const d = `${v.videoWidth}x${v.videoHeight}`;
      const fresh = v !== video || !host?.isConnected;
      if (fresh) mount(v);
      if (fresh || d !== dims) {
        dims = d;
        place();
      }
      paint(src);
    },
    clear() {
      last = null;
      dims = '';
      clear();
    },
  };
}
