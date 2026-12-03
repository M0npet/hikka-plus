/*
 * «Що нового» (src/core/whats-new.ts): стрічка версій на «Головній» налаштувань (нові — з позначкою «Нове»
 * до «Зрозуміло»), плашка на hikka.io (одна, доки не закриють) і вимикач у «Дані».
 */
import { browser } from '#imports';
import { useEffect, useState } from 'react';
import {
  CHANGELOG,
  markToastShown,
  markWhatsNewSeen,
  newSince,
  whatsNewItem,
  whatsNewOnItem,
  type ChangelogEntry,
  type WhatsNew,
} from '../core/whats-new';
import { Button, Header, SwitchRow } from './kit';
import { IconClose, IconDown } from './icons';

export function useWhatsNew(): { v: WhatsNew | null; on: boolean; ready: boolean } {
  const [v, setV] = useState<WhatsNew | null>(null);
  const [on, setOn] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([whatsNewItem.getValue(), whatsNewOnItem.getValue()]).then(([a, b]) => {
      setV(a);
      setOn(b);
      setReady(true);
    });
    const u1 = whatsNewItem.watch((x) => setV(x ?? null));
    const u2 = whatsNewOnItem.watch((x) => setOn(x ?? true));
    return () => {
      u1();
      u2();
    };
  }, []);
  return { v, on, ready };
}

const fmtDate = (d: string) => {
  const [y, m, day] = d.split('-');
  return y && m && day ? `${day}.${m}.${y}` : d;
};

function ChangeList({ entries, max }: { entries: ChangelogEntry[]; max?: number }) {
  let left = max ?? Infinity;
  return (
    <div className="hp-news">
      {entries.map((e) => {
        if (left <= 0) return null;
        const items = e.items.slice(0, left);
        left -= items.length;
        return (
          <div key={e.version} className="hp-news__ver">
            {entries.length > 1 || max == null ? (
              <p className="hp-small hp-news__title">
                {e.version} <span className="hp-xs hp-muted">· {fmtDate(e.date)}</span>
              </p>
            ) : null}
            <ul className="hp-news__list">
              {items.map((t) => (
                <li key={t} className="hp-small">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** Дата релізу словами: «3 грудня», інший рік — з роком. */
const fmtDay = (d: string) => {
  const t = new Date(`${d}T12:00:00`);
  if (Number.isNaN(t.getTime())) return d;
  const year = t.getFullYear() !== new Date().getFullYear();
  return t.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
};

/** Скільки версій видно, поки не натиснули «Усі версії» (після розгорнутих). */
const PEEK = 3;

/**
 * Налаштування → «Головна»: зміни стрічкою версій. Нові після оновлення (ще не бачені) — розгорнуті з позначкою «Нове»
 * і кнопкою «Зрозуміло»; інакше розгорнута лише остання, старші — одним рядком, розгортаються кліком.
 */
export function WhatsNewLog() {
  const { v, on } = useWhatsNew();
  const unseen = on && v && !v.seen ? newSince(v.from, v.to) : [];
  const fresh = new Set(unseen.map((e) => e.version));
  const [all, setAll] = useState(false);
  const [toggled, setToggled] = useState<Set<string>>(() => new Set());
  // Розгорнуті за замовчуванням — нові після оновлення, а якщо таких немає — остання версія.
  const openByDefault = (ver: string, i: number) => (fresh.size ? fresh.has(ver) : i === 0);
  const lastOpen = CHANGELOG.reduce((n, e, i) => (openByDefault(e.version, i) ? i : n), 0);
  const shown = all ? CHANGELOG : CHANGELOG.slice(0, lastOpen + 1 + PEEK);
  const toggle = (ver: string) =>
    setToggled((x) => {
      const n = new Set(x);
      if (!n.delete(ver)) n.add(ver);
      return n;
    });

  return (
    <section className="hp-log-wrap" aria-label="Що нового">
      <Header title="Що нового" />
      {unseen.length > 0 && v && (
        <div className="hp-news-card hp-log__update" role="status">
          <span className="hp-grow hp-small">
            Оновлено до {v.to}
            <span className="hp-muted"> з {v.from}</span>
          </span>
          <Button size="sm" onClick={() => void markWhatsNewSeen()}>
            Зрозуміло
          </Button>
        </div>
      )}
      <ol className="hp-log">
        {shown.map((e, i) => {
          // Клік по заголовку перемикає стан, заданий за замовчуванням.
          const open = openByDefault(e.version, i) !== toggled.has(e.version);
          return (
            <li
              key={e.version}
              className="hp-log__ver"
              data-open={open || undefined}
              data-new={fresh.has(e.version) || undefined}
            >
              <button type="button" className="hp-log__head" aria-expanded={open} onClick={() => toggle(e.version)}>
                <span className="hp-log__num">{e.version}</span>
                <span className="hp-log__date">{fmtDay(e.date)}</span>
                {fresh.has(e.version) && <span className="hp-log__new">Нове</span>}
                <IconDown className="hp-icon hp-log__chev" />
              </button>
              {open ? (
                <ul className="hp-log__items">
                  {e.items.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              ) : (
                <p className="hp-log__peek">{e.items[0]}</p>
              )}
            </li>
          );
        })}
      </ol>
      {!all && CHANGELOG.length > shown.length && (
        <Button variant="ghost" size="sm" className="hp-log__more" onClick={() => setAll(true)}>
          Усі версії (ще {CHANGELOG.length - shown.length})
        </Button>
      )}
    </section>
  );
}

/** Налаштування → «Дані»: вимикач показу після оновлення (самі зміни — на «Головній»). */
export function WhatsNewSection() {
  const { on } = useWhatsNew();
  return (
    <>
      <Header title="Що нового" />
      <SwitchRow
        label="Показувати після оновлення"
        hint="Позначка «Нове» на головній налаштувань і плашка на hikka.io — один раз на оновлення"
        checked={on}
        onChange={(x) => void whatsNewOnItem.setValue(x)}
      />
    </>
  );
}

/** hikka.io: маленька плашка внизу праворуч — один раз після оновлення (до «×» або «Усі зміни»). */
export function WhatsNewToast() {
  const { v, on, ready } = useWhatsNew();
  const [closed, setClosed] = useState(false);
  if (!ready || closed || !on || !v || v.seen || v.toast) return null;
  const list = newSince(v.from, v.to);
  if (!list.length) return null;
  const close = () => {
    setClosed(true);
    void markToastShown();
  };
  return (
    <div className="hp-news-toast" role="status">
      <div className="hp-news-toast__head">
        <span className="hp-grow">Hikka Plus оновлено до {v.to}</span>
        <button type="button" className="hp-news-toast__x" aria-label="Закрити" title="Закрити" onClick={close}>
          <IconClose />
        </button>
      </div>
      <ChangeList entries={list} max={3} />
      <div className="hp-news-toast__actions">
        <Button
          size="sm"
          onClick={() => {
            void browser.runtime.sendMessage({ type: 'hp-whats-new' }).catch(() => {});
            close();
          }}
        >
          Усі зміни
        </Button>
      </div>
    </div>
  );
}
