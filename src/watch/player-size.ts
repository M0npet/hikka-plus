/** «Ширше», розмір плеєра в «Ширше» і повний екран — стан і перемикачі блоку «Перегляд» (з watch-block.tsx). */
import { useEffect, useState, type RefObject } from 'react';
import { useWideLayout } from './wide-layout';
import { DEFAULT_WIDE_ANIM, type WatchPrefs, type WatchSize } from './watch-store';
import type { PlayerKind } from './types';

const SIZE_LABEL: Record<WatchSize, string> = {
  grid: 'За шириною сторінки',
  window: 'На всю ширину вікна',
  screen: 'На всю висоту вікна',
};

export function usePlayerSize({
  prefs,
  onPrefs,
  kind,
  viewRef,
  stageRef,
  stageEl,
}: {
  prefs: WatchPrefs;
  onPrefs: (p: Partial<WatchPrefs>) => void;
  /** Вид поточного плеєра (Moon — завжди «Ширше»). */
  kind?: PlayerKind;
  /** Рамка плеєра — її розгортаємо на весь екран і до неї прокручуємо. */
  viewRef: RefObject<HTMLElement | null>;
  stageRef: RefObject<HTMLElement | null>;
  stageEl: HTMLElement | null;
}) {
  const [wide, setWide] = useState(!!prefs.wide);
  const [full, setFull] = useState(false);
  const canFull = typeof document !== 'undefined' && document.fullscreenEnabled !== false;
  const toggleWide = (v: boolean) => {
    // iframe не перезавантажується (блок не переїжджає в DOM, wide-layout.ts) — позицію не чіпаємо.
    setWide(v);
    onPrefs({ wide: v });
  };
  // «Ширше» — спільне для всіх тайтлів (налаштування могли дочитатися пізніше або змінитися у вікні налаштувань).
  useEffect(() => {
    if (prefs.wide === undefined) return;
    setWide(prefs.wide);
  }, [prefs.wide]);
  // Moon — завжди «Ширше»: у вузькому блоці його панель блимає у Firefox (баг Moon), а рамка 420 px дає смуги.
  // Налаштування «Ширше» не змінюємо — для інших плеєрів лишається як вибрано. Якщо «Ширше» неможливе (вузьке вікно) —
  // Moon у звичайному блоці з рамкою 420 px.
  const [noWide, setNoWide] = useState(false);
  const moonWide = kind === 'moon' && !wide && !noWide;
  const effWide = wide || moonWide;
  // Розмір плеєра в «Ширше» (як у Mikai): по колу «ширина сторінки» → «на всю ширину вікна» → «на всю висоту».
  // iframe не перезавантажується (wide-layout.ts лише перераховує позицію). Запам'ятовується між тайтлами.
  const [size, setSize] = useState<WatchSize>(prefs.size ?? 'grid');
  useEffect(() => {
    if (prefs.size) setSize(prefs.size);
  }, [prefs.size]);
  const effSize: WatchSize = effWide ? size : 'grid';
  const nextSize: WatchSize = size === 'grid' ? 'window' : size === 'window' ? 'screen' : 'grid';
  const fitScreen = () => {
    const v = viewRef.current;
    if (v) window.scrollTo({ top: Math.round(v.getBoundingClientRect().top + window.scrollY), behavior: 'smooth' });
  };
  useWideLayout(
    effWide,
    stageEl,
    () => {
      setWide(false);
      setNoWide(true);
    },
    prefs.wideAnim ?? DEFAULT_WIDE_ANIM,
    effSize,
    // На все вікно — плеєр рівно в екран (як у Mikai); після анімації, щоб рахувати від кінцевого місця.
    (sz) => sz === 'screen' && setTimeout(fitScreen, (prefs.wideAnim ?? DEFAULT_WIDE_ANIM) + 30),
  );
  // Після перемикання «Ширше» — прокрутити до плеєра.
  useEffect(() => {
    const t = setTimeout(() => stageRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
    return () => clearTimeout(t);
  }, [wide, stageRef]);
  // Повний екран — рамка разом з iframe (сам iframe не перезавантажується, позиція й адаптер лишаються).
  useEffect(() => {
    const on = () => {
      const el = viewRef.current;
      setFull(!!el && (document.fullscreenElement === el || (el.getRootNode() as ShadowRoot).fullscreenElement === el));
    };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, [viewRef]);
  const toggleFull = () => {
    if (full) return void document.exitFullscreen?.().catch(() => {});
    // Телефон/планшет: у повному екрані — альбомна орієнтація,
    // як у YouTube; працює в Firefox і Chrome на Android, на ПК і в iOS — тихо нічого. Повертає сам браузер на виході.
    void viewRef.current
      ?.requestFullscreen?.()
      .then(() => {
        if (!matchMedia('(pointer: coarse)').matches) return;
        const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        return o?.lock?.('landscape');
      })
      .catch(() => {});
  };
  const cycleSize = () => {
    setSize(nextSize);
    onPrefs({ size: nextSize });
  };
  return {
    wide,
    noWide,
    moonWide,
    effWide,
    effSize,
    nextSize,
    sizeLabel: SIZE_LABEL[nextSize].toLowerCase(),
    cycleSize,
    fitScreen,
    toggleWide,
    full,
    toggleFull,
    canFull,
  };
}
