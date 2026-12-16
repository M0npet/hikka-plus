/*
 * Стиль скляних поверхонь Hikka Plus (меню, плашки, блоки, кнопки на постерах, вікно налаштувань):
 *  - «Акрил» (типово) — напівпрозора тонована поверхня з сильним розмиттям і ледь помітним зерном, тонка кромка;
 *  - «Скло Apple» (типово на iPhone, iPad і Mac) — прозоріше «рідке скло»: розмиття з насиченням, світла кромка
 *    (зверху-зліва яскравіша), відблиск по діагоналі.
 * Вибір — `glassItem` («Hikka» → «Стиль скла»), 'auto' — за пристроєм.
 *
 * Преломлення (як у справжнього Liquid Glass: край скла вигинає те, що під ним) — лише в збірці для Chromium:
 * SVG-фільтр зсуву (feDisplacementMap) у backdrop-filter інші браузери не вміють (у Firefox оголошення з url()
 * зламало б і розмиття). Фільтр має лежати в тому ж Shadow DOM, що й елемент (з документа його не видно) — тому
 * `lensDefs()` кладемо в кожен наш хост зі склом (ThemeRoot, хости постерів). Лише на малих поверхнях і тих, що
 * з'являються на вимогу (меню, кнопки й мітки на постерах): над відео (панелі плеєра) фільтр рахувався б щокадру.
 *
 * Як застосовуємо: один <style id=hikka-plus-glass> зі змінними на :root (лише наші змінні, стилі Hikka не чіпаємо):
 * завжди `--hp-noise` (зерно акрилу), а для скла ще `--hp-lq-*` (непрозорість — відсотками `-a`: колір бере поверхня зі
 * своєї теми, напр. світла тема читалки). CSS бере їх через `var(--hp-lq-…, акрил)`,
 * тож без змінних скла скрізь акрил. Кастомні властивості успадковуються в усі наші Shadow DOM.
 */
import { storage } from '#imports';
import { texUrl } from './tex-url';

export type GlassStyle = 'auto' | 'acrylic' | 'liquid';
export const glassItem = storage.defineItem<GlassStyle>('local:hp:glass', { fallback: 'auto' });

/** iPhone, iPad (iPadOS називає себе Mac, але має дотик) або Mac. */
export function isApple(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(nav.userAgent);
}

export const resolveGlass = (g: GlassStyle, apple = isApple()): 'acrylic' | 'liquid' =>
  g === 'auto' ? (apple ? 'liquid' : 'acrylic') : g;

/** Зерно акрилу (як у Fluent: шум ~2–4 %) — готова плитка 128×128 (src/core/textures.ts). */
export const noise = () => texUrl('noise');

/** Преломлення доступне: збірка для Chromium (Firefox не вміє SVG-фільтри в backdrop-filter). */
export const REFRACT = !import.meta.env.FIREFOX;
export const LENS_ID = 'hp-lq';

/** Карта лінзи по осі: канал R (x) чи G (y) від 1 до 0.5 по краю завширшки EDGE, у середині 0.5 (без зсуву). */
const EDGE = 0.14;
function lensMap(axis: 'x' | 'y'): string {
  const c = (v: number) => {
    const n = Math.round(v * 255);
    return axis === 'x' ? `rgb(${n},128,128)` : `rgb(128,${n},128)`;
  };
  const dir = axis === 'x' ? "x2='1' y2='0'" : "x2='0' y2='1'";
  const stops = (
    [
      [0, 1],
      [EDGE, 0.5],
      [1 - EDGE, 0.5],
      [1, 0],
    ] as const
  )
    .map(([o, v]) => `<stop offset='${o}' stop-color='${c(v)}'/>`)
    .join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><linearGradient id='g' ${dir}>${stops}</linearGradient><rect width='100' height='100' fill='url(#g)'/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Сила вигину по краю, px. */
const LENS_SCALE = 32;
const SVG_NS = 'http://www.w3.org/2000/svg';
let maps: [string, string] | undefined;

/**
 * Прихований <svg> з фільтром лінзи для одного Shadow DOM: дві карти зсуву (по X і по Y), два проходи
 * feDisplacementMap (канал B карт — нейтральні 0.5). Карта розтягується на весь елемент (preserveAspectRatio none).
 */
export function lensDefs(): SVGSVGElement {
  const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string>) => {
    const e = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const svg = el('svg', { width: '0', height: '0', 'aria-hidden': 'true', style: 'position:absolute' });
  const filter = el('filter', {
    id: LENS_ID,
    x: '0',
    y: '0',
    width: '100%',
    height: '100%',
    'color-interpolation-filters': 'sRGB',
  });
  maps ??= [lensMap('x'), lensMap('y')];
  filter.append(
    el('feImage', { href: maps[0], preserveAspectRatio: 'none', result: 'mx' }),
    el('feImage', { href: maps[1], preserveAspectRatio: 'none', result: 'my' }),
    el('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: 'mx',
      scale: String(LENS_SCALE),
      xChannelSelector: 'R',
      yChannelSelector: 'B',
      result: 'dx',
    }),
    el('feDisplacementMap', {
      in: 'dx',
      in2: 'my',
      scale: String(LENS_SCALE),
      xChannelSelector: 'B',
      yChannelSelector: 'G',
    }),
  );
  svg.append(filter);
  return svg;
}

