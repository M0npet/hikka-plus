/*
 * Плашки на картках аніме Hikka, як на Mikai: «▶ N нових» і «N серія через X дн.».
 *
 *  - «▶ N нових» = episodes_released − переглянуті, лише для тайтлів зі статусом «Дивлюсь». Дані — з кешу самої Hikka
 *    (міст entrypoints/hikka-bridge.ts → CARDS_EVENT): каталог і календар віддають запис того, хто зайшов, «Мої списки» —
 *    лише власний список. Жодного запиту до API.
 *  - «N серія через X дн.» — розклад Hikka (src/cards/schedule.ts, раз на 3 год). На постері її немає —
 *    переїхала у віконце картки (src/cards/popup.ts); лишилась у рядку таблиці «Мої списки».
 *
 * DOM Hikka не змінюємо: у картку додаємо лише свій елемент <hikka-plus-badges> зі своїм Shadow DOM
 * (без Preact — на сторінці бувають сотні карток), pointer-events: none — клік іде в картку.
 * Постер: div[data-slot="aspect-ratio"] > a[href^="/anime/"] — внизу зліва лише мітка «Нові» (справа вгорі — значок
 * статусу Hikka); точне число — у меню кнопки, що з'являється при наведенні (src/cards/poster-ui.ts).
 * Таблиця «Мої списки»: постер там крихітний — плашки з числом у рядок після назви.
 *
 * Манґа й ранобе (0.6.1): «▶ N нових розділів» = останній розділ на прив'язаному джерелі (src/cards/released.ts)
 * − прочитано в Hikka, лише статус «Читаю». Прочитане — з того самого кешу Hikka (поле `read`, список читання, `readGet`).
 *
 * Українські постери аніме, манґи й ранобе (src/cards/covers.ts): свій <hikka-plus-cover> одразу після картинки Hikka
 * в div[data-slot="aspect-ratio"] (значки Hikka далі в розмітці — поверх нього) — картки, таблиці, «Історія» й великий постер на сторінці тайтлу.
 */
import type { ContentScriptContext } from '#imports';
import { CARDS_EVENT, CARDS_REQ, type CardRow } from '../core/bridge';
import { onBodyMutations } from '../core/dom-watch';
import { FROST_TAG, posterFrostAttrs, RIME_TAG } from '../core/frost';
import { lensDefs, lensOn, onLensChange } from '../core/glass-style';
import { frostPosters, onFrostChange } from '../core/season';
import { coverSourceName, coversItem, dropBadCovers, wantAnimeCovers, type CoverKind, type CoverMap } from './covers';
import {
  BADGES_CSS,
  COVER_CSS,
  COVER_TAG,
  imageIcon,
  BADGES_TAG,
  installHoverStyle,
  moreIcon,
  togglePosterMenu,
} from './poster-ui';
import { cardsItem, DEFAULT_CARDS, setCardsPrefs, type CardsPrefs } from './prefs';
import { refreshReleased, releasedItem, type ReleasedMap } from './released';
import { createBookWatcher, forgetTried } from './prefetch';
import { getSchedule, type Schedule } from './schedule';
import { createPopup, POP_TAG } from './popup';
import { createTracker, TRACKER_TAG } from './tracker';
import { autoTrackDubs } from '../watch/dub-alerts';

