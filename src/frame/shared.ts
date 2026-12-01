/** Спільне для скрипту у фреймі плеєра (entrypoints/player-frame.content.ts). */

/** Повідомлення — лише на hikka.io. */
export const PARENT = 'https://hikka.io';

/**
 * Ashdi (PlayerJS, <pjsdiv> без класів і id): доріжка смужки прокрутки — блок з однаковою шириною дітей
 * (фон 4 px, завантажене, переглянуте), усі `bottom: 0px`, висота ≤ 8 px, ширина ≥ 30 % вікна.
 */
export function ashdiBar(): HTMLElement | null {
  for (const e of document.querySelectorAll<HTMLElement>('pjsdiv')) {
    const kids = [...e.children].filter(
      (c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains('hp-count'),
    );
    if (kids.length < 2) continue;
    const a = kids[0]!;
    if (a.style.bottom !== '0px' || !(parseFloat(a.style.height) <= 8)) continue;
    const w = e.getBoundingClientRect().width;
    if (w < innerWidth * 0.3 || Math.abs(a.getBoundingClientRect().width - w) > 2) continue;
    if (!kids.every((c) => c.style.bottom === '0px')) continue;
    return e;
  }
  return null;
}
