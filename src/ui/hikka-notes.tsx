/*
 * Спільне для наших пунктів у виспадному списку «Сповіщення» самої Hikka: нові серії в озвучках
 * (src/watch/dub-notes.tsx) і нові розділи (src/features/chapter-notes.tsx). Свої хости `hikka-plus-dub-notes` і
 * `hikka-plus-chap-notes` першими у прокрутці списку (на телефоні — у шторці знизу); DOM Hikka не змінюємо, клік по пункту — SPA-перехід на тайтл.
 * Розмітку списку перевірено за hikka-next (features/notifications) 2026-12-05: меню — Base UI
 * `[data-slot=dropdown-menu-content]` (шапка «Сповіщення», роздільник, прокрутка), шторка —
 * `[data-slot=drawer-content]` (`drawer-header` з прихованим заголовком «Сповіщення», далі прокрутка).
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { navigate } from '../cards/popup';
import { updateDubs } from '../watch/dub-alerts';
import { updateChaps } from '../features/chapter-alerts';

/** Прокрутка списку сповіщень Hikka: у меню (комп'ютер) і в шторці (телефон). */
export const NOTES_ANCHORS = [
  { selector: '[data-slot="dropdown-menu-content"] > [data-slot="dropdown-menu-separator"] + div', append: 'first' },
  { selector: '[data-slot="drawer-content"] > [data-slot="drawer-header"] + div', append: 'first' },
] as const;

const TITLE = 'Сповіщення';

/** Відкрито саме список сповіщень (інші меню Hikka мають ті самі data-slot). */
export function notesOpen(): boolean {
  const menu = document.querySelector('[data-slot="dropdown-menu-content"]');
  if (menu?.firstElementChild?.textContent?.trim().startsWith(TITLE)) return true;
  const title = document.querySelector('[data-slot="drawer-content"] [data-slot="drawer-title"]');
  return title?.textContent?.trim() === TITLE;
}

/** «5 хв тому», «10 год тому», «вчора», «3 дн. тому» — як підписи часу в сповіщеннях Hikka. */
export function noteAgo(ms: number, now = Date.now()): string {
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return 'щойно';
  if (min < 60) return `${min} хв тому`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} год тому`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'вчора' : `${d} дн. тому`;
}

/** Закрити меню Hikka після переходу — як це робить її власний пункт. */
function closeMenu() {
  const el = document.querySelector('[data-slot="dropdown-menu-content"]') ?? document.activeElement;
  el?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

/** Усі наші новини побачено: серії в озвучках і розділи (пункти зникають, число на дзвіночку зменшується). */
export const markDubsSeen = () =>
  updateDubs((m) => {
    for (const t of Object.values(m)) t.seen = Math.max(t.seen, t.n);
    return m;
  });
export const markChapsSeen = () =>
  updateChaps((m) => {
    for (const t of Object.values(m)) t.seen = Math.max(t.seen, t.n);
    return m;
  });
export const markAllNotesSeen = () => Promise.all([markDubsSeen(), markChapsSeen()]);

const READ_ALL = 'Прочитати всі';
// Меню/шторки, де вже слухаємо «Прочитати всі» Hikka (обидві наші групи в одному меню — один слухач).
const hooked = new WeakSet<Element>();

/**
 * «Прочитати всі» самої Hikka позначає лише її сповіщення — слухаємо клік у її меню (не в документі) і позначаємо
 * й наші. DOM Hikka не змінюємо. Кнопку Hikka показує лише за своїх непрочитаних — тоді в групі є своя «Прочитати».
 */
function useHikkaReadAll(ref: { current: HTMLElement | null }) {
  useEffect(() => {
    const root = ref.current?.getRootNode();
    const host = root instanceof ShadowRoot ? root.host : null;
    const menu = host?.closest('[data-slot="dropdown-menu-content"], [data-slot="drawer-content"]');
    if (!menu || hooked.has(menu)) return;
    hooked.add(menu);
    const onClick = (e: Event) => {
      const b = (e.target as Element | null)?.closest?.('button');
      if (b?.textContent?.trim() === READ_ALL) void markAllNotesSeen();
    };
    menu.addEventListener('click', onClick, true);
    return () => {
      menu.removeEventListener('click', onClick, true);
      hooked.delete(menu);
    };
  }, [ref]);
}

/** Група пунктів з підписом — як групи «Сьогодні» / «Вчора» у списку Hikka; «Прочитати» — позначити групу. */
export function NoteGroup({ label, children, onRead }: { label: string; children: ReactNode; onRead: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useHikkaReadAll(ref);
  return (
    <div className="hp-dnotes" role="group" aria-label={label} ref={ref}>
      <div className="hp-dnotes__head">
        <span className="hp-dnotes__label">{label} · Hikka Plus</span>
        <button type="button" className="hp-dnotes__read" onClick={onRead}>
          Прочитати
        </button>
      </div>
      {children}
    </div>
  );
}

type NoteItemProps = {
  /** Шлях тайтлу на hikka.io. */
  path: string;
  title: string;
  /** Постер; немає — заглушка зі значком `icon`. */
  img?: string;
  icon: ReactNode;
  /** Значок на постері (лише коли постер є). */
  badge?: ReactNode;
  /** Коли з'явилась новина. */
  at: number;
  /** Текст пункту. */
  children: ReactNode;
};

/** Пункт як у Hikka: постер 40 px зі значком, назва, опис, час. */
export function NoteItem({ path, title, img, icon, badge, at, children }: NoteItemProps) {
  return (
    <a
      className="hp-dnotes__item"
      href={path}
      onClick={(e) => {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; // нова вкладка — як звичайне посилання
        e.preventDefault();
        closeMenu();
        navigate(path, true);
      }}
    >
      {/* Розмитий постер фоном пункту (як у карток Hikka Forge) — сам постер тайтлу, без нових запитів. */}
      {img && (
        <span
          className="hp-dnotes__bg"
          style={{ backgroundImage: `url("${img.replace(/["\\]/g, '')}")` }}
          aria-hidden
        />
      )}
      <span className="hp-dnotes__pic">
        {img ? (
          <img src={img} alt="" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <span className="hp-dnotes__ph">{icon}</span>
        )}
        {img && badge}
      </span>
      <span className="hp-dnotes__text">
        <span className="hp-dnotes__title">{title}</span>
        <span className="hp-dnotes__desc">{children}</span>
        <span className="hp-dnotes__time">{noteAgo(at)}</span>
      </span>
    </a>
  );
}
