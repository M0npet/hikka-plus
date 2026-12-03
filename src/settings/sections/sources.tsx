/** Розділ «Джерела»: увімкнені джерела читалки й порядок (пріоритет), джерела-посилання, свої джерела. */
import { useEffect, useState } from 'react';
import {
  applySourcePrefs,
  initSourcePrefs,
  setSourcePrefs,
  watchSourcePrefs,
  type SourcePrefs,
} from '../../core/source-prefs';
import { LINK_SOURCES } from '../../sources/links';
import { SOURCES } from '../../sources/registry';
import { IconLeft, IconReset, IconRight } from '../../ui/icons';
import { Button, Header, Switch } from '../../ui/kit';
import { CustomSources, useCustom } from '../custom-settings';
import type { SettingsMode } from '../mode';

const KIND: Record<string, string> = { manga: 'Манґа', novel: 'Ранобе' };

function useSourcePrefs(): SourcePrefs | null {
  const [p, setP] = useState<SourcePrefs | null>(null);
  useEffect(() => {
    void initSourcePrefs().then(setP);
    return watchSourcePrefs((v) => setP({ ...v }));
  }, []);
  return p;
}

export default function SourcesSection({ mode }: { mode: SettingsMode }) {
  const p = useSourcePrefs();
  const custom = useCustom();
  if (!p) return null;
  // Свої джерела (src/core/custom.ts) — у тому ж списку: вмикати й переставляти так само.
  const mine = (custom?.sources ?? []).map((d) => ({ id: d.id, name: d.name, kinds: [d.kind], mine: true }));
  const list = applySourcePrefs(
    [...SOURCES.map((s) => ({ id: s.id, name: s.name, kinds: s.kinds, mine: false })), ...mine],
    p,
    true,
  );
  const toggle = (id: string, on: boolean) =>
    setSourcePrefs((x) => ({ ...x, off: on ? x.off.filter((o) => o !== id) : [...new Set([...x.off, id])] }));
  const move = (i: number, d: -1 | 1) => {
    const ids = list.map((s) => s.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    void setSourcePrefs((x) => ({ ...x, order: ids }));
  };

  return (
    <>
      <Header title="Читалка" count={list.length}>
        <Button
          variant="ghost"
          size="sm"
          title="Увімкнути всі джерела й повернути порядок за замовчуванням"
          onClick={() => void setSourcePrefs(() => ({ off: [], order: [] }))}
        >
          <IconReset />
          Скинути
        </Button>
      </Header>
      <p className="hp-xs hp-muted hp-set__hint">
        Порядок — пріоритет, коли для тайтлу ще не обрано джерело. У вимкнених джерелах тайтли не шукаються.
      </p>
      <ul className="hp-set__list">
        {list.map((s, i) => {
          const on = !p.off.includes(s.id);
          return (
            <li key={s.id} className="hp-set__item" data-off={!on || undefined}>
              <span className="hp-set__move">
                <Button
                  variant="ghost"
                  size="xs"
                  icon
                  title="Вище"
                  aria-label={`${s.name} вище`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <IconLeft className="hp-icon hp-set__up" />
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  icon
                  title="Нижче"
                  aria-label={`${s.name} нижче`}
                  disabled={i === list.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <IconRight className="hp-icon hp-set__up" />
                </Button>
              </span>
              <span className="hp-grow">
                <span className="hp-set__name">{s.name}</span>
                <span className="hp-xs hp-muted">
                  {' '}
                  {s.kinds.map((k) => KIND[k]).join(' · ')}
                  {s.mine ? ' · своє' : ''}
                </span>
              </span>
              <Switch
                label={`${s.name}: ${on ? 'увімкнено' : 'вимкнено'}`}
                checked={on}
                onChange={(v) => void toggle(s.id, v)}
              />
            </li>
          );
        })}
      </ul>

      <Header title="Лише посилання" count={LINK_SOURCES.length} />
      <p className="hp-xs hp-muted hp-set__hint">
        Сайти із захищеною читалкою: Hikka Plus лише знаходить тайтл і показує кнопку «Відкрити на …».
      </p>
      <ul className="hp-set__list">
        {LINK_SOURCES.map((s) => {
          const on = !p.off.includes(s.id);
          return (
            <li key={s.id} className="hp-set__item" data-off={!on || undefined}>
              <span className="hp-grow">
                <span className="hp-set__name">{s.name}</span>
                <span className="hp-xs hp-muted"> {s.kinds.map((k) => KIND[k]).join(' · ')}</span>
              </span>
              <Switch
                label={`${s.name}: ${on ? 'увімкнено' : 'вимкнено'}`}
                checked={on}
                onChange={(v) => void toggle(s.id, v)}
              />
            </li>
          );
        })}
      </ul>
      <CustomSources popup={mode === 'popup'} />
    </>
  );
}
