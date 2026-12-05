/*
 * Нові серії в озвучках (dub-alerts.ts) — пунктами у виспадному списку «Сповіщення» самої Hikka, у її стилі:
 * постер зі значком, назва, «Вийшла N серія в озвучці …», час. Свій хост `hikka-plus-dub-notes` першим у прокрутці
 * списку (на телефоні — у шторці знизу); DOM Hikka не змінюємо, клік — SPA-перехід на тайтл, відкриття тайтлу
 * позначає серії побаченими (`noteDubSeen`). Значок на постері — лого команди з Mikai; записам без постера чи лого
 * дописуємо їх тут (`fillArt`), фон — лого під час перевірки.
 * Розмітку списку перевірено за hikka-next (features/notifications) 2026-12-05: меню — Base UI
 * `[data-slot=dropdown-menu-content]` (шапка «Сповіщення», роздільник, прокрутка), шторка —
 * `[data-slot=drawer-content]` (`drawer-header` з прихованим заголовком «Сповіщення», далі прокрутка).
 */
import { useEffect, useState } from 'react';
import { navigate } from '../cards/popup';
import { IconMic } from '../ui/icons';
import { getJson } from '../core/net';
import { fetchHikkaAnime } from './hikka-anime';
import {
  dubNew,
  dubsItem,
  getDubPrefs,
  dubPrefsItem,
  mikaiTeam,
  setDubArt,
  type DubMap,
  type DubPrefs,
  type MikaiPlayerLite,
} from './dub-alerts';

/** Прокрутка списку сповіщень Hikka: у меню (комп'ютер) і в шторці (телефон). */
export const NOTES_ANCHORS = [
  { selector: '[data-slot="dropdown-menu-content"] > [data-slot="dropdown-menu-separator"] + div', append: 'first' },
  { selector: '[data-slot="drawer-content"] > [data-slot="drawer-header"] + div', append: 'first' },
] as const;

const TITLE = 'Сповіщення';

/** Відкрито саме список сповіщень (інші меню Hikka мають ті самі data-slot). */
function notesOpen(): boolean {
  const menu = document.querySelector('[data-slot="dropdown-menu-content"]');
  if (menu?.firstElementChild?.textContent?.trim().startsWith(TITLE)) return true;
  const title = document.querySelector('[data-slot="drawer-content"] [data-slot="drawer-title"]');
  return title?.textContent?.trim() === TITLE;
}

// Знімок для shouldMount (синхронний): чи є що показати.
let snap: { dubs: DubMap; prefs: DubPrefs } | null = null;
const hasNews = () =>
  !!snap && snap.prefs.on && snap.prefs.hikka !== false && Object.values(snap.dubs).some((t) => dubNew(t) > 0);

/** Content script: стежити за даними; onChange — перевірити монтування. Повертає відписку. */
export function watchDubNotes(onChange: () => void): () => void {
  const load = async () => {
    snap = { dubs: await dubsItem.getValue(), prefs: await getDubPrefs() };
    onChange();
  };
  void load();
  const a = dubsItem.watch(() => void load());
  const b = dubPrefsItem.watch(() => void load());
  return () => {
    a();
    b();
  };
}

export const shouldMountDubNotes = () => hasNews() && notesOpen();

/** «5 хв тому», «10 год тому», «вчора», «3 дн. тому» — як підписи часу в сповіщеннях Hikka. */
export function noteAgo(ms: number, now = Date.now()): string {
  const min = Math.floor((now - ms) / 60_000);
  if (min < 1) return 'щойно';
  if (min < 60) return `${min} хв тому`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} год тому`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'вчора' : `${d} дн. тому`;
}

/** Закрити меню Hikka після переходу — як це робить її власний пункт. */
function closeMenu() {
  const el = document.querySelector('[data-slot="dropdown-menu-content"]') ?? document.activeElement;
  el?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

// Тайтли, яким уже пробували дописати постер/лого на цій сторінці, — щоб не питати знову при кожному відкритті меню.
const tried = new Set<string>();

/** Постер (Hikka) і лого команди (Mikai) для записів, що стежаться ще з 0.8.3 і раніше, — один раз, лише показаних. */
async function fillArt(slug: string, team: string, need: { img: boolean; logo: boolean }) {
  if (tried.has(slug)) return;
  tried.add(slug);
  const [img, logo] = await Promise.all([
    need.img
      ? fetchHikkaAnime(slug).then(
          (a) => a.image ?? undefined,
          () => undefined,
        )
      : undefined,
    need.logo
      ? getJson<{ result?: MikaiPlayerLite }>(
          `https://api.mikai.me/public/v1/anime/hikka:${encodeURIComponent(slug)}/player`,
        ).then(
          (r) => mikaiTeam(r.result, team).logo,
          () => undefined,
        )
      : undefined,
  ]);
  if (img || logo) await setDubArt(slug, { img, logo });
}

export function DubNotes() {
  const [dubs, setDubs] = useState<DubMap>(snap?.dubs ?? {});
  useEffect(() => {
    void dubsItem.getValue().then(setDubs);
    return dubsItem.watch((v) => setDubs(v ?? {}));
  }, []);
  const rows = Object.entries(dubs)
    .filter(([, t]) => dubNew(t) > 0)
    .sort(([, a], [, b]) => b.nu - a.nu);
  const missing = rows
    .filter(([, t]) => !t.img || !t.logo)
    .map(([slug, t]) => `${slug}\n${t.team}\n${t.img ? 1 : 0}${t.logo ? 1 : 0}`)
    .join('|');
  useEffect(() => {
    for (const row of missing ? missing.split('|') : []) {
      const [slug, team, flags] = row.split('\n') as [string, string, string];
      void fillArt(slug, team, { img: flags[0] === '0', logo: flags[1] === '0' });
    }
  }, [missing]);
  if (!rows.length) return null;
  return (
    <div className="hp-dnotes" role="group" aria-label="Нові серії в озвучках">
      <div className="hp-dnotes__label">Нові серії в озвучках · Hikka Plus</div>
      {rows.map(([slug, t]) => {
        const k = dubNew(t);
        const path = `/anime/${encodeURIComponent(slug)}`;
        return (
          <a
            key={slug}
            className="hp-dnotes__item"
            href={path}
            onClick={(e) => {
              if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return; // нова вкладка — як звичайне посилання
              e.preventDefault();
              closeMenu();
              navigate(path, true);
            }}
          >
            <span className="hp-dnotes__pic">
              {t.img ? (
                <img src={t.img} alt="" referrerPolicy="no-referrer" loading="lazy" />
              ) : (
                <span className="hp-dnotes__ph">
                  <IconMic />
                </span>
              )}
              {t.img && (
                <span className={t.logo ? 'hp-dnotes__badge hp-dnotes__badge--logo' : 'hp-dnotes__badge'}>
                  {t.logo ? <img src={t.logo} alt={t.tn} title={t.tn} loading="lazy" /> : <IconMic />}
                </span>
              )}
            </span>
            <span className="hp-dnotes__text">
              <span className="hp-dnotes__title">{t.name}</span>
              <span className="hp-dnotes__desc">
                {k > 1 ? (
                  <>
                    Вийшли серії{' '}
                    <b>
                      {t.seen + 1}–{t.n}
                    </b>
                  </>
                ) : (
                  <>
                    Вийшла <b>{t.n}</b> серія
                  </>
                )}{' '}
                в озвучці {t.tn}
              </span>
              <span className="hp-dnotes__time">{noteAgo(t.nu)}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}
