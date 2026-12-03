/**
 * Пошук налаштувань: поле вгорі вікна, результати замість розділу. Індекс (search-index.ts) вантажиться з першим
 * пошуком. Вибір результату відкриває розділ (і вкладку читалки), прокручує до рядка й коротко його підсвічує.
 */
import { useEffect, useState, type KeyboardEvent } from 'react';
import { IconClose, IconSearch } from '../ui/icons';
import type { SearchEntry } from './search-index';
import type { Section } from './types';

/** Без регістру й різних апострофів: «м'яко» = «мʼяко» = «м’яко». */
const norm = (s: string) => s.toLowerCase().replace(/[’ʼ`]/g, "'");

const MAX = 20;

/** Результати для запиту: спершу збіг на початку назви, потім у назві, потім лише в поясненні. */
export function useSettingsSearch(q: string, sectionLabel: (s: Section) => string): SearchEntry[] | null {
  const [index, setIndex] = useState<SearchEntry[] | null>(null);
  const active = q.trim() !== '';
  useEffect(() => {
    if (active && !index) void import('./search-index').then((m) => setIndex(m.SEARCH_INDEX));
  }, [active, index]);
  if (!active || !index) return null;
  const words = norm(q).split(/\s+/).filter(Boolean);
  const whole = norm(q.trim());
  const scored: [number, SearchEntry][] = [];
  for (const e of index) {
    const k = norm(e.k);
    const hay = `${k} ${norm(e.h ?? '')} ${norm(sectionLabel(e.s))} ${norm(e.tab ?? '')}`;
    if (!words.every((w) => hay.includes(w))) continue;
    scored.push([k.startsWith(whole) ? 0 : k.includes(whole) ? 1 : 2, e]);
  }
  return scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, MAX)
    .map(([, e]) => e);
}

export function SearchField({
  value,
  onChange,
  onEnter,
}: {
  value: string;
  onChange: (v: string) => void;
  onEnter: () => void;
}) {
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && value) {
      e.preventDefault();
      onChange('');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onEnter();
    }
  };
  return (
    <div className="hp-find">
      <IconSearch className="hp-icon hp-find__icon" />
      <input
        className="hp-find__input"
        type="text"
        role="searchbox"
        placeholder="Пошук налаштувань"
        aria-label="Пошук налаштувань"
        value={value}
        onInput={(e) => onChange(e.currentTarget.value)}
        onKeyDown={onKey}
      />
      {value && (
        <button type="button" className="hp-find__clear" aria-label="Очистити пошук" onClick={() => onChange('')}>
          <IconClose />
        </button>
      )}
    </div>
  );
}

export function SearchResults({
  results,
  query,
  sectionLabel,
  onPick,
}: {
  results: SearchEntry[] | null;
  query: string;
  sectionLabel: (s: Section) => string;
  onPick: (e: SearchEntry) => void;
}) {
  if (!results) return null;
  if (!results.length)
    return (
      <p className="hp-small hp-muted hp-find__empty">
        За «{query.trim()}» нічого немає. Шукаємо в назвах і поясненнях — спробуйте інше слово.
      </p>
    );
  return (
    <ul className="hp-find__list" aria-label="Знайдені налаштування">
      {results.map((e) => (
        <li key={`${e.s}:${e.tab ?? ''}:${e.k}`}>
          <button type="button" className="hp-find__item" onClick={() => onPick(e)}>
            <span className="hp-find__name">{e.k}</span>
            <span className="hp-find__where">
              {sectionLabel(e.s)}
              {e.tab ? ` › ${e.tab}` : ''}
            </span>
            {e.h && <span className="hp-find__hint">{e.h}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Скільки кадрів чекати на рядок після переходу (розділ може ще вантажитись). */
const WAIT_FRAMES = 120;
const FLASH_MS = 1800;

/** Відкриває вкладку читалки, прокручує до рядка `data-k` і підсвічує його; фокус — на його перемикач чи поле. */
export function revealSetting(root: ShadowRoot | Document, e: SearchEntry) {
  let frames = 0;
  let tabDone = !e.tab;
  const step = () => {
    const panel = root.getElementById('hp-panel');
    if (panel && !tabDone) {
      const tab = [...panel.querySelectorAll<HTMLButtonElement>('.hp-tabs__item')].find((b) => b.textContent === e.tab);
      if (tab) {
        if (tab.getAttribute('aria-checked') !== 'true') tab.click();
        tabDone = true;
      }
    }
    const el = tabDone ? panel?.querySelector<HTMLElement>(`[data-k="${CSS.escape(e.k)}"]`) : null;
    if (!el) {
      if (++frames < WAIT_FRAMES) requestAnimationFrame(step);
      return;
    }
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'auto' });
    el.querySelector<HTMLElement>('[role="switch"], input, button:not(.hp-info)')?.focus({ preventScroll: true });
    el.setAttribute('data-flash', '');
    setTimeout(() => el.removeAttribute('data-flash'), FLASH_MS);
  };
  requestAnimationFrame(step);
}
