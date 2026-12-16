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
 * скрізь спрацьовують звичайні значення (`var(--hp-sn-edge, …)`).
 */
import { storage } from '#imports';
import { EFFECT_EVENT } from './bridge';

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

/*
 * Іній: SVG-шум (feTurbulence) лише з найсвітлішими цятками, крижаний відтінок, згасає донизу; плитка 240×72 повторюється
 * вздовж верхнього краю (background-size задає кожна поверхня). Растеризується браузером один раз — без JS і запитів.
 */
const FROST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='72'><defs><filter id='n' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='1.4 1.1' numOctaves='2' seed='4' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.92 0 0 0 0 0.97 0 0 0 0 1 9 0 0 0 -5.6'/></filter><linearGradient id='g' x2='0' y2='1'><stop offset='0' stop-color='white'/><stop offset='.3' stop-color='white' stop-opacity='.35'/><stop offset='1' stop-color='white' stop-opacity='0'/></linearGradient><linearGradient id='h' x2='0' y2='1'><stop offset='0' stop-color='#e2f1ff' stop-opacity='.16'/><stop offset='.25' stop-color='#e2f1ff' stop-opacity='.04'/><stop offset='1' stop-color='#e2f1ff' stop-opacity='0'/></linearGradient><mask id='m'><rect width='100%' height='100%' fill='url(#g)'/></mask></defs><rect width='100%' height='100%' fill='url(#h)'/><rect width='100%' height='100%' filter='url(#n)' mask='url(#m)' opacity='.85'/></svg>`;
export const FROST = `url("data:image/svg+xml,${encodeURIComponent(FROST_SVG)}")`;

/** Змінні `--hp-sn-*` для сезону; '' — без змінних. */
export function seasonCss(s: Season): string {
  if (!s) return '';
  const [h, c] = HUE[s];
  const tone = (l: number) => `oklch(${l}% ${c} ${h})`;
  return `:root {
  --hp-sn-edge: color-mix(in oklab, ${tone(88)} 38%, transparent);
  --hp-sn-hi: inset 1px 1px 0 color-mix(in oklab, ${tone(96)} 42%, transparent),
    inset -1px -1px 0 color-mix(in oklab, ${tone(96)} 10%, transparent);
  --hp-sn-cap: linear-gradient(to bottom, color-mix(in oklab, ${tone(92)} 11%, transparent), transparent 40px);
  --hp-sn-glow: ${tone(84)};
  --hp-sn-bg: radial-gradient(70% 45% at 50% -8%, color-mix(in oklab, ${tone(80)} 16%, transparent), transparent 72%);${
    s === 'snowfall' ? `\n  --hp-sn-frost: ${FROST};` : ''
  }
}`;
}

const STYLE_ID = 'hikka-plus-season';
/** Поставити/прибрати наш <style> зі змінними сезону в цьому документі. */
function apply(s: Season, on: boolean) {
  const css = on ? seasonCss(effectiveSeason(s)) : '';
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
  const redraw = () => apply(s, on);
  void Promise.all([seasonItem.getValue(), seasonOnItem.getValue()]).then(([a, b]) => {
    s = a;
    on = b;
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
    offs.forEach((f) => f());
    document.getElementById(STYLE_ID)?.remove();
  };
}
