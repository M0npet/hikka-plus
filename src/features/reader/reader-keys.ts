/** Клавіші читалки: Esc, ← →, пробіл (автопрокрутка), F — повний екран, + − 0 — масштаб (з reader.tsx). */
import { useEffect, type RefObject } from 'react';
import type { Chapter } from '../../sources/types';
import { closeReader } from '../reader-url';

type Auto = 'off' | 'run' | 'pause';

/** Перехоплюємо лише поки відкрита наша читалка і не передаємо далі
 *  (щоб не спрацьовували гарячі клавіші сайту чи інших розширень). */
export function useReaderKeys({
  rootRef,
  panel,
  setPanel,
  paged,
  rtl,
  auto,
  setAuto,
  goPage,
  goChapter,
  next,
  prev,
  toggleFullscreen,
  zoomStep,
  resetZoom,
}: {
  rootRef: RefObject<HTMLElement | null>;
  panel: 'none' | 'chapters' | 'settings';
  setPanel: (p: 'none') => void;
  paged: boolean;
  rtl: boolean;
  auto: Auto;
  setAuto: (a: Auto) => void;
  goPage: (dir: -1 | 1) => void;
  goChapter: (c?: Chapter) => void;
  next?: Chapter;
  prev?: Chapter;
  toggleFullscreen: () => void;
  /** Немає — масштабу немає (ранобе). */
  zoomStep?: (dir: -1 | 1) => void;
  resetZoom: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.composedPath()[0] as HTMLElement | undefined;
      const typing = t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName);
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      let handled = true;
      switch (e.key) {
        case 'Escape':
          // Відкритий список (Select) закривається сам — панель і читалку не чіпаємо.
          if (e.defaultPrevented || rootRef.current?.querySelector('.hp-popover')) return;
          if (panel !== 'none') setPanel('none');
          else if (!document.fullscreenElement) closeReader();
          else handled = false;
          break;
        case 'ArrowRight':
        case 'ArrowLeft': {
          if (typing) return;
          let dir: -1 | 1 = e.key === 'ArrowRight' ? 1 : -1;
          if (paged) {
            if (rtl) dir = (dir * -1) as -1 | 1;
            goPage(dir);
          } else goChapter(dir === 1 ? next : prev);
          break;
        }
        case ' ':
          if (typing || auto === 'off') return;
          setAuto(auto === 'run' ? 'pause' : 'run');
          break;
        case 'f':
        case 'F':
        case 'а':
        case 'А':
          if (typing) return;
          toggleFullscreen();
          break;
        case '+':
        case '=':
        case '-':
        case '0':
          if (typing || !zoomStep) return;
          if (e.key === '0') resetZoom();
          else zoomStep(e.key === '-' ? -1 : 1);
          break;
        default:
          handled = false;
      }
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [
    panel,
    paged,
    auto,
    rtl,
    goPage,
    goChapter,
    next,
    prev,
    toggleFullscreen,
    rootRef,
    setPanel,
    setAuto,
    zoomStep,
    resetZoom,
  ]);
}
