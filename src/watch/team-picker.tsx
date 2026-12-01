/** Списки «Озвучка» / «Плеєр» на лівій панелі поверх плеєра: свій випадний список із багатим пунктом. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, cx } from '../ui/kit';
import { PLAYER_NAMES, teamEpisodes, type WatchPlayer, type WatchTeam } from './types';

/* ---------- Список із багатим пунктом (Команда / Плеєр) ---------- */

export function Picker<T>({
  items,
  value,
  keyOf,
  trigger,
  item,
  onPick,
  label,
  className,
  triggerClass,
  onOpen,
}: {
  items: T[];
  value: T | undefined;
  keyOf: (t: T) => string;
  trigger: ReactNode;
  /** `close` — закрити список (кнопки всередині пункту, напр. плеєр у «Озвучці»). */
  item: (t: T, close: () => void) => ReactNode;
  onPick: (t: T) => void;
  label: string;
  className?: string;
  /** Свій вигляд кнопки замість поля Hikka (панель поверх плеєра). */
  triggerClass?: string;
  /** Список відкрився/закрився (панель поверх плеєра не ховається, поки він відкритий). */
  onOpen?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  useEffect(() => onOpenRef.current?.(open), [open]);
  useEffect(() => {
    if (!open || !wrap.current) return;
    const root = wrap.current.getRootNode() as Document | ShadowRoot;
    const onRoot = (e: Event) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const onDoc = (e: Event) => root instanceof ShadowRoot && e.target !== root.host && setOpen(false);
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    root.addEventListener('pointerdown', onRoot, true);
    if (root !== document) document.addEventListener('pointerdown', onDoc, true);
    window.addEventListener('keydown', onEsc, true);
    return () => {
      root.removeEventListener('pointerdown', onRoot, true);
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('keydown', onEsc, true);
    };
  }, [open]);
  return (
    <div ref={wrap} className={cx('hp-select', className)}>
      <button
        type="button"
        className={triggerClass ?? 'hp-input hp-input--lg hp-select__trigger'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((o) => !o)}
      >
        {triggerClass ? trigger : <span className="hp-grow hp-watch__trig">{trigger}</span>}
        <svg
          className="hp-icon hp-select__chev"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m7 15 5 5 5-5" />
          <path d="m7 9 5-5 5 5" />
        </svg>
      </button>
      {open && (
        <div className="hp-popover hp-watch__pop" role="listbox" aria-label={label}>
          {items.map((t) => {
            const on = !!value && keyOf(t) === keyOf(value);
            return (
              <div
                key={keyOf(t)}
                role="option"
                aria-selected={on}
                className="hp-option hp-watch__opt"
                onClick={() => {
                  onPick(t);
                  setOpen(false);
                }}
              >
                <Check on={on} />
                {item(t, () => setOpen(false))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const Avatar = ({ t }: { t: WatchTeam }) => {
  const [bad, setBad] = useState(false);
  return t.avatar && !bad ? (
    <img
      className="hp-watch__ava"
      src={t.avatar}
      alt=""
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setBad(true)}
    />
  ) : (
    <span className="hp-watch__ava" aria-hidden="true">
      {t.name
        .replace(/[^\p{L}\p{N}]/gu, '')
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
};

export const playerName = (x: WatchPlayer) =>
  x.kind === 'custom' ? x.label || PLAYER_NAMES.custom : PLAYER_NAMES[x.kind];
/**
 * У яких плеєрах є команда — без повторів, порядок як у даних (Mikai, AnimeON, свої).
 * Кожен — кнопка: одразу ця команда в цьому плеєрі. Однакова назва — перший плеєр з нею
 * (улюблений вид плеєра й так іде першим у `players`).
 */
export const teamPlayers = (t: WatchTeam) => {
  const seen = new Map<string, WatchPlayer>();
  for (const x of t.players) if (!seen.has(playerName(x))) seen.set(playerName(x), x);
  return [...seen].map(([name, x]) => ({ name, x }));
};

export const TeamLine = ({
  t,
  full,
  cur,
  onPlayer,
}: {
  t: WatchTeam;
  full?: boolean;
  cur?: WatchPlayer;
  onPlayer?: (x: WatchPlayer) => void;
}) => {
  const pls = full ? teamPlayers(t) : [];
  return (
    <>
      <Avatar t={t} />
      <span className="hp-grow hp-ellipsis">{t.name}</span>
      <span className={cx('hp-watch__kind', t.sub && 'hp-watch__kind--sub')}>{t.sub ? 'Субтитри' : 'Озвучка'}</span>
      {pls.length > 0 && (
        <span className="hp-watch__pls">
          {pls.map(({ name, x }) => {
            const on = !!cur && playerName(cur) === name;
            return onPlayer ? (
              <button
                key={name}
                type="button"
                className={cx('hp-watch__pl hp-ellipsis', on && 'hp-watch__pl--on')}
                aria-pressed={on}
                title={`${t.name} — ${name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onPlayer(x);
                }}
              >
                {name}
              </button>
            ) : (
              <span key={name} className="hp-watch__pl hp-ellipsis">
                {name}
              </span>
            );
          })}
        </span>
      )}
      {full && <span className="hp-option__hint">{teamEpisodes(t)} еп.</span>}
    </>
  );
};
