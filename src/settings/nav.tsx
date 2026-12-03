/**
 * Бічне меню вікна налаштувань: у popup — колонка іконок (назва — у підказці й для читалок екрана),
 * у вкладці — іконка й назва. Клавіатура — як у вертикальних вкладках: ↑/↓, Home/End.
 */
import type { ComponentType, KeyboardEvent, ReactNode, SVGProps } from 'react';

export type NavItem<T extends string> = { id: T; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> };

export const tabId = (id: string) => `hp-tab-${id}`;
export const PANEL_ID = 'hp-panel';

export function SideNav<T extends string>({
  items,
  value,
  onChange,
  compact,
  head,
  foot,
}: {
  items: NavItem<T>[];
  value: T;
  onChange: (v: T) => void;
  compact: boolean;
  head?: ReactNode;
  foot?: ReactNode;
}) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((x) => x.id === value);
    const n = items.length;
    const j =
      e.key === 'ArrowDown'
        ? (i + 1) % n
        : e.key === 'ArrowUp'
          ? (i - 1 + n) % n
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? n - 1
              : -1;
    if (j < 0) return;
    e.preventDefault();
    const next = items[j]!.id;
    onChange(next);
    // Фокус — на нову кнопку (вона в тому ж Shadow DOM, що й подія).
    const root = (e.currentTarget.getRootNode() as ShadowRoot | Document) ?? document;
    requestAnimationFrame(() => root.getElementById?.(tabId(next))?.focus());
  };
  return (
    <nav className="hp-nav" aria-label="Розділи налаштувань">
      {head}
      <div className="hp-nav__list" role="tablist" aria-orientation="vertical" onKeyDown={onKey}>
        {items.map(({ id, label, Icon }) => {
          const on = id === value;
          return (
            <button
              key={id}
              id={tabId(id)}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={PANEL_ID}
              aria-label={label}
              tabIndex={on ? 0 : -1}
              title={compact ? label : undefined}
              className="hp-nav__item"
              onClick={() => onChange(id)}
            >
              <Icon />
              <span className="hp-nav__label">{label}</span>
            </button>
          );
        })}
      </div>
      {foot}
    </nav>
  );
}
