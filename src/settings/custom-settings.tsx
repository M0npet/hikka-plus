/*
 * Вікно налаштувань: свої джерела (src/core/custom.ts).
 *  - TemplateFields (вкладка «Плеєр») — шаблони плеєрів аніме для всіх тайтлів.
 *  - CustomSources (вкладка «Джерела») — сайти манґи/манхви/ранобе, описані селекторами: форма, «Перевірити», імпорт/копія JSON.
 *    Дозвіл на сайт (optional host permission) просимо першим ділом у кліку «Перевірити» / «Зберегти». У popup Firefox
 *    закриває вікно на запит дозволу — редактор лише у вкладці.
 */
import { browser } from '#imports';
import { useEffect, useState } from 'react';
import {
  cleanSource,
  cleanTemplate,
  initCustom,
  setCustom,
  siteOrigins,
  TEMPLATE_VARS,
  watchCustom,
  type AnimeTemplate,
  type CustomData,
  type CustomSourceDef,
} from '../core/custom';
import { setDirectFetch } from '../core/net';
import { makeCustomSource } from '../sources/custom';
import { chapterLabel } from '../sources/types';
import { IconExternal } from '../ui/icons';
import { Button, Field, Header, SwitchRow, Tabs } from '../ui/kit';

export function useCustom(): CustomData | null {
  const [d, setD] = useState<CustomData | null>(null);
  useEffect(() => {
    void initCustom().then(setD);
    return watchCustom((v) => setD({ ...v }));
  }, []);
  return d;
}

function Input(p: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  return (
    <input
      className="hp-input"
      value={p.value}
      onChange={(e) => p.onChange(e.target.value)}
      placeholder={p.placeholder}
      aria-label={p.label ?? p.placeholder}
      spellCheck={false}
      autoComplete="off"
    />
  );
}

/* ---------- Шаблони плеєрів аніме ---------- */

const EMPTY_TPL = { name: '', url: '', sub: false, open: false };

