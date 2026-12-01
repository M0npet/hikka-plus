/*
 * Свій плеєр тайтлу (MK 2026-11-29): кнопка «+ Свій плеєр» у шапці «Перегляд» → панель зі списком своїх плеєрів цього аніме
 * і формою: назва, посилання на серії (по одному в рядку / «N посилання» / один шаблон з {ep}), субтитри, «у новій вкладці».
 * Пости Telegram — завжди «Відкрити в Telegram» (віджет t.me повні серії не грає).
 */
import { useEffect, useState } from 'react';
import { newId, titlePlayersItem, type AnimeTemplate, type TitlePlayer } from '../core/custom';
import { customData, initCustom, watchCustom } from '../core/custom';
import { Button, SwitchRow, btn } from '../ui/kit';
import { parseLines } from './custom-players';

/** Свої плеєри цього тайтлу (локальне сховище) — живо. */
export function useTitlePlayers(slug: string): TitlePlayer[] {
  const [all, setAll] = useState<Record<string, TitlePlayer[]>>({});
  useEffect(() => {
    void titlePlayersItem.getValue().then(setAll);
    return titlePlayersItem.watch((v) => setAll(v ?? {}));
  }, []);
  return all[slug] ?? [];
}

/** Шаблони сайтів (вікно налаштувань → «Плеєр») — живо. */
export function useTemplates(): AnimeTemplate[] {
  const [list, setList] = useState<AnimeTemplate[]>(customData().players);
  useEffect(() => {
    void initCustom().then((d) => setList(d.players));
    return watchCustom((d) => setList(d.players));
  }, []);
  return list;
}

async function savePlayers(slug: string, fn: (l: TitlePlayer[]) => TitlePlayer[]) {
  const all = { ...(await titlePlayersItem.getValue()) };
  const next = fn(all[slug] ?? []);
  if (next.length) all[slug] = next;
  else delete all[slug];
  await titlePlayersItem.setValue(all);
}

export function AddPlayerButton(p: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={btn('ghost', 'sm')}
      aria-expanded={p.open}
      onClick={p.onToggle}
      title="Додати свій плеєр для цього аніме"
    >
      {p.open ? 'Закрити' : '+ Свій плеєр'}
    </button>
  );
}

export function TitlePlayersPanel({ slug, onClose }: { slug: string; onClose: () => void }) {
  const list = useTitlePlayers(slug);
  const [edit, setEdit] = useState<TitlePlayer | null>(null);
  const [name, setName] = useState('');
  const [lines, setLines] = useState('');
  const [sub, setSub] = useState(false);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');

  const parsed = parseLines(lines);
  const count = parsed.eps.size + (parsed.template || parsed.whole ? 1 : 0);

  const reset = (t: TitlePlayer | null) => {
    setEdit(t);
    setName(t?.name ?? '');
    setLines(t?.lines ?? '');
    setSub(!!t?.sub);
    setOpen(!!t?.open);
    setErr('');
  };

  const save = async () => {
    if (!name.trim()) return setErr('Вкажіть назву (напр. команду озвучки).');
    if (!count) return setErr('Немає жодного посилання https://… на серію.');
    const t: TitlePlayer = {
      id: edit?.id ?? newId('t'),
      name: name.trim().slice(0, 60),
      lines: lines.trim().slice(0, 20_000),
      sub: sub || undefined,
      open: open || undefined,
    };
    await savePlayers(slug, (l) => (edit ? l.map((x) => (x.id === edit.id ? t : x)) : [...l, t]));
    reset(null);
  };

  return (
    <div className="hp-card hp-custom">
      {list.length > 0 && (
        <ul className="hp-custom__list">
          {list.map((t) => (
            <li key={t.id} className="hp-custom__item">
              <span className="hp-grow hp-ellipsis">
                {t.name}
                <span className="hp-xs hp-muted"> · {t.sub ? 'субтитри' : 'озвучка'}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => reset(t)}>
                Змінити
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void savePlayers(slug, (l) => l.filter((x) => x.id !== t.id))}
              >
                Видалити
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="hp-custom__form">
        <input
          className="hp-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Назва (команда озвучки)"
          maxLength={60}
        />
        <textarea
          className="hp-input hp-textarea"
          value={lines}
          onChange={(e) => setLines(e.target.value)}
          spellCheck={false}
          placeholder={
            'Посилання на серії — по одному в рядку:\nhttps://site/player/1\nhttps://site/player/2\n\nабо з номером: «12 https://…»\nабо один шаблон: https://site/embed/{ep}\nабо одне посилання на канал / чат / гілку Telegram,\nде серії йдуть підряд: https://t.me/канал'
          }
        />
        <p className="hp-xs hp-muted">
          {count
            ? `Серій: ${parsed.whole ? 'усі — в Telegram' : parsed.template ? 'за шаблоном' : parsed.eps.size}. `
            : ''}
          Посилання на Ashdi, Moon чи Fenix працюють як звичайні плеєри (позиція, мітки, підсвітка); інші сайти — як є,
          серії відмічайте глазком у сітці. Пости Telegram відкриваються в Telegram.
        </p>
        <SwitchRow label="Субтитри" checked={sub} onChange={setSub} />
        <SwitchRow
          label="Відкривати в новій вкладці"
          hint="Якщо сайт не показується всередині сторінки"
          checked={open}
          onChange={setOpen}
        />
        {err && <p className="hp-small hp-custom__err">{err}</p>}
        <div className="hp-custom__actions">
          <Button size="sm" onClick={() => void save()}>
            {edit ? 'Зберегти' : 'Додати'}
          </Button>
          {edit && (
            <Button variant="ghost" size="sm" onClick={() => reset(null)}>
              Скасувати
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onClose}>
            Закрити
          </Button>
        </div>
      </div>
    </div>
  );
}
