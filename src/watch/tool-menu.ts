/*
 * Меню кнопки на панелі поверх плеєра (⚙, «Сповіщення»): закривається кліком поза ним, Esc і кліком у плеєр
 * (iframe забирає фокус — у вікна blur). Слухачі — лише поки меню відкрите.
 */
import { useEffect, useRef } from 'react';

export function useToolMenu(wrap: { current: HTMLElement | null }, open: boolean, close: () => void) {
  // Останній close — через ref: ефект перепідписується лише на відкриття/закриття.
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || !wrap.current) return;
    const root = wrap.current.getRootNode() as Document | ShadowRoot;
    const shut = () => closeRef.current();
    const onRoot = (e: Event) => !wrap.current?.contains(e.target as Node) && shut();
    // Клік на сторінці поза нашим Shadow DOM: ціль — сам хост, якщо клікнули в нас.
    const onDoc = (e: Event) => root instanceof ShadowRoot && e.target !== root.host && shut();
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && shut();
    root.addEventListener('pointerdown', onRoot, true);
    if (root !== document) document.addEventListener('pointerdown', onDoc, true);
    window.addEventListener('keydown', onEsc, true);
    window.addEventListener('blur', shut);
    return () => {
      root.removeEventListener('pointerdown', onRoot, true);
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('keydown', onEsc, true);
      window.removeEventListener('blur', shut);
    };
  }, [open, wrap]);
}
