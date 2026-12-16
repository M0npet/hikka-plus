/*
 * Налаштування й список «Нові серії» (dub-alerts.ts): вкладка «Плеєр» і верх вікна по іконці, коли є нові.
 * Загальний фільтр «озвучки / субтитри», список тайтлів з командами, «Не сповіщати» (і повернути вимкнені).
 * Дозвіл notifications просимо по кліку першим у обробнику; у popup Firefox закриває вікно на запит дозволу → там «у вкладці».
 */
import { browser } from '#imports';
import { useEffect, useState } from 'react';
import { everyLabel } from '../core/check-every';
import { EveryField } from '../ui/every-field';
import { Button, Field, Header, SwitchRow, Tabs } from '../ui/kit';
import { IconClose } from '../ui/icons';
import {
  DEFAULT_DUB_PREFS,
  MAX_TRACK,
  dubEvery,
  dubCheckItem,
  dubNew,
  dubOffItem,
  dubPrefsItem,
  dubsItem,
  getDubPrefs,
  setDubOff,
  shownTeams,
  type DubKind,
  type DubPrefs,
  type DubCheckRequest,
  type DubCheckResult,
  type DubMap,
} from './dub-alerts';
import { getChapPrefs } from '../features/chapter-alerts';
import { PLAYER_NAMES } from './types';

function useDubs(): DubMap {
  const [v, setV] = useState<DubMap>({});
  useEffect(() => {
    void dubsItem.getValue().then(setV);
    return dubsItem.watch((x) => setV(x ?? {}));
  }, []);
  return v;
}

function useDubPrefs(): [DubPrefs, (p: Partial<DubPrefs>) => void] {
  const [v, setV] = useState<DubPrefs>(DEFAULT_DUB_PREFS);
  useEffect(() => {
    void getDubPrefs().then(setV);
    return dubPrefsItem.watch((x) => setV({ ...DEFAULT_DUB_PREFS, ...x }));
  }, []);
  return [v, (p) => void getDubPrefs().then((x) => dubPrefsItem.setValue({ ...x, ...p }))];
}

export const NOTES = { permissions: ['notifications'] } as Parameters<typeof browser.permissions.request>[0];

export function useNotesPerm(): [boolean, () => void] {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const check = () => void browser.permissions.contains(NOTES).then(setOk, () => setOk(false));
    check();
    browser.permissions.onAdded?.addListener(check);
    browser.permissions.onRemoved?.addListener(check);
    return () => {
      browser.permissions.onAdded?.removeListener(check);
      browser.permissions.onRemoved?.removeListener(check);
    };
  }, []);
  return [ok, () => void browser.permissions.contains(NOTES).then(setOk)];
}

/** Відкрити налаштування у вкладці (з popup: дозвіл на сповіщення там не спитати — Firefox закриває popup). */
export const openTab = (section = 'player') => {
  void browser.tabs.create({ url: `${browser.runtime.getURL('/options.html')}#${section}` });
  window.close();
};