export function TemplateFields() {
  const d = useCustom();
  const [f, setF] = useState<typeof EMPTY_TPL & { id?: string }>(EMPTY_TPL);
  const [err, setErr] = useState('');
  if (!d) return null;

  const save = async () => {
    const t = cleanTemplate({ ...f, id: f.id });
    if (!t) return setErr('Потрібні назва й адреса https://… (змінні — у фігурних дужках).');
    await setCustom((x) => ({
      ...x,
      players: f.id ? x.players.map((p) => (p.id === f.id ? t : p)) : [...x.players, t],
    }));
    setF(EMPTY_TPL);
    setErr('');
  };
  const edit = (t: AnimeTemplate) => setF({ id: t.id, name: t.name, url: t.url, sub: !!t.sub, open: !!t.open });

  return (
    <>
      <Header title="Свої плеєри" count={d.players.length} />
      <p className="hp-xs hp-muted hp-set__hint">
        Сайт, який відкриває плеєр за адресою з номером MAL чи назвою, — для всіх аніме: з'явиться в «Озвучці» блоку
        «Перегляд». Змінні: {TEMPLATE_VARS.join(' ')}. Для одного аніме — кнопка «+ Свій плеєр» на його сторінці.
      </p>
      {d.players.length > 0 && (
        <ul className="hp-set__list">
          {d.players.map((t) => (
            <li key={t.id} className="hp-set__item">
              <span className="hp-grow hp-ellipsis">
                <span className="hp-set__name">{t.name}</span>
                <span className="hp-xs hp-muted"> {t.url}</span>
              </span>
              <Button variant="ghost" size="sm" onClick={() => edit(t)}>
                Змінити
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void setCustom((x) => ({ ...x, players: x.players.filter((p) => p.id !== t.id) }))}
              >
                Видалити
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="hp-set__fields">
        <Input value={f.name} onChange={(name) => setF({ ...f, name })} placeholder="Назва (сайт або команда)" />
        <Input
          value={f.url}
          onChange={(url) => setF({ ...f, url })}
          placeholder="https://site/embed/mal/{mal_id}/{ep}"
        />
        <SwitchRow label="Субтитри" checked={f.sub} onChange={(sub) => setF({ ...f, sub })} />
        <SwitchRow
          label="Відкривати в новій вкладці"
          hint="Якщо сайт не показується всередині сторінки Hikka"
          checked={f.open}
          onChange={(open) => setF({ ...f, open })}
        />
        {err && <p className="hp-small hp-set__error">{err}</p>}
        <div className="hp-set__actions">
          <Button size="sm" onClick={() => void save()}>
            {f.id ? 'Зберегти' : 'Додати плеєр'}
          </Button>
          {f.id && (
            <Button variant="ghost" size="sm" onClick={() => setF(EMPTY_TPL)}>
              Скасувати
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

/* ---------- Свої джерела читання ---------- */

type Form = Required<
  Omit<CustomSourceDef, 'itemTitle' | 'itemLink' | 'itemCover' | 'chapterLink' | 'chapterName' | 'pages' | 'text'>
> & {
  itemTitle: string;
  itemLink: string;
  itemCover: string;
  chapterLink: string;
  chapterName: string;
  pages: string;
  text: string;
};

const EMPTY_SRC: Form = {
  id: '',
  name: '',
  kind: 'manga',
  format: 'webtoon',
  site: '',
  search: '',
  item: '',
  itemTitle: '',
  itemLink: '',
  itemCover: '',
  chapter: '',
  chapterLink: '',
  chapterName: '',
  pages: '',
  text: '',
};

const toForm = (s: CustomSourceDef): Form =>
  ({
    ...EMPTY_SRC,
    ...Object.fromEntries(Object.entries(s).filter(([, v]) => v != null)),
  }) as Form;

/** Опис для копіювання/обміну — без id (у кожного свій). */
const shareJson = (s: CustomSourceDef) => JSON.stringify({ ...s, id: undefined }, null, 2);

/** Запити зі сторінки налаштувань — напряму (у неї є дозвіл на сайт), без background. */
let directSet = false;
function enableDirectFetch() {
  if (directSet) return;
  directSet = true;
  setDirectFetch(async (m) => {
    try {
      const r = await fetch(m.url, { credentials: 'omit' });
      return { ok: r.ok, status: r.status, body: await r.text(), retryAfter: r.headers.get('retry-after') };
    } catch (e) {
      return { ok: false, status: 0, body: '', error: String(e) };
    }
  });
}

async function askSite(site: string): Promise<boolean> {
  try {
    return await browser.permissions.request({ origins: siteOrigins(site) });
  } catch {
    return false;
  }
}

export function CustomSources({ popup }: { popup: boolean }) {
  const d = useCustom();
  const [f, setF] = useState<Form | null>(null);
  const [json, setJson] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testQ, setTestQ] = useState('');
  const [busy, setBusy] = useState(false);
  if (!d) return null;

  const set = (k: keyof Form) => (v: string) => setF((x) => (x ? { ...x, [k]: v } : x));

  const test = async (def: CustomSourceDef) => {
    // Першим ділом у кліку — дозвіл на сайт (жест користувача).
    if (!(await askSite(def.site)))
      return setMsg({ ok: false, text: 'Без дозволу на сайт Hikka Plus не може його читати.' });
    enableDirectFetch();
    setBusy(true);
    const lines: string[] = [];
    try {
      const src = makeCustomSource(def);
      const found = await src.search(testQ.trim() || 'a', def.kind);
      lines.push(
        `Пошук: ${found.length} — ${
          found
            .slice(0, 3)
            .map((t) => t.title)
            .join(' · ') || 'нічого'
        }`,
      );
      const first = found[0];
      if (first) {
        const chs = await src.getChapters(first.id);
        lines.push(
          `«${first.title}»: розділів ${chs.length}${chs.length ? ` (${chapterLabel(chs[0]!)} … ${chapterLabel(chs[chs.length - 1]!)})` : ''}`,
        );
        const last = chs[chs.length - 1];
        if (last) {
          const c = await src.getContent(last);
          lines.push(
            c.type === 'images'
              ? `Сторінок в останньому розділі: ${c.pages.length}`
              : `Текст розділу: ${c.html.replace(/<[^>]+>/g, '').length} символів`,
          );
        }
      }
      setMsg({ ok: !!first, text: lines.join('\n') });
    } catch (e) {
      lines.push(`Помилка: ${String((e as Error)?.message ?? e)}`);
      setMsg({ ok: false, text: lines.join('\n') });
    } finally {
      setBusy(false);
    }
  };

  const formDef = () => cleanSource(f);

  const save = async () => {
    const def = formDef();
    if (!def)
      return setMsg({
        ok: false,
        text: 'Заповніть назву, адресу сайту, пошук з {q} (на тому ж сайті), селектори результату й розділу та сторінки або текст.',
      });
    if (!(await askSite(def.site))) return setMsg({ ok: false, text: 'Без дозволу на сайт джерело не працюватиме.' });
    await setCustom((x) => ({
      ...x,
      sources: x.sources.some((s) => s.id === def.id)
        ? x.sources.map((s) => (s.id === def.id ? def : s))
        : [...x.sources, def],
    }));
    setF(null);
    setMsg({ ok: true, text: `«${def.name}» збережено — з'явиться в джерелах читалки.` });
  };

  const remove = async (s: CustomSourceDef) => {
    await setCustom((x) => ({ ...x, sources: x.sources.filter((y) => y.id !== s.id) }));
    if (!d.sources.some((y) => y.id !== s.id && y.site === s.site))
      void browser.permissions.remove({ origins: siteOrigins(s.site) }).catch(() => {});
  };

  const importJson = () => {
    try {
      const def = cleanSource({ ...JSON.parse(json), id: '' });
      if (!def) return setMsg({ ok: false, text: "У описі бракує обов'язкових полів." });
      setF(toForm(def));
      setJson('');
      setMsg({ ok: true, text: 'Опис вставлено — перевірте й збережіть.' });
    } catch {
      setMsg({ ok: false, text: 'Це не JSON.' });
    }
  };

  return (
    <>
      <Header title="Свої джерела" count={d.sources.length} />
      <p className="hp-xs hp-muted hp-set__hint">
        Сайт манґи, манхви чи ранобе, якого немає в списку: опишіть пошук, список розділів і сторінки CSS-селекторами.
        Поле — «селектор» (текст), «селектор@атрибут» або «@атрибут». Працює, якщо сайт віддає розділи й сторінки
        звичайним HTML; захищені читалки — ні. Опис можна скопіювати й поділитися.
      </p>
      {d.sources.length > 0 && (
        <ul className="hp-set__list">
          {d.sources.map((s) => (
            <li key={s.id} className="hp-set__item">
              <span className="hp-grow hp-ellipsis">
                <span className="hp-set__name">{s.name}</span>
                <span className="hp-xs hp-muted"> {new URL(s.site).host}</span>
              </span>
              {!popup && (
                <Button variant="ghost" size="sm" onClick={() => (setF(toForm(s)), setMsg(null))}>
                  Змінити
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                title="Скопіювати опис (JSON), щоб поділитися"
                onClick={() => void navigator.clipboard?.writeText(shareJson(s))}
              >
                Копіювати
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void remove(s)}>
                Видалити
              </Button>
            </li>
          ))}
        </ul>
      )}
      {popup ? (
        <div className="hp-set__actions">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void browser.runtime.openOptionsPage();
              window.close();
            }}
          >
            <IconExternal />
            Додати джерело — у вкладці
          </Button>
        </div>
      ) : !f ? (
        <div className="hp-set__fields">
          <div className="hp-set__actions">
            <Button size="sm" onClick={() => (setF({ ...EMPTY_SRC }), setMsg(null))}>
              Додати джерело
            </Button>
          </div>
          <textarea
            className="hp-input hp-textarea"
            value={json}
            onChange={(e) => setJson(e.target.value)}
            placeholder="…або вставте готовий опис (JSON), яким із вами поділилися"
            spellCheck={false}
          />
          {json.trim() && (
            <div className="hp-set__actions">
              <Button size="sm" onClick={importJson}>
                Вставити опис
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="hp-set__fields">
          <Field label="Назва">
            <Input value={f.name} onChange={set('name')} placeholder="Назва сайту" />
          </Field>
          <Field label="Що на сайті">
            <Tabs
              size="sm"
              value={f.format}
              options={[
                ['webtoon', 'Манхва (стрічка)'],
                ['manga', 'Манґа (сторінки)'],
                ['novel', 'Ранобе (текст)'],
              ]}
              onChange={(format) => setF({ ...f, format, kind: format === 'novel' ? 'novel' : 'manga' })}
            />
          </Field>
          <Field label="Адреса сайту">
            <Input value={f.site} onChange={set('site')} placeholder="https://example.com" />
          </Field>
          <Field label="Пошук" hint="Адреса сторінки результатів, замість запиту — {q}">
            <Input value={f.search} onChange={set('search')} placeholder="https://example.com/search?q={q}" />
          </Field>
          <Field
            label="Результат пошуку"
            hint="Селектор одного тайтлу у видачі; назва, посилання й обкладинка — поля відносно нього"
          >
            <Input value={f.item} onChange={set('item')} placeholder=".search-item" />
            <Input
              value={f.itemTitle}
              onChange={set('itemTitle')}
              placeholder="Назва: .title (порожньо — увесь текст)"
            />
            <Input
              value={f.itemLink}
              onChange={set('itemLink')}
              placeholder="Посилання: a@href (порожньо — перше посилання)"
            />
            <Input value={f.itemCover} onChange={set('itemCover')} placeholder="Обкладинка: img@src (необов'язково)" />
          </Field>
          <Field
            label="Розділ"
            hint="Селектор одного розділу на сторінці тайтлу; номер береться з назви («Розділ 12», «Том 2 Глава 5»)"
          >
            <Input value={f.chapter} onChange={set('chapter')} placeholder=".chapters a" />
            <Input
              value={f.chapterName}
              onChange={set('chapterName')}
              placeholder="Назва: .name (порожньо — увесь текст)"
            />
            <Input
              value={f.chapterLink}
              onChange={set('chapterLink')}
              placeholder="Посилання: @href (порожньо — сам елемент або перше посилання)"
            />
          </Field>
          {f.kind === 'novel' ? (
            <Field label="Текст розділу" hint="Селектор блоку з текстом на сторінці розділу">
              <Input value={f.text} onChange={set('text')} placeholder=".chapter-content" />
            </Field>
          ) : (
            <Field label="Сторінки розділу" hint="Картинки сторінок; без @ — data-src, потім src">
              <Input value={f.pages} onChange={set('pages')} placeholder=".reader img" />
            </Field>
          )}
          <Field label="Перевірка" hint="Пошук за цим запитом → розділи першого результату → останній розділ">
            <Input value={testQ} onChange={setTestQ} placeholder="Запит для перевірки, напр. соло" />
          </Field>
          {msg && (
            <p className={`hp-small ${msg.ok ? 'hp-set__msg' : 'hp-set__error'}`} style={{ whiteSpace: 'pre-line' }}>
              {msg.text}
            </p>
          )}
          <div className="hp-set__actions">
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                const def = formDef();
                if (!def)
                  return setMsg({
                    ok: false,
                    text: "Спершу заповніть обов'язкові поля (назва, сайт, пошук з {q}, результат, розділ, сторінки/текст).",
                  });
                void test(def);
              }}
            >
              {busy ? 'Перевіряю…' : 'Перевірити'}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void save()}>
              Зберегти
            </Button>
            <Button variant="ghost" size="sm" onClick={() => (setF(null), setMsg(null))}>
              Скасувати
            </Button>
          </div>
        </div>
      )}
      {!f && msg && <p className={`hp-small ${msg.ok ? 'hp-set__msg' : 'hp-set__error'}`}>{msg.text}</p>}
    </>
  );
}
