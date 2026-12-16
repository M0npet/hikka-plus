/*
 * Стиль скляних поверхонь Hikka Plus (меню, плашки, блоки, кнопки на постерах, вікно налаштувань):
 *  - «Акрил» (типово) — напівпрозора тонована поверхня з сильним розмиттям і ледь помітним зерном, тонка кромка;
 *  - «Скло Apple» (типово на iPhone, iPad і Mac) — прозоріше «рідке скло»: розмиття з насиченням, світла кромка
 *    (зверху-зліва яскравіша), відблиск по діагоналі.
 * Вибір — `glassItem` («Hikka» → «Стиль скла»), 'auto' — за пристроєм.
 *
 * Як застосовуємо: один <style id=hikka-plus-glass> зі змінними на :root (лише наші змінні, стилі Hikka не чіпаємо):
 * завжди `--hp-noise` (зерно акрилу), а для скла ще `--hp-lq-*`. CSS бере їх через `var(--hp-lq-…, акрил)`,
 * тож без змінних скла скрізь акрил. Кастомні властивості успадковуються в усі наші Shadow DOM.
 */
import { storage } from '#imports';

export type GlassStyle = 'auto' | 'acrylic' | 'liquid';
export const glassItem = storage.defineItem<GlassStyle>('local:hp:glass', { fallback: 'auto' });

/** iPhone, iPad (iPadOS називає себе Mac, але має дотик) або Mac. */
export function isApple(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(nav.userAgent);
}

export const resolveGlass = (g: GlassStyle, apple = isApple()): 'acrylic' | 'liquid' =>
  g === 'auto' ? (apple ? 'liquid' : 'acrylic') : g;

/* Зерно акрилу (як у Fluent: шум ~2–4 %): плитка 128×128 (растеризується браузером один раз). */
const NOISE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='128' height='128'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .035 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
export const NOISE = `url("data:image/svg+xml,${encodeURIComponent(NOISE_SVG)}")`;

const LIQUID = `
  --hp-lq-pop: color-mix(in oklab, var(--popover, rgb(15 15 18)) 58%, transparent);
  --hp-lq-card: color-mix(in oklab, var(--card, rgb(24 24 28)) 52%, transparent);
  --hp-lq-panel: color-mix(in oklab, var(--background, rgb(0 0 0)) 66%, transparent);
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
  return `:root {\n  --hp-noise: ${NOISE};${mode === 'liquid' ? LIQUID : ''}\n}`;
}

const STYLE_ID = 'hikka-plus-glass';

/** Стежити за вибором стилю й тримати <style> у цьому документі; повертає відписку. */
export function watchGlass(): () => void {
  const apply = (g: GlassStyle) => {
    const css = glassCss(resolveGlass(g));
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
