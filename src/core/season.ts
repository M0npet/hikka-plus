/*
 * Сезонне оформлення разом із Hikka: коли в налаштуваннях Hikka ввімкнено «Сніжинки ❄️» (чи «Сакура 🌸»), наше скло
 * (меню, панелі, плашки, кнопки на постерах, вікно налаштувань) отримує морозний (рожевий) край, відблиск і світіння.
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

/** Змінні `--hp-sn-*` для сезону; '' — без змінних. */
export function seasonCss(s: Season): string {
  if (!s) return '';
  const [h, c] = HUE[s];
  const tone = (l: number) => `oklch(${l}% ${c} ${h})`;
  return `:root {
  --hp-sn-edge: color-mix(in oklab, ${tone(88)} 38%, transparent);
  --hp-sn-hi: inset 0 1px 0 color-mix(in oklab, ${tone(96)} 32%, transparent);
  --hp-sn-cap: linear-gradient(to bottom, color-mix(in oklab, ${tone(92)} 11%, transparent), transparent 40px);
  --hp-sn-glow: ${tone(84)};
  --hp-sn-bg: radial-gradient(70% 45% at 50% -8%, color-mix(in oklab, ${tone(80)} 16%, transparent), transparent 72%);
}`;
}

const STYLE_ID = 'hikka-plus-season';
/** Поставити/прибрати наш <style> зі змінними сезону в цьому документі. */
function apply(s: Season, on: boolean) {
  const css = on ? seasonCss(s) : '';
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
