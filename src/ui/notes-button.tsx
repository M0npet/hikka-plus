/*
 * Наша кнопка сповіщень поруч із дзвіночком Hikka (на комп'ютері; на телефоні нижня панель Hikka тісна — там наше
 * число додаємо на її дзвіночок, src/ui/hikka-bell.ts). Число — непрочитані новини; меню — уся стрічка
 * (src/ui/notes-list.tsx): серії й розділи одним списком, прочитані тьмяні. Вміст меню малюємо лише відкритим.
 * Монтує content script перед кнопкою дзвіночка Hikka (`NOTES_BTN_ANCHOR`), DOM Hikka не змінюємо.
 */
import { browser } from '#imports';
import { useEffect, useRef, useState } from 'react';
import { IconBellPlus, IconSettings } from './icons';
import { markAllNotesSeen } from './hikka-notes';
import { feedOf, unreadCount, watchFeed } from './notes-feed';
import { NotesList } from './notes-list';
import { BELL_PATH } from './hikka-bell';

/** Перед кнопкою дзвіночка Hikka в шапці (на телефоні дзвіночок — не кнопка, а вкладка: туди не ліземо). */
export const NOTES_BTN_ANCHOR = { selector: `button:has(> svg ${BELL_PATH})`, append: 'before' } as const;

/** Повідомлення фону: відкрити налаштування на розділі (content script сам сторінку розширення не відкриє). */
export type OpenOptionsMsg = { type: 'hp-options'; section: 'player' | 'reader' };

export function NotesButton() {
  const [count, setCount] = useState(() => unreadCount(feedOf('own')));
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ top: 0, right: 0 });
  useEffect(() => watchFeed(() => setCount(unreadCount(feedOf('own')))), []);

  // Закрити кліком повз і Esc — слухачі лише поки меню відкрите.
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const path = e.composedPath();
      if (!path.includes(pop.current!) && !path.includes(btn.current!)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const toggle = () => {
    if (!open && btn.current) {
      // Меню — fixed під кнопкою, правим краєм по ній: шапка Hikka може обрізати переповнення.
      const r = btn.current.getBoundingClientRect();
      setAt({ top: r.bottom + 6, right: Math.max(8, window.innerWidth - r.right) });
    }
    setOpen(!open);
  };
  const label = count ? `Сповіщення Hikka Plus: ${count} нових` : 'Сповіщення Hikka Plus';

  return (
    <span className="hp-nbtn-wrap">
      <button
        ref={btn}
        type="button"
        className="hp-nbtn"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-open={open || undefined}
        onClick={toggle}
      >
        <IconBellPlus />
        {count > 0 && <span className="hp-nbtn__count">{count < 100 ? count : '99+'}</span>}
      </button>
      {open && (
        <div
          ref={pop}
          className="hp-popover hp-notes"
          role="dialog"
          aria-label="Сповіщення Hikka Plus"
          style={{ top: at.top, right: at.right }}
        >
          <div className="hp-notes__head">
            <span className="hp-notes__title">Hikka Plus</span>
            {count > 0 && (
              <button type="button" className="hp-dnotes__read" onClick={() => void markAllNotesSeen()}>
                Прочитати всі
              </button>
            )}
            <button
              type="button"
              className="hp-notes__gear"
              title="Налаштування сповіщень"
              aria-label="Налаштування сповіщень"
              onClick={() => {
                setOpen(false);
                void browser.runtime.sendMessage({ type: 'hp-options', section: 'player' } satisfies OpenOptionsMsg);
              }}
            >
              <IconSettings />
            </button>
          </div>
          <NotesList onGo={() => setOpen(false)} />
        </div>
      )}
    </span>
  );
}
