/*
 * «Що нового» (src/core/whats-new.ts): картка вгорі вікна по іконці, плашка на hikka.io (одна, доки не закриють)
 * і повний список змін у налаштуваннях («Дані»).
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
import { IconClose } from './icons';

function useWhatsNew(): { v: WhatsNew | null; on: boolean; ready: boolean } {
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

export function ChangeList({ entries, max }: { entries: ChangelogEntry[]; max?: number }) {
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

/** Вікно по іконці: «Оновлено до X — що нового», доки не натиснуть «Зрозуміло». */
export function WhatsNewCard() {
  const { v, on } = useWhatsNew();
  if (!on || !v || v.seen) return null;
  const list = newSince(v.from, v.to);
  if (!list.length) return null;
  return (
    <div className="hp-dub-news hp-news-card">
      <Header title={`Оновлено до ${v.to}: що нового`} />
      <ChangeList entries={list} />
      <div className="hp-set__actions">
        <Button size="sm" onClick={() => void markWhatsNewSeen()}>
          Зрозуміло
        </Button>
      </div>
    </div>
  );
}

/** Налаштування → «Дані»: вимикач і всі зміни. */
export function WhatsNewSection() {
  const { on } = useWhatsNew();
  const [all, setAll] = useState(false);
  return (
    <>
      <Header title="Що нового" />
      <div className="hp-set__fields">
        <SwitchRow
          label="Показувати після оновлення"
          hint="Картка у вікні по іконці й плашка на hikka.io — один раз на оновлення"
          checked={on}
          onChange={(v) => void whatsNewOnItem.setValue(v)}
        />
        <ChangeList entries={all ? CHANGELOG : CHANGELOG.slice(0, 1)} />
        {CHANGELOG.length > 1 && (
          <div className="hp-set__actions">
            <Button variant="ghost" size="sm" onClick={() => setAll((x) => !x)}>
              {all ? 'Лише остання версія' : 'Усі версії'}
            </Button>
          </div>
        )}
      </div>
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
      <ChangeList entries={list.slice(0, 1)} max={3} />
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