/** Преломлення + легке розмиття й насичення — як у Liquid Glass (воно майже прозоре). */
const REFRACT_VARS = REFRACT
  ? `
  --hp-lq-refract: blur(3px) url(#${LENS_ID}) saturate(1.7) brightness(1.06);
  --hp-lq-chip-refract: blur(2px) url(#${LENS_ID}) saturate(1.8) brightness(1.1);`
  : '';

const LIQUID = `
  --hp-lq-pop-a: 58%;
  --hp-lq-card-a: 52%;
  --hp-lq-panel-a: 66%;
  --hp-lq-blur: blur(14px) saturate(1.7);
  --hp-lq-noise: none;
  --hp-lq-sheen: linear-gradient(160deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.02) 45%, rgb(255 255 255 / 0.06));
  --hp-lq-edge: rgb(255 255 255 / 0.26);
  --hp-lq-hi: inset 0 1.5px 0 rgb(255 255 255 / 0.55), inset 1px 1px 0 rgb(255 255 255 / 0.16),
    inset -1px -1px 0 rgb(255 255 255 / 0.06);
  --hp-lq-chip-fill: linear-gradient(160deg, rgb(255 255 255 / 0.26), rgb(255 255 255 / 0.06) 50%, rgb(255 255 255 / 0.14)),
    color-mix(in oklab, var(--hp-chip-tint, transparent) 22%, rgb(16 16 24 / 0.2));
  --hp-lq-chip-blur: blur(10px) saturate(1.8) brightness(1.08);
  --hp-lq-chip-rim: linear-gradient(135deg, rgb(255 255 255 / 0.85), rgb(255 255 255 / 0.12) 40%,
    var(--hp-sn-glow, var(--primary-foreground, oklch(72% 0.18 343))) 130%);
  --hp-lq-chip-shadow: 0 4px 14px rgb(0 0 0 / 0.35), inset 0 1px 0 rgb(255 255 255 / 0.4), inset 0 -1px 0 rgb(255 255 255 / 0.08);
  --hp-lq-chip-sheen: 1;`;

/** CSS для документа: зерно завжди, змінні скла — лише для 'liquid'. */
export function glassCss(mode: 'acrylic' | 'liquid'): string {
  return `:root {\n  --hp-noise: ${noise()};${mode === 'liquid' ? LIQUID + REFRACT_VARS : ''}\n}`;
}

const STYLE_ID = 'hikka-plus-glass';

/*
 * Лінза потрібна лише «Склу Apple» у збірці Chromium. Кожен lensDefs() — два SVG-документи карт (feImage) у своєму
 * Shadow DOM, а хостів на постерах сотні: при акрилі їх не кладемо зовсім (`lensOn`), а зміну стилю хости чують
 * через `onLensChange` і перебудовуються.
 */
let liquid: boolean | undefined;
const lensSubs = new Set<() => void>();
export const lensOn = () => REFRACT && (liquid ??= resolveGlass('auto') === 'liquid');
/** Підписка на зміну `lensOn()`; повертає відписку. */
export function onLensChange(cb: () => void): () => void {
  lensSubs.add(cb);
  return () => void lensSubs.delete(cb);
}

/** Стежити за вибором стилю й тримати <style> у цьому документі; повертає відписку. */
export function watchGlass(): () => void {
  const apply = (g: GlassStyle) => {
    const mode = resolveGlass(g);
    if ((mode === 'liquid') !== lensOn() && REFRACT) {
      liquid = mode === 'liquid';
      lensSubs.forEach((cb) => cb());
    }
    const css = glassCss(mode);
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      (document.head ?? document.documentElement).append(el);
    }
    if (el.textContent !== css) el.textContent = css;
  };
  apply('auto');
  void glassItem.getValue().then(apply);
  const off = glassItem.watch((v) => apply(v ?? 'auto'));
  return () => {
    off();
    document.getElementById(STYLE_ID)?.remove();
  };
}