const TAG = BADGES_TAG;
/** Сторінка тайтлу → ключ обкладинки (`<anime|manga|novel>:<slug>`) для великого постера (`#content-cover`). */
const pageCoverKey = () => {
  const m = /^\/(anime|manga|novel)\/([^/?#]+)\/?$/.exec(location.pathname);
  return m ? `${m[1]}:${m[2]}` : null;
};
/** Посилання на тайтл → ключ обкладинки. */
const coverKeyOf = (a: HTMLAnchorElement) => {
  const m = /^\/(anime|manga|novel)\/([^/?#]+)\/?$/.exec(a.getAttribute('href') ?? '');
  return m ? `${m[1]}:${m[2]}` : null;
};
/** Картинку постера вже підмінило інше розширення (не з hikka.io) — не чіпаємо. */
// Відносна адреса (сама Hikka, /_next/image…) або hikka.io чи його піддомен. Регулярка, а не new URL: перевіряємо
// кожен постер на кожному проході.
const HIKKA_SRC = /^(?:\/(?!\/)|(?:https?:)?\/\/(?:[^/?#]*\.)?hikka\.io(?:[/:?#]|$))/i;
const fromHikka = (img: HTMLImageElement) => {
  const src = img.getAttribute('src');
  return !src || HIKKA_SRC.test(src);
};
/** Мініатюри (віджет «Історія» у профілі, ~44 px) — той самий aspect-ratio, що й картки; плашки туди не лізуть. */
const MIN_POSTER = 90;

type Info = { released: number; total: number; status: string; watched: number; ws: string };

/** «1 нова», «2 нові», «5 нових». */
function newText(n: number): string {
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return `${n} нова`;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return `${n} нові`;
  return `${n} нових`;
}

/** «1 новий розділ», «2 нові розділи», «5 нових розділів». */
function newChaptersText(n: number): string {
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return `${n} новий розділ`;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return `${n} нові розділи`;
  return `${n} нових розділів`;
}

/** «через 3 дн.», «через 5 год», «через 20 хв». */
export function inText(sec: number): string {
  if (sec >= 86400) return `через ${Math.max(1, Math.round(sec / 86400))} дн.`;
  if (sec >= 3600) return `через ${Math.round(sec / 3600)} год`;
  return `через ${Math.max(1, Math.round(sec / 60))} хв`;
}

/** «1 нова серія», «2 нові серії», «5 нових серій» — для меню постера. */
function newEpisodesText(n: number): string {
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return `${n} нова серія`;
  if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return `${n} нові серії`;
  return `${n} нових серій`;
}

/** Плашка: `n` і `full` — лише в «нових» (мітка на постері, точний текст — у меню). */
type Badge = { cls: string; text: string; n?: number; full?: string };

function badgesFor(
  info: Info | undefined,
  next: [number, number] | undefined,
  prefs: CardsPrefs,
  now = Date.now() / 1000,
): Badge[] {
  const out: Badge[] = [];
  if (info && info.ws === 'watching' && info.watched >= 0 && info.released > info.watched) {
    const n = info.released - info.watched;
    out.push({ cls: 'new', text: `▶ ${newText(n)}`, n, full: newEpisodesText(n) });
  }
  if (prefs.next && next && next[1] > now && info?.ws !== 'dropped' && info?.ws !== 'completed')
    out.push({ cls: 'next', text: `${next[0]} серія ${inText(next[1] - now)}` });
  return out;
}

/** Плашка манґи/ранобе: Hikka знає прочитане й статус, розширення — скільки вийшло на джерелі. */
function bookBadgesFor(info: Info | undefined, released: number | undefined): Badge[] {
  if (!info || info.ws !== 'reading' || info.watched < 0 || !released || released <= info.watched) return [];
  const n = released - info.watched;
  return [{ cls: 'new', text: `▶ ${newChaptersText(n)}`, n, full: newChaptersText(n) }];
}

/** Ключ картки: аніме — slug (як у знімку мосту), манґа/ранобе — `<manga|novel>:<slug>`. */
const keyOf = (a: HTMLAnchorElement): { key: string; book: boolean } | null => {
  const m = /^\/(anime|manga|novel)\/([^/?#]+)\/?$/.exec(a.getAttribute('href') ?? '');
  if (!m) return null;
  return m[1] === 'anime' ? { key: m[2]!, book: false } : { key: `${m[1]}:${m[2]}`, book: true };
};

export function initCards(ctx: ContentScriptContext) {
  let prefs: CardsPrefs = DEFAULT_CARDS;
  const info = new Map<string, Info>();
  let schedule: Schedule = {};
  let released: ReleasedMap = {};
  let covers: CoverMap = {};
  /** Адреси, що не завантажились (мертве посилання джерела), — до перезавантаження сторінки не пробуємо. */
  const badCovers = new Set<string>();
  let scheduled = false;
  const popup = createPopup(() => ({ prefs, info, schedule, released }));
  ctx.onInvalidated(popup.dispose);
  const tracker = createTracker(() => ({ prefs, info, schedule, released }));
  ctx.onInvalidated(tracker.dispose);
  // Картки манґи/ранобе без плашки чи постера — автопідбір з картки, щойно вона біля екрана (src/cards/prefetch.ts).
  const books = createBookWatcher();
  ctx.onInvalidated(books.dispose);
  ctx.onInvalidated(installHoverStyle());
  // «Скло Apple» ↔ акрил: лінзу в хостах постерів додати чи прибрати (стан хоста враховує lensOn()).
  ctx.onInvalidated(onLensChange(() => schedule_()));

  // Ширина постерів — від ResizeObserver (браузер повідомляє сам, після розкладки), а не clientWidth на кожному
  // проході: читання розміру після змін DOM Hikka змушує браузер рахувати розкладку синхронно, і так для сотень карток
  // щопроходу (замір: ~18 мс на 25 проходів). Невідома ширина (картку щойно побачили) — поки «замала»: відповідь
  // прийде після розкладки й запустить прохід. Так і ще не розкладена картка (ширина 0: карусель, прихована вкладка)
  // отримає іній і мітку, щойно з'явиться.
  const widths = new WeakMap<Element, number>();
  const watched = new Set<Element>();
  const sizeWatch = new ResizeObserver((entries) => {
    let changed = false;
    for (const e of entries) {
      const w = e.contentRect.width;
      const was = widths.get(e.target);
      widths.set(e.target, w);
      if (was === undefined || was < MIN_POSTER !== w < MIN_POSTER) changed = true;
    }
    if (changed) schedule_(true);
  });
  ctx.onInvalidated(() => sizeWatch.disconnect());
  const tooSmall = (box: Element) => {
    const w = widths.get(box);
    if (w !== undefined) return w < MIN_POSTER;
    if (!watched.has(box)) {
      watched.add(box);
      sizeWatch.observe(box);
    }
    return true;
  };
  /** Картки, яких уже немає (SPA-перехід, перемальовка Hikka), — більше не стежимо. */
  const pruneWatched = () => {
    for (const b of watched)
      if (!b.isConnected) {
        sizeWatch.unobserve(b);
        watched.delete(b);
      }
  };

  /**
   * Постер картки: український постер (prefs.ua) і кнопка з меню при наведенні (prefs.btn) — в одному хості.
   * `news` — постер (div[data-slot=aspect-ratio]) → точний текст нового для меню (на постері лише мітка «Нові»).
   */
  const renderCovers = (news: Map<Element, string>) => {
    const seen = new Set<Element>();
    const lens = lensOn();
    if (prefs.ua || news.size || !prefs.btn) {
      const pageKey = pageCoverKey();
      const anime: string[] = [];
      // Без українських постерів і без нового на картках шукати є що лише на великому постері тайтлу — не перебираємо
      // сотні карток каталогу щопроходу.
      const boxes = document.querySelectorAll<HTMLElement>(
        prefs.ua || news.size ? '[data-slot="aspect-ratio"]' : '#content-cover [data-slot="aspect-ratio"]',
      );
      for (const box of boxes) {
        let key: string | null = null;
        let big = false;
        const a = box.querySelector<HTMLAnchorElement>(
          ':scope > a[href^="/anime/"], :scope > a[href^="/manga/"], :scope > a[href^="/novel/"]',
        );
        if (a) key = coverKeyOf(a);
        // Великий постер тайтлу — лише в `#content-cover`: у тій самій лівій колонці Hikka тримає «Відстеження»,
        // «Статті» й «Колекції» з таким самим aspect-ratio (аватарки, мініатюри колекцій), і постер ставав і на них.
        else if (pageKey && box.closest('#content-left-side #content-cover')) {
          key = pageKey;
          big = true;
        }
        if (!key) continue;
        const c = prefs.ua ? covers[key] : undefined;
        if (prefs.ua) {
          if (key.startsWith('anime:')) anime.push(key.slice(6));
          // Постера ще немає — передзавантажити (сторінку самого тайтлу веде title-state).
          if (!c && a && !big && !key.startsWith('anime:')) books.watch(a, { key, count: false, cover: true });
        }
        let src = c && (big ? (c.b ?? c.u) : c.u);
        if (src && badCovers.has(src)) src = undefined;
        const usable = !!(c && src);
        // Обрано оригінал (c.o) — картинку не малюємо (видно постер Hikka), лишаємо кнопку, щоб повернути український.
        const orig = usable && !!c!.o;
        const newsText = big ? undefined : news.get(box);
        // На великому постері кнопка є завжди, коли є що показати або кнопку на картках вимкнули — звідси її повертають.
        const showBtn = big ? usable || !prefs.btn : prefs.btn && (usable || !!newsText);
        const showImg = usable && !orig;
        if (!showImg && !showBtn) continue;
        const img = box.querySelector('img');
        if (!img || !fromHikka(img)) continue;
        // Одразу після самої картинки, у тому ж батьку: значки Hikka (статус «Дивлюсь», градієнт, оцінка) — далі в
        // посиланні картки й лишаються поверх. Після всього посилання постер накривав їх (розмітка hikka-next
        // poster-card.tsx: <a> > img, children, ContentStatus; перевірено 2026-12-16).
        const next = img.nextElementSibling;
        let host = next?.tagName === COVER_TAG.toUpperCase() ? (next as HTMLElement) : undefined;
        if (!host) {
          host = document.createElement(COVER_TAG);
          host.attachShadow({ mode: 'open' });
          img.after(host);
        }
        seen.add(host);
        const state = `${showImg ? src : '-'}|${orig ? 'o' : usable ? 'u' : 'n'}|${showBtn ? 1 : 0}|${newsText ?? ''}|${prefs.btn ? 1 : 0}|${lens ? 1 : 0}`;
        if (host.dataset.s === state) continue;
        host.dataset.s = state;
        const root = host.shadowRoot!;
        const style = document.createElement('style');
        style.textContent = COVER_CSS;
        const parts: Node[] = [style];
        // Кнопка й меню — скло з лінзою «Скла Apple»: фільтр має бути в цьому ж Shadow DOM (src/core/glass-style.ts).
        if (showBtn && lens) parts.push(lensDefs());
        if (showImg) {
          const pic = document.createElement('img');
          pic.alt = '';
          pic.decoding = 'async';
          pic.loading = 'lazy'; // картки поза екраном не вантажимо й не декодуємо
          pic.fetchPriority = 'low';
          pic.referrerPolicy = 'no-referrer'; // manga.in.ua: hotlink-захист
          const u = src!;
          pic.addEventListener('load', () => pic.classList.add('on'), { once: true });
          pic.addEventListener(
            'error',
            () => {
              badCovers.add(u);
              schedule_();
            },
            { once: true },
          );
          pic.src = u;
          parts.push(pic);
        }
        // Рамка наведення — лише на картках (на великому постері тайтлу вона зайва).
        if (!big) {
          const ring = document.createElement('i');
          ring.className = 'ring';
          parts.push(ring);
        }
        if (showBtn) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `ua${usable ? (orig ? ' off' : '') : ' bare'}${big ? ' big' : ''}`;
          if (!big) btn.tabIndex = -1; // сотні карток — не засмічуємо Tab; з клавіатури — кнопка на великому постері тайтлу
          if (usable) btn.append(imageIcon(), 'UA');
          else btn.append(moreIcon());
          const from = c && coverSourceName(c.s);
          const by = c?.a ? `${c.a}, ${from}` : from;
          btn.title = !usable
            ? newsText
              ? `Hikka Plus: ${newsText}`
              : 'Hikka Plus'
            : orig
              ? 'Показано оригінал Hikka — обрати постер'
              : `Український постер (${by}) — обрати постер`;
          btn.setAttribute('aria-label', btn.title);
          btn.setAttribute('aria-haspopup', 'menu');
          btn.setAttribute('aria-expanded', 'false');
          const [kind, ...rest] = key.split(':');
          const slug = rest.join(':');
          const stop = (e: Event) => {
            // Кнопка лежить поверх посилання картки — клік не має відкривати тайтл.
            e.preventDefault();
            e.stopPropagation();
          };
          btn.addEventListener('pointerdown', stop);
          btn.addEventListener('click', (e) => {
            stop(e);
            togglePosterMenu(root, btn, {
              kind: kind as CoverKind,
              slug,
              cover: usable ? (orig ? 'orig' : c!.s) : null,
              big,
              news: newsText,
              btnOn: prefs.btn,
              setBtn: (on) => void setCardsPrefs({ btn: on }),
            });
          });
          parts.push(btn);
        }
        root.replaceChildren(...parts);
      }
      // Аніме-картки, про які ще не питали Mikai, — одним пакетом.
      if (anime.length) wantAnimeCovers([...new Set(anime)], covers);
    }
    for (const h of document.querySelectorAll(COVER_TAG)) if (!seen.has(h)) h.remove();
  };

  /**
   * Іній на постерах (узимку, src/core/frost.ts): спершу лише читаємо, які постери досить великі (`readFrost`), потім
   * пишемо (`writeFrost`) — після постерів, щоб наш іній ліг поверх українського постера, але під значки Hikka.
   */
  type FrostJob = { img: HTMLImageElement; key: string };
  const readFrost = (): FrostJob[] | null => {
    if (!frostPosters()) return null;
    const pageKey = pageCoverKey();
    const out: FrostJob[] = [];
    for (const box of document.querySelectorAll<HTMLElement>('[data-slot="aspect-ratio"]')) {
      const a = box.querySelector<HTMLAnchorElement>(
        ':scope > a[href^="/anime/"], :scope > a[href^="/manga/"], :scope > a[href^="/novel/"]',
      );
      const key = a ? coverKeyOf(a) : pageKey && box.closest('#content-left-side #content-cover') ? pageKey : null;
      const img = key ? box.querySelector('img') : null;
      if (!img || !fromHikka(img)) continue;
      // Постер з інеєм цього ж тайтлу — без замірів (прохід по каталогу не читає розміри сотень карток щоразу).
      const had = img.parentElement!.querySelector<HTMLElement>(`:scope > ${FROST_TAG}`);
      // Таблиця «Мої списки» й мініатюри «Історії» — замалі: там іній був би просто плямою.
      if (had?.dataset.k !== key && (box.closest('td') || tooSmall(box))) continue;
      out.push({ img, key: key! });
    }
    return out;
  };
  const writeFrost = (jobs: FrostJob[] | null) => {
    const seen = new Set<Element>();
    for (const { img, key } of jobs ?? []) {
      const parent = img.parentElement!;
      let el = parent.querySelector<HTMLElement>(`:scope > ${FROST_TAG}`);
      if (!el) {
        el = document.createElement(FROST_TAG);
        el.setAttribute('aria-hidden', 'true');
        const next = img.nextElementSibling;
        (next?.tagName === COVER_TAG.toUpperCase() ? next : img).after(el);
      }
      seen.add(el);
      // Картку Hikka може перевикористати для іншого тайтлу — тоді й іній інший.
      if (el.dataset.k === key) continue;
      const v = posterFrostAttrs(key);
      el.dataset.k = key;
      el.dataset.v = v.v;
      el.dataset.m = v.m;
      el.dataset.d = v.d;
    }
    for (const el of document.querySelectorAll(FROST_TAG)) if (!seen.has(el)) el.remove();
  };
  ctx.onInvalidated(onFrostChange(() => schedule_()));
  ctx.onInvalidated(() => document.querySelectorAll(FROST_TAG).forEach((el) => el.remove()));

  const render = () => {
    scheduled = false;
    pruneWatched();
    const seen = new Set<Element>();
    const reading: string[] = [];
    // Спершу лише читаємо DOM (включно з розмірами), потім пишемо — щоб не перераховувати розкладку на кожній картці.
    type Job = { a: HTMLAnchorElement; box: Element; kind: 'poster' | 'inline'; list: Badge[] };
    const jobs: Job[] = [];
    const news = new Map<Element, string>();
    const pageKey = pageCoverKey();
    if (prefs.on || prefs.read) {
      for (const a of document.querySelectorAll<HTMLAnchorElement>(
        'a[href^="/anime/"], a[href^="/manga/"], a[href^="/novel/"]',
      )) {
        const k = keyOf(a);
        if (!k || (k.book ? !prefs.read : !prefs.on)) continue;
        const parent = a.parentElement;
        let box: Element | null = null;
        let kind: 'poster' | 'inline' = 'poster';
        if (parent?.matches('[data-slot="aspect-ratio"]')) {
          if (a.closest('td')) continue; // таблиця: постер 48 px — плашки біля назви
          box = parent;
        } else if (a.closest('td') && !a.querySelector('img')) {
          box = a.parentElement;
          kind = 'inline';
        }
        if (!box) continue;
        if (kind === 'poster' && tooSmall(box)) continue;
        const inf = info.get(k.key);
        if (k.book && inf?.ws === 'reading') {
          reading.push(k.key);
          // «Читаю», а скільки вийшло — ще не знаємо: передзавантажити (постер — разом, якщо його теж немає).
          if (!released[k.key] && k.key !== pageKey)
            books.watch(a, { key: k.key, count: true, cover: prefs.ua && !covers[k.key] });
        }
        // «через X дн.» — лише в рядку таблиці; на постері — у віконці картки (popup.ts).
        const list = k.book
          ? bookBadgesFor(inf, released[k.key] ? released[k.key]!.n + (released[k.key]!.p ?? 0) : undefined)
          : badgesFor(inf, kind === 'inline' ? schedule[k.key] : undefined, prefs);
        if (!list.length) continue; // зайвий host приберемо нижче
        if (kind === 'poster') {
          const full = list.find((b) => b.full)?.full;
          if (full) news.set(box, full);
        }
        jobs.push({ a, box, kind, list });
      }
    }
    // Постери пишуть у DOM — лише після того, як прочитали розміри карток (clientWidth після запису змушує браузер
    // перерахувати розкладку: замір 2026-11-25 — 5,5 мс замість 0,05 мс на прохід каталогу).
    const frost = readFrost();
    renderCovers(news);
    writeFrost(frost);
    if (jobs.length) {
      for (const { a, box, kind, list } of jobs) {
        let host = [...box.children].find((c) => c.tagName === TAG.toUpperCase()) as HTMLElement | undefined;
        if (!host) {
          host = document.createElement(TAG);
          host.attachShadow({ mode: 'open' });
          if (kind === 'inline') a.after(host);
          else box.append(host);
        }
        seen.add(host);
        // На постері — лише мітка «Нові» (точне число — у меню кнопки); у таблиці — плашки з числом.
        const shown = kind === 'poster' ? list.filter((b) => b.n) : list;
        const key = `${kind}|${shown.map((b) => `${b.cls}:${b.text}`).join('|')}|${lensOn() ? 1 : 0}`;
        if (host.dataset.key === key) continue;
        host.dataset.key = key;
        host.dataset.kind = kind;
        const n = shown.find((b) => b.n)?.n;
        if (n) host.dataset.n = String(n);
        else delete host.dataset.n;
        const root = host.shadowRoot!;
        root.replaceChildren();
        const style = document.createElement('style');
        style.textContent = BADGES_CSS;
        root.append(style);
        // Скляна мітка на постері — з лінзою «Скла Apple» (фільтр має бути в цьому ж Shadow DOM).
        if (kind === 'poster' && lensOn()) root.append(lensDefs());
        for (const b of shown) {
          const el = document.createElement('span');
          if (kind === 'poster') {
            const span = (className: string, textContent = '') =>
              Object.assign(document.createElement('span'), { className, textContent });
            el.className = 'wrap';
            el.title = b.full ?? 'Є нове';
            // Видно камінець; число — лише при наведенні на постер, повний текст — для читачів екрана.
            const tag = span('tag');
            tag.append(span('dot'), span('num', `+${b.n}`), span('sr', b.full ?? 'Нові'));
            tag.querySelector('.num')!.setAttribute('aria-hidden', 'true');
            el.append(span('wave'), tag);
          } else {
            el.className = `b ${b.cls}`;
            el.textContent = b.text;
          }
          root.append(el);
        }
      }
    }
    for (const h of document.querySelectorAll(TAG)) if (!seen.has(h)) h.remove();
    popup.schedule();
    tracker.schedule();
    // Видимі тайтли «Читаю» з прив'язкою — перевірити, чи не вийшло нового (не частіше ніж раз на 3 год на тайтл).
    if (reading.length) void refreshReleased([...new Set(reading)]);
  };
  // Hikka міняє DOM часто (таймери, коментарі, плеєр поруч) — перебираємо картки не частіше ніж раз на 250 мс
  // (0.6.0, було на кожному кадрі зі змінами). Плашки вимкнені й на сторінці їх немає — нічого не робимо.
  // `soon` — відповідь ResizeObserver: картки щойно розклались, малюємо одразу, без 250 мс.
  const schedule_ = (soon = false) => {
    if (scheduled) return;
    if (
      !prefs.on &&
      !prefs.read &&
      !prefs.ua &&
      !prefs.pop &&
      !prefs.trk &&
      !frostPosters() &&
      !document.querySelector(`${TAG}, ${COVER_TAG}, ${POP_TAG}, ${TRACKER_TAG}, ${FROST_TAG}`)
    )
      return;
    scheduled = true;
    window.setTimeout(render, soon ? 0 : 250);
  };

  // Уже передані в autoTrackDubs на цій сторінці — не писати сховище на кожен знімок.
  const autoSeen = new Set<string>();
  const onCards = (e: Event) => {
    const raw = (e as CustomEvent<unknown>).detail;
    if (typeof raw !== 'string') return;
    try {
      for (const r of JSON.parse(raw) as CardRow[]) {
        if (!Array.isArray(r) || typeof r[0] !== 'string') continue;
        const prev = info.get(r[0]);
        info.set(r[0], {
          released: r[1] >= 0 ? r[1] : (prev?.released ?? -1),
          total: r[2],
          status: r[3],
          // Запис у списку з іншого запиту (віджет, інша сторінка) не губимо, якщо в цьому знімку його немає.
          watched: r[4] >= 0 ? r[4] : (prev?.watched ?? -1),
          ws: r[5] || prev?.ws || '',
        });
      }
    } catch {
      return;
    }
    // Свої тайтли «Дивлюсь» — під нагляд нових серій в озвучках, навіть не відкриті з розширенням (dub-alerts.ts).
    const watching = [...info].filter(([k, v]) => v.ws === 'watching' && !k.includes(':')).map(([k]) => k);
    if (watching.some((k) => !autoSeen.has(k))) {
      for (const k of watching) autoSeen.add(k);
      void autoTrackDubs(watching);
    }
    schedule_();
  };
  document.addEventListener(CARDS_EVENT, onCards);
  ctx.onInvalidated(() => document.removeEventListener(CARDS_EVENT, onCards));

  const refreshSchedule = () =>
    void getSchedule().then((m) => {
      schedule = m;
      schedule_();
    });
  const ask = () => document.dispatchEvent(new CustomEvent(CARDS_REQ));

  void cardsItem.getValue().then((p) => {
    prefs = { ...DEFAULT_CARDS, ...p };
    if (prefs.on || prefs.pop || prefs.trk) refreshSchedule();
    schedule_();
  });
  ctx.onInvalidated(
    cardsItem.watch((p) => {
      prefs = { ...DEFAULT_CARDS, ...p };
      if (prefs.on || prefs.pop || prefs.trk) refreshSchedule();
      schedule_();
    }),
  );

  void releasedItem.getValue().then((m) => {
    released = m;
    schedule_();
  });
  ctx.onInvalidated(
    releasedItem.watch((m) => {
      released = m ?? {};
      schedule_();
    }),
  );

  void coversItem.getValue().then((m) => {
    const r = dropBadCovers(m);
    if (r.bad.length) void forgetTried(r.bad);
    covers = r.m;
    schedule_();
  });
  ctx.onInvalidated(
    coversItem.watch((m) => {
      covers = m ?? {};
      schedule_();
    }),
  );

  // Свої вставки (<hikka-plus-badges>/<hikka-plus-cover>/іній) не будять перебір знову — інакше кожна вставка постера
  // запускала ще один прохід по всіх картках і навантажувала процесор.
  // Лише текстові вузли (таймери, «N хв тому», лічильники) теж не будять: картка з'являється елементом, а дані плашок
  // беруться з мосту, не з тексту. Замір 2026-11-27 (160 карток, тикер 1/с): +1,7 мс/с на повний перебір щосекунди.
  const OURS = new Set([TAG, COVER_TAG, POP_TAG, TRACKER_TAG, FROST_TAG, RIME_TAG].map((t) => t.toUpperCase()));
  const ours = (n: Node) => n.nodeType !== 1 || OURS.has((n as Element).tagName);
  const off = onBodyMutations((recs) => {
    // Віконце картки з'являється/зникає — свій блок одразу (за 16 мс), не чекаючи 250 мс перебору карток.
    if (prefs.pop) popup.schedule();
    if (prefs.trk) tracker.schedule();
    for (const r of recs) {
      for (const n of r.addedNodes) if (!ours(n)) return schedule_();
      for (const n of r.removedNodes) if (!ours(n)) return schedule_();
    }
  });
  ctx.onInvalidated(() => {
    off();
    for (const h of document.querySelectorAll(`${TAG}, ${COVER_TAG}`)) h.remove();
  });
  // Міст з'являється не одразу; «через X» оновлюємо раз на хвилину, розклад — коли застаріє.
  ask();
  ctx.setTimeout(ask, 1500);
  // Вкладка у фоні — не оновлюємо (нікому не видно); повернулися — одразу, якщо минула хвилина.
  let tickAt = Date.now();
  const tick = () => {
    if (document.hidden || (!prefs.on && !prefs.pop && !prefs.trk)) return;
    tickAt = Date.now();
    refreshSchedule();
    schedule_();
  };
  ctx.setInterval(tick, 60_000);
  ctx.addEventListener(document, 'visibilitychange', () => !document.hidden && Date.now() - tickAt >= 60_000 && tick());
}
