/*
 * Число на дзвіночку Hikka разом із нашими новинами: непрочитані сповіщення Hikka + наші пункти в «Сповіщеннях»
 * (нові серії в озвучках і нові розділи — по пункту на тайтл, як рахує сама Hikka).
 *
 * DOM Hikka не змінюємо: у контейнер значка (кнопка дзвіночка на комп'ютері, `span.relative` у нижній панелі на
 * телефоні) додаємо свій `<hikka-plus-bell>` зі своїм Shadow DOM — на місці значка Hikka, тим самим видом
 * (кольори `--warning*` Hikka) і поверх нього, бо наше число завжди не менше. Немає наших новин — нас немає, лишається
 * значок Hikka. Розмітку дзвіночка перевірено за hikka-next 2026-12-14 (features/notifications/notification-count-badge.tsx,
 * app-shell/nav/navbar.tsx, mobile-tab-bar.tsx): іконка — material-symbols notifications-rounded, впізнаємо за її path.
 * Число Hikka — з її кешу (міст, `NOTE_COUNT_EVENT`); поки його немає — з тексту її значка.
 */
import { NOTE_COUNT_EVENT, NOTE_COUNT_REQ } from '../core/bridge';
import { onBodyMutations } from '../core/dom-watch';

const TAG = 'hikka-plus-bell';
/** Початок path іконки дзвіночка Hikka (MaterialSymbolsNotificationsRounded). */
const BELL = 'svg path[d^="M5 19q-.425 0-.712-.288T4 18"]';

// Значок Hikka: `h-4 min-w-4 rounded-full border bg-warning px-1 font-bold text-[0.625rem] leading-none tabular-nums`;
// на комп'ютері `-right-1 -bottom-1`, на телефоні `-top-1 -right-2`.
const CSS = `
:host { all: initial; position: absolute; z-index: 1; pointer-events: none; right: -4px; bottom: -4px; }
:host([data-tab]) { bottom: auto; top: -4px; right: -8px; }
span {
  box-sizing: border-box; display: flex; align-items: center; justify-content: center;
  height: 16px; min-width: 16px; padding: 0 4px; border-radius: 9999px;
  border: 1px solid var(--warning-border, transparent);
  background: var(--warning, oklch(80% 0.15 80)); color: var(--warning-foreground, oklch(25% 0.05 80));
  font: 700 10px/1 var(--font-sans, ui-sans-serif, system-ui, sans-serif); font-variant-numeric: tabular-nums;
}
`;

let hikka: number | null = null;
let ours = () => 0;

/** Число зі значка самої Hikka поруч з іконкою («99+» → 99). */
function domCount(box: Element): number {
  for (const el of box.children) {
    if (el.tagName === TAG.toUpperCase() || el.tagName === 'svg') continue;
    const n = parseInt(el.textContent ?? '', 10);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function render(box: Element) {
  let host = [...box.children].find((el) => el.tagName === TAG.toUpperCase()) as HTMLElement | undefined;
  const mine = ours();
  if (!mine) return host?.remove();
  if (!host) {
    host = document.createElement(TAG);
    host.setAttribute('aria-hidden', 'true');
    // На телефоні значок у span.relative під кнопкою вкладки, на комп'ютері — у самій кнопці.
    if (box.tagName !== 'BUTTON') host.dataset.tab = '';
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = CSS;
    root.append(style, document.createElement('span'));
    box.append(host);
  }
  const n = (hikka ?? domCount(box)) + mine;
  const label = host.shadowRoot!.querySelector('span')!;
  const text = n < 100 ? String(n) : '99+';
  if (label.textContent !== text) label.textContent = text;
}

let queued = false;
function update() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    for (const path of document.querySelectorAll(BELL)) {
      const box = path.closest('svg')?.parentElement;
      if (box) render(box);
    }
  });
}

/**
 * Content script: стежити за дзвіночками Hikka. `count` — скільки наших пунктів; після зміни даних викликати
 * повернутий `update`. Повертає [update, відписка].
 */
export function watchHikkaBell(count: () => number): [() => void, () => void] {
  ours = count;
  const onCount = (e: Event) => {
    const n = Number((e as CustomEvent<unknown>).detail);
    if (!Number.isFinite(n) || n < 0) return;
    hikka = n;
    update();
  };
  document.addEventListener(NOTE_COUNT_EVENT, onCount);
  document.dispatchEvent(new CustomEvent(NOTE_COUNT_REQ));
  // Свої вставки не будять перебір знову.
  const off = onBodyMutations((recs) => {
    if (
      recs.every((r) => [...r.addedNodes, ...r.removedNodes].every((n) => (n as Element).tagName === TAG.toUpperCase()))
    )
      return;
    update();
  });
  update();
  return [
    update,
    () => {
      off();
      document.removeEventListener(NOTE_COUNT_EVENT, onCount);
      document.querySelectorAll(TAG).forEach((el) => el.remove());
    },
  ];
}