export function ago(ms: number) {
  if (!ms) return 'ще не перевіряли';
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return 'щойно';
  if (min < 60) return `${min} хв тому`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} год тому` : `${Math.round(h / 24)} дн. тому`;
}

/** Список тайтлів: спершу з новими серіями. onlyNew — лише вони (верх вікна по іконці). */
function DubList({ dubs, kind, onlyNew }: { dubs: DubMap; kind?: DubKind; onlyNew?: boolean }) {
  const rows = Object.entries(dubs)
    .filter(([, t]) => !onlyNew || dubNew(t, kind) > 0)
    .sort(([, a], [, b]) => dubNew(b, kind) - dubNew(a, kind) || b.at - a.at);
  if (!rows.length) return null;
  return (
    <ul className="hp-set__list">
      {rows.map(([slug, t]) => {
        const k = dubNew(t, kind);
        const teams = shownTeams(t, kind);
        return (
          <li key={slug} className="hp-set__item hp-dub" data-new={k > 0 || undefined}>
            <a
              className="hp-grow hp-dub__link"
              href={`https://hikka.io/anime/${encodeURIComponent(slug)}`}
              target="_blank"
              rel="noreferrer noopener"
              title="Відкрити тайтл на Hikka"
            >
              <span className="hp-set__name hp-dub__name">{t.name || slug}</span>
              <span className="hp-xs hp-muted hp-dub__meta">
                {teams.length && teams.some(([, x]) => x.n >= 0)
                  ? teams.map(([, x]) => `${x.tn} · ${Math.max(0, x.n)} сер.`).join(' / ') + (t.auto ? ' · авто' : '')
                  : 'зі списку «Дивлюсь» · ще не перевірено'}
                {t.pl ? ` · лише ${t.pl.map((x) => PLAYER_NAMES[x]).join(', ')}` : ''}
              </span>
            </a>
            {k > 0 && <span className="hp-dub__new">+{k}</span>}
            {!onlyNew && (
              <Button
                variant="ghost"
                size="xs"
                icon
                title="Не сповіщати про цей тайтл"
                aria-label={`Не сповіщати: ${t.name}`}
                onClick={() => void setDubOff(slug, true)}
              >
                <IconClose />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Верх вікна по іконці: нові серії, якщо є. */
export function DubPopupNews() {
  const dubs = useDubs();
  const [p] = useDubPrefs();
  if (!p.on || !Object.values(dubs).some((t) => dubNew(t) > 0)) return null;
  return (
    <div className="hp-dub-news">
      <Header title="Нові серії в озвучках" />
      <DubList dubs={dubs} kind={p.kind} onlyNew />
    </div>
  );
}

/** Вимкнені тайтли («Не сповіщати») — щоб їх можна було повернути. Назв не зберігаємо: показуємо slug. */
function OffList() {
  const [off, setOff] = useState<string[]>([]);
  useEffect(() => {
    void dubOffItem.getValue().then(setOff);
    return dubOffItem.watch((v) => setOff(v ?? []));
  }, []);
  if (!off.length) return null;
  return (
    <details className="hp-dub-off">
      <summary className="hp-xs hp-muted">Не сповіщати: {off.length}</summary>
      <ul className="hp-set__list">
        {off.map((slug) => (
          <li key={slug} className="hp-set__item">
            <span className="hp-grow hp-xs">{slug}</span>
            <Button size="xs" variant="ghost" onClick={() => void setDubOff(slug, false)}>
              Повернути
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function DubFields({ mode }: { mode: 'popup' | 'page' }) {
  const [p, setP] = useDubPrefs();
  const dubs = useDubs();
  const [notesOk, recheck] = useNotesPerm();
  const [last, setLast] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    void dubCheckItem.getValue().then(setLast);
    return dubCheckItem.watch((v) => setLast(v ?? 0));
  }, []);
  const count = Object.keys(dubs).length;
  const every = dubEvery(p);

  const setNotify = async (on: boolean) => {
    if (!on) {
      setP({ notify: false });
      // Дозвіл спільний з «Нові розділи» (src/features/chapter-settings.tsx) — забираємо, лише коли там теж вимкнено.
      if (!(await getChapPrefs()).notify) void browser.permissions.remove(NOTES).then(recheck, recheck);
      return;
    }
    if (mode === 'popup' && !notesOk) return openTab();
    // Запит дозволу — першим у обробнику кліку (інакше браузер не покаже вікно).
    const ok = notesOk || (await browser.permissions.request(NOTES).catch(() => false));
    recheck();
    if (ok) setP({ notify: true });
  };

  const checkNow = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = (await browser.runtime.sendMessage({
        type: 'hp-dubs',
        op: 'check',
      } satisfies DubCheckRequest)) as DubCheckResult;
      setMsg(r.error ?? (r.found ? `Нові серії: ${r.found} тайтл.` : 'Нових серій немає'));
    } catch {
      setMsg('Не вдалося перевірити');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SwitchRow
        label="Нові серії в озвучках"
        hint={`Раз на ${everyLabel(every)} перевіряє тайтли, які ви дивитесь (до ${MAX_TRACK}): чи вийшла нова серія в обраних командах. Які команди й плеєри — дзвіночок у плеєрі на сторінці аніме`}
        checked={p.on}
        onChange={(on) => setP({ on })}
      />
      {p.on && (
        <>
          <Field label="Які серії" hint="Для всіх тайтлів: лише озвучки, лише субтитри чи все">
            <Tabs
              value={p.kind ?? 'all'}
              options={[
                ['all', 'Усе'],
                ['dub', 'Озвучки'],
                ['sub', 'Субтитри'],
              ]}
              onChange={(kind) => setP({ kind: kind as DubKind })}
              label="Які серії"
            />
          </Field>
          <EveryField
            value={every}
            onChange={(v) => setP({ every: v })}
            hint="Частіше — швидше дізнаєтесь про нову серію"
          />
          <SwitchRow
            label="У сповіщеннях Hikka"
            hint="Нові серії — першими у списку «Сповіщення» на hikka.io (дзвіночок угорі)"
            checked={p.hikka !== false}
            onChange={(hikka) => setP({ hikka })}
          />
          <SwitchRow
            label="Число на іконці"
            hint="Скільки нових серій ще не бачили"
            checked={p.badge}
            onChange={(badge) => setP({ badge })}
          />
          <SwitchRow
            label="Сповіщення браузера"
            hint={
              mode === 'popup' && !notesOk
                ? 'Дозвіл на сповіщення — у вкладці налаштувань'
                : 'Браузер спитає дозвіл на сповіщення'
            }
            checked={p.notify && notesOk}
            onChange={(v) => void setNotify(v)}
          />
          <div className="hp-dub-box">
            <div className="hp-set__actions hp-dub-box__top">
              <span className="hp-xs hp-muted hp-grow">
                Стежимо: {count} · перевірено {ago(last)}
              </span>
              <Button size="sm" variant="secondary" disabled={busy || !count} onClick={() => void checkNow()}>
                {busy ? 'Перевіряю…' : 'Перевірити зараз'}
              </Button>
            </div>
            {msg && <p className="hp-xs hp-muted hp-set__msg">{msg}</p>}
            {count ? (
              <DubList dubs={dubs} kind={p.kind} />
            ) : (
              <p className="hp-xs hp-muted hp-set__msg">
                Подивіться серію в плеєрі на сторінці аніме — тайтл з'явиться тут.
              </p>
            )}
            <OffList />
          </div>
        </>
      )}
    </>
  );
}
