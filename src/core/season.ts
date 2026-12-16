/*
 * Сезонне оформлення: наше скло (меню, панелі, плашки, кнопки на постерах, блоки, вікно налаштувань) отримує
 * морозний (рожевий) край, відблиск і світіння, а взимку ще й іній згори. Сезон — вибір у налаштуваннях Hikka
 * («Сніжинки ❄️» чи «Сакура 🌸»), а без нього — календар: з грудня по лютий — зима (`calendarSeason`).
 *
 * Звідки знаємо: Hikka тримає вибір у кеші TanStack Query (`profileUi` → preferences.effect, лише після входу) —
 * міст (entrypoints/hikka-bridge.ts) передає його подією EFFECT_EVENT, власних запитів немає. Значення пишемо в
 * local:, щоб вікно налаштувань теж знало. Вимикач — `seasonOnItem` («Hikka» → «Сезонне оформлення»).
 *
 * Як застосовуємо: один <style> зі змінними `--hp-sn-*` на :root — лише наші змінні, стилі Hikka не чіпаємо;
 * кастомні властивості успадковуються в усі наші Shadow DOM (`all: initial` їх не скидає). Без сезону змінних немає —
 * скрізь спрацьовують звичайні значення (`var(--hp-sn-edge, …)`). Іній (src/core/frost.ts) — лише взимку й зі своїми
 * вимикачами: на склі (`--hp-sn-frost`, іскри `--hp-sn-spark`), на постерах і по краях вікна; анімації холоду — `--hp-sn-play`.
 */
import { storage } from '#imports';
import { EFFECT_EVENT } from './bridge';
import {
  fixFrost,
  frostItem,
  glassFrost,
  posterFrostCss,
  rimeCss,
  setRime,
  snowTile,
  sparkleTile,
  type FrostPrefs,
} from './frost';

export type Season = 'snowfall' | 'sakura' | '';
const SEASONS: Season[] = ['snowfall', 'sakura', ''];

export const seasonItem = storage.defineItem<Season>('local:hp:season', { fallback: '' });
export const seasonOnItem = storage.defineItem<boolean>('local:hp:seasonOn', { fallback: true });

/** Відтінок сезону в OKLCH: зима — крижаний блакитний, сакура — рожевий. */
const HUE: Record<Exclude<Season, ''>, [number, number]> = { snowfall: [230, 0.06], sakura: [350, 0.08] };

/** Сезон за календарем, коли на Hikka ефект не вибрано (чи не ввійшли): грудень–лютий — зима. */
export function calendarSeason(d = new Date()): Season {
  const m = d.getMonth();
  return m === 11 || m <= 1 ? 'snowfall' : '';
}

/** Сезон, що показуємо: вибір на Hikka, інакше календар. */
export const effectiveSeason = (hikka: Season): Season => hikka || calendarSeason();

/** Змінні `--hp-sn-*` для сезону, а взимку й іній за вимикачами `f` (src/core/frost.ts); '' — без сезону. */
export function seasonCss(s: Season, f: FrostPrefs = fixFrost(null)): string {
  if (!s) return '';
  const [h, c] = HUE[s];
  const tone = (l: number) => `oklch(${l}% ${c} ${h})`;
  const vars = [
    `--hp-sn-edge: color-mix(in oklab, ${tone(88)} 38%, transparent);`,
    `--hp-sn-hi: inset 1px 1px 0 color-mix(in oklab, ${tone(96)} 42%, transparent), inset -1px -1px 0 color-mix(in oklab, ${tone(96)} 10%, transparent);`,
    `--hp-sn-cap: linear-gradient(to bottom, color-mix(in oklab, ${tone(92)} 11%, transparent), transparent 40px);`,
    `--hp-sn-glow: ${tone(84)};`,
    `--hp-sn-bg: radial-gradient(70% 45% at 50% -8%, color-mix(in oklab, ${tone(80)} 16%, transparent), transparent 72%);`,
  ];
  const rules: string[] = [];
  if (s === 'snowfall' && f.on) {
    vars.push(`--hp-sn-frost: ${glassFrost()};`, `--hp-sn-spark: ${sparkleTile()};`);
    if (f.anim) vars.push('--hp-sn-play: running;', `--hp-sn-snow: ${snowTile()};`);
    if (f.anim && f.live) vars.push('--hp-sn-iter: infinite;');
    if (f.posters) rules.push(posterFrostCss(f.anim));
    if (f.edges) rules.push(rimeCss(f.anim, f.live));
  }
  return [`:root {\n  ${vars.join('\n  ')}\n}`, ...rules].join('\n');
}

/** Що з інею зараз видно (для карток: малювати <hikka-plus-frost> на постерах чи ні). */
let postersOn = false;
const postersSubs = new Set<() => void>();
export const frostPosters = () => postersOn;
/** Підписка на зміну `frostPosters()`; повертає відписку. */
export function onFrostChange(cb: () => void): () => void {
  postersSubs.add(cb);
  return () => void postersSubs.delete(cb);
}

const STYLE_ID = 'hikka-plus-season';
/** Поставити/прибрати наш <style> зі змінними сезону в цьому документі. */
function apply(s: Season, on: boolean, f: FrostPrefs) {
  const season = on ? effectiveSeason(s) : '';
  const frost = season === 'snowfall' && f.on;
  setRime(frost && f.edges);
  const posters = frost && f.posters;
  if (posters !== postersOn) {
    postersOn = posters;
    postersSubs.forEach((cb) => cb());
  }
  const css = seasonCss(season, f);
  let el = document.getElementById(STYLE_ID);
  if (!css) return el?.remove();
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    (document.head ?? document.documentElement).append(el);
  }
  if (el.textContent !== css) el.textContent = css;
}

/** Стежити за сезоном і вимикачем; повертає відписку. На hikka.io (`listen`) — ще й слухати міст. */
export function watchSeason(listen: boolean): () => void {
  let s: Season = '';
  let on = true;
  let f = fixFrost(null);
  const redraw = () => apply(s, on, f);
  void Promise.all([seasonItem.getValue(), seasonOnItem.getValue(), frostItem.getValue()]).then(([a, b, c]) => {
    s = a;
    on = b;
    f = fixFrost(c);
    redraw();
  });
  const offs = [
    seasonItem.watch((v) => {
      s = v ?? '';
      redraw();
    }),
    seasonOnItem.watch((v) => {
      on = v !== false;
      redraw();
    }),
    frostItem.watch((v) => {
      f = fixFrost(v);
      redraw();
    }),
  ];
  if (listen) {
    const onFx = (e: Event) => {
      const v = (e as CustomEvent<unknown>).detail;
      if (typeof v !== 'string' || !SEASONS.includes(v as Season)) return;
      if (v !== s) void seasonItem.setValue(v as Season);
    };
    document.addEventListener(EFFECT_EVENT, onFx);
    offs.push(() => document.removeEventListener(EFFECT_EVENT, onFx));
  }
  return () => {
    offs.forEach((off) => off());
    document.getElementById(STYLE_ID)?.remove();
    setRime(false);
  };
}
