/**
 * Підсвітка в чорних смугах самого плеєра. Коли рамка ширша (чи вища) за кадр — у «Ширше» на всю ширину вікна,
 * на весь екран, у старого аніме 4:3 — плеєр малює чорні смуги. Ці смуги — всередині iframe, тож підсвітка hikka.io
 * туди не дістає: малюємо її тут, тим самим зменшеним кадром, що йде на hikka.io (ambient.ts).
 *
 * Свій елемент `hikka-plus-bars` (Shadow DOM, pointer-events: none) одразу ПІСЛЯ <video> — панель плеєра йде далі
 * в розмітці й лишається поверх нього; самого плеєра й відео не чіпаємо. Смуги — лише там, де вони справді є:
 * між картинкою (object-fit `contain`, `fill`, `cover`, з урахуванням transform) і краєм рамки, ширші за MIN_BAR.
 */
const MIN_BAR = 8;
/** Скільки стовпчиків (рядків) кадру з краю беремо для смуги: колір того, що біля самого краю картинки. */
const EDGE = 3;

type Side = 'l' | 'r' | 't' | 'b';
type Box = { l: number; t: number; r: number; b: number };

/**
 * Де на екрані сама картинка. Рахуємо з getBoundingClientRect, а не з clientWidth: Moon масштабує відео
 * transform: scale(...) (налаштування «Масштаб» самого плеєра, перевірено 2026-12-14) — розмітка тоді та сама,
 * а картинка менша й по центру.
 */
function imageBox(v: HTMLVideoElement): Box | null {
  const fit = getComputedStyle(v).objectFit || 'contain';
  const r = v.getBoundingClientRect();
  if (!r.width || !r.height || !v.videoWidth || !v.videoHeight) return null;
  if (fit === 'fill' || fit === 'cover') return { l: r.left, t: r.top, r: r.right, b: r.bottom };
  if (fit !== 'contain') return null;
  const ka = v.videoWidth / v.videoHeight;
  const w = Math.min(r.width, r.height * ka);
  const h = w / ka;
  const l = r.left + (r.width - w) / 2;
  const t = r.top + (r.height - h) / 2;
  return { l, t, r: l + w, b: t + h };
}

export function letterboxGlow() {
  let host: HTMLElement | null = null;
  let canvases: Record<Side, HTMLCanvasElement> | null = null;
  let video: HTMLVideoElement | null = null;
  let ro: ResizeObserver | null = null;
  let last: HTMLCanvasElement | null = null;
  let geo = '';
  // Товщина смуги з кожного боку в px (0 — смуги немає).
  let bars: Record<Side, number> | null = null;

  const clear = () => {
    ro?.disconnect();
    ro = null;
    host?.remove();
    host = null;
    canvases = null;
    video = null;
    bars = null;
    geo = '';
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
canvas[data-s=l]{mask-image:linear-gradient(to left,#000 10%,transparent)}
canvas[data-s=r]{mask-image:linear-gradient(to right,#000 10%,transparent)}
canvas[data-s=t]{mask-image:linear-gradient(to top,#000 10%,transparent)}
canvas[data-s=b]{mask-image:linear-gradient(to bottom,#000 10%,transparent)}`;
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
      if (video) refresh(video, true);
    });
    ro.observe(v);
    if (v.parentElement) ro.observe(v.parentElement);
  };

  /**
   * Смуги — між картинкою і краєм видимої рамки (батько відео в межах вікна): чорне поле там, де кадру немає.
   * Host — на всю рамку, координати відносно його offsetParent.
   */
  const place = (v: HTMLVideoElement) => {
    if (!host || !canvases) return;
    bars = null;
    const img = imageBox(v);
    const pr = (v.parentElement ?? v).getBoundingClientRect();
    const f: Box = {
      l: Math.max(0, pr.left),
      t: Math.max(0, pr.top),
      r: Math.min(innerWidth, pr.right),
      b: Math.min(innerHeight, pr.bottom),
    };
    const sizes = img && {
      l: img.l - f.l,
      r: f.r - img.r,
      t: img.t - f.t,
      b: f.b - img.b,
    };
    const op = (host.offsetParent as HTMLElement | null) ?? document.body;
    const or = op.getBoundingClientRect();
    Object.assign(host.style, {
      left: `${f.l - or.left - op.clientLeft + op.scrollLeft}px`,
      top: `${f.t - or.top - op.clientTop + op.scrollTop}px`,
      width: `${Math.max(0, f.r - f.l)}px`,
      height: `${Math.max(0, f.b - f.t)}px`,
    });
    let any = false;
    for (const s of ['l', 'r', 't', 'b'] as const) {
      const c = canvases[s];
      const size = sizes ? sizes[s] : 0;
      const on = !!img && size >= MIN_BAR;
      c.style.display = on ? 'block' : 'none';
      if (!on || !img) continue;
      any = true;
      // Бокові смуги — на висоту картинки, верхня й нижня — на її ширину (кути гасне розмиття).
      const st = c.style;
      if (s === 'l' || s === 'r') {
        Object.assign(st, {
          left: s === 'l' ? '0' : `${img.r - f.l}px`,
          top: `${img.t - f.t}px`,
          width: `${Math.ceil(size)}px`,
          height: `${img.b - img.t}px`,
        });
      } else {
        Object.assign(st, {
          left: `${img.l - f.l}px`,
          top: s === 't' ? '0' : `${img.b - f.t}px`,
          width: `${img.r - img.l}px`,
          height: `${Math.ceil(size)}px`,
        });
      }
    }
    if (any && sizes) bars = sizes;
  };

  /** Перерахувати, якщо змінилася геометрія: масштаб transform ResizeObserver не бачить, тож звіряємо й на кадрі. */
  const refresh = (v: HTMLVideoElement, force = false) => {
    const r = v.getBoundingClientRect();
    const p = (v.parentElement ?? v).getBoundingClientRect();
    const g = [r.left, r.top, r.width, r.height, p.left, p.top, p.width, p.height, v.videoWidth, v.videoHeight]
      .map(Math.round)
      .join(',');
    if (!force && g === geo) return;
    geo = g;
    place(v);
    if (last) paint(last);
  };

  /** Край кадру (EDGE стовпчиків/рядків) — у смугу, дзеркально: колір біля картинки там, де смуга торкається її. */
  const paint = (src: HTMLCanvasElement) => {
    if (!canvases || !bars) return;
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
    for (const s of ['l', 'r', 't', 'b'] as const) if (bars[s] >= MIN_BAR) strip(s);
  };

  return {
    /** Новий кадр (32×18) з відео `v`. */
    draw(v: HTMLVideoElement, src: HTMLCanvasElement) {
      last = src;
      // Інше відео (реклама → серія) — заново; розмір, масштаб і кадр звіряє refresh.
      if (v !== video || !host?.isConnected) mount(v);
      refresh(v);
      paint(src);
    },
    clear() {
      last = null;
      clear();
    },
  };
}
