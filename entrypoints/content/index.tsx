import './style.css';
import { browser, defineContentScript, injectScript } from '#imports';
import { Mounter, mountFloating, mountOverlay } from '@/src/core/mount';
import { WhatsNewToast } from '@/src/ui/whats-new';
import { WipeToast } from '@/src/ui/data-wipe';
import { checkSiteWipe } from '@/src/core/data-wipe';
import { onBodyMutations } from '@/src/core/dom-watch';
import { parseAnimePage, parseTitlePage } from '@/src/core/page';
import { AnimeWatch, animePageStore } from '@/src/watch/watch-root';
import { getWatchPrefs, vocSide, watchWatchPrefs } from '@/src/watch/watch-store';
import { VocBlock } from '@/src/voc/voc-block';
import { DubNotes, dubNoteCount, shouldMountDubNotes, watchDubNotes } from '@/src/watch/dub-notes';
import { watchHikkaBell } from '@/src/ui/hikka-bell';
import { NOTES_ANCHORS } from '@/src/ui/hikka-notes';
import {
  CHAP_NOTES_ANCHORS,
  ChapNotes,
  chapNoteCount,
  shouldMountChapNotes,
  watchChapNotes,
} from '@/src/features/chapter-notes';
import { ChaptersBlock } from '@/src/features/chapters-block';
import { ReadButton } from '@/src/features/read-button';
import { Reader } from '@/src/features/reader/reader';
import { initReaderUrl } from '@/src/features/reader-url';
import { loadTitle, readerStore, resetTitle } from '@/src/features/title-state';
import { AUTH_PATH } from '@/src/core/hikka-auth';
import { finishHikkaLogin } from '@/src/features/hikka-sync';
import { initSourcePrefs, watchSourcePrefs } from '@/src/core/source-prefs';
import { initCustom, watchCustom } from '@/src/core/custom';
import { setCustomSources } from '@/src/sources/registry';
import { trackSiteTheme } from '@/src/core/site-theme';
import { getSettings, watchSettings } from '@/src/core/store';
import { initCards } from '@/src/cards/cards';
import { listenTitleLang } from '@/src/core/title-lang';
import { watchSeason } from '@/src/core/season';
import { watchGlass } from '@/src/core/glass-style';

export default defineContentScript({
  matches: ['https://hikka.io/*'],
  cssInjectionMode: 'ui',
  runAt: 'document_idle',

  async main(ctx) {
    console.info('[Hikka Plus] content script запущено', browser.runtime.getManifest().version);
    // Мова назв користувача Hikka — з кешу сторінки через міст (слухаємо до того, як міст запуститься).
    listenTitleLang();
    // Сезонне оформлення (сніжинки/сакура в налаштуваннях Hikka) — теж з кешу сторінки через міст.
    ctx.onInvalidated(watchSeason(true));
    ctx.onInvalidated(watchGlass());
    // Міст у контекст сторінки: після запису в список Hikka оновлює її власний кеш (лічильник зліва).
    void injectScript('/hikka-bridge.js', { keepInDom: true }).catch(() => {});
    // Повернення з підтвердження входу на Hikka.
    if (location.pathname === AUTH_PATH) {
      await finishHikkaLogin();
      return;
    }
    // Тема й акцент Hikka — щоб вікно налаштувань розширення виглядало так само.
    trackSiteTheme((fn) => ctx.onInvalidated(fn));
    // Плашки «▶ N нових» / «N серія через X дн.» на картках аніме (каталог, списки, календар).
    initCards(ctx);
    // Увімкнені джерела та їх порядок (вікно налаштувань розширення).
    await initSourcePrefs();
    // Свої джерела користувача (вікно налаштувань) — до першого завантаження тайтлу.
    setCustomSources((await initCustom()).sources);
    // Читалку можна вимкнути у вікні налаштувань — тоді ні кнопки, ні блоку, ні запитів до джерел.
    let readerOn = (await getSettings()).enabled;
    let vocOnSide = vocSide(await getWatchPrefs());
    // Стан тайтлу береться з поточного шляху. Перевіряємо його ідемпотентно: після мутацій DOM (спільний
    // спостерігач, src/core/dom-watch.ts) і на popstate — див. нижче.
    let lastPath: string | null = null;
    const syncPage = (): boolean => {
      if (location.pathname === lastPath) return false;
      lastPath = location.pathname;
      animePageStore.set(parseAnimePage()?.slug ?? null);
      const page = readerOn ? parseTitlePage() : null;
      if (page) void loadTitle(page);
      else resetTitle();
      return true;
    };

    const mounter = new Mounter(ctx, [
      {
        name: 'hikka-plus-read-button',
        shouldMount: () => readerOn && !!parseTitlePage(),
        anchors: [
          // Ліва колонка: під кнопкою «Додати у список».
          { selector: '#content-left-side > div:first-child', append: 'last' },
          { selector: '#content-left-side', append: 'first' },
        ],
        render: () => <ReadButton />,
      },
      {
        name: 'hikka-plus-chapters',
        shouldMount: () => readerOn && !!parseTitlePage(),
        anchors: [
          // Центральна колонка: одразу після опису.
          { selector: '#content-description', append: 'after' },
          { selector: '#content-center', append: 'first' },
        ],
        render: () => <ChaptersBlock />,
      },
      {
        // Плеєр аніме: між «Опис» і «Головні персонажі».
        name: 'hikka-plus-watch',
        shouldMount: () => !!parseAnimePage(),
        anchors: [
          { selector: '#content-description', append: 'after' },
          { selector: '#content-characters', append: 'before' },
          { selector: '#content-center', append: 'first' },
        ],
        render: () => <AnimeWatch />,
      },
      {
        // «Українською» (хто озвучив / субтитрував, VOC-ALL), за замовчуванням: права колонка, над «Посилання» Hikka
        // (наш блок зроблено в їхньому стилі). На вузькому екрані права колонка йде після центральної.
        name: 'hikka-plus-voc-side',
        shouldMount: () => vocOnSide && !!parseAnimePage(),
        anchors: [
          { selector: '#content-links', append: 'before' },
          { selector: '#content-right-side', append: 'last' },
        ],
        render: () => <VocBlock />,
      },
      {
        // Те саме під плеєром (WatchPrefs.vocAt = 'player'); без плеєра — перед персонажами.
        name: 'hikka-plus-voc',
        shouldMount: () => !vocOnSide && !!parseAnimePage(),
        anchors: [
          { selector: 'hikka-plus-watch', append: 'after' },
          { selector: '#content-characters', append: 'before' },
          { selector: '#content-center', append: 'last' },
        ],
        render: () => <VocBlock />,
      },
      {
        // Нові серії в озвучках — пунктами у виспадному списку «Сповіщення» Hikka (src/watch/dub-notes.tsx).
        name: 'hikka-plus-dub-notes',
        shouldMount: shouldMountDubNotes,
        anchors: [...NOTES_ANCHORS],
        render: () => <DubNotes />,
      },
      {
        // Нові розділи — там само, під серіями (src/features/chapter-notes.tsx). Монтування асинхронне, тому чекаємо
        // на хост серій (його поява — мутація body → нова перевірка): інакше порядок двох хостів випадковий.
        name: 'hikka-plus-chap-notes',
        shouldMount: () =>
          shouldMountChapNotes() && (!shouldMountDubNotes() || !!document.querySelector('hikka-plus-dub-notes')),
        anchors: [...CHAP_NOTES_ANCHORS],
        render: () => <ChapNotes />,
      },
    ]);

    initReaderUrl((cb) => {
      ctx.addEventListener(window, 'popstate', cb);
      ctx.addEventListener(window, 'hashchange', cb);
    });
    syncPage();
    mounter.start();
    // Число на дзвіночку Hikka = її непрочитані + наші пункти в «Сповіщеннях» (src/ui/hikka-bell.ts).
    const [bell, offBell] = watchHikkaBell(() => dubNoteCount() + chapNoteCount());
    ctx.onInvalidated(offBell);
    const onNotes = () => {
      mounter.schedule();
      bell();
    };
    ctx.onInvalidated(watchDubNotes(onNotes));
    ctx.onInvalidated(watchChapNotes(onNotes));
    // «Що нового» після оновлення — плашка внизу праворуч, доки не закриють (src/ui/whats-new.tsx).
    // Плюс попередження, якщо браузер стирає дані hikka.io при закритті (src/core/data-wipe.ts) — у тій самій колонці.
    void checkSiteWipe();
    void mountFloating(
      ctx,
      'hikka-plus-news',
      <div className="hp-toasts">
        <WipeToast />
        <WhatsNewToast />
      </div>,
    );
    const onNav = () => {
      if (syncPage()) mounter.schedule();
    };
    // Перехід у SPA Hikka завжди міняє DOM — адресу звіряємо на мутаціях (рядкове порівняння, дешево), «назад/вперед» — popstate.
    // Без таймера 500 мс і без wxt:locationchange (він сам опитує адресу щосекунди): три
    // способи робили одне й те саме, вкладка hikka.io прокидалась тричі на секунду без потреби.
    ctx.addEventListener(window, 'popstate', onNav);
    ctx.onInvalidated(onBodyMutations(onNav, { text: true }));

    // Джерела ввімкнули/вимкнули чи переставили у вікні налаштувань — перезавантажити блок тайтлу
    // (якщо читалка відкрита, зміни підхопляться при наступному переході).
    const unPrefs = watchSourcePrefs(() => {
      if (readerStore.get()) return;
      resetTitle();
      lastPath = null;
      syncPage();
    });
    ctx.onInvalidated(unPrefs);
    // Свої джерела додали/змінили — так само перезавантажити блок тайтлу.
    ctx.onInvalidated(
      watchCustom((d) => {
        setCustomSources(d.sources);
        if (readerStore.get()) return;
        resetTitle();
        lastPath = null;
        syncPage();
      }),
    );
    ctx.onInvalidated(
      watchWatchPrefs((p) => {
        if (vocSide(p) === vocOnSide) return;
        vocOnSide = vocSide(p);
        mounter.schedule();
      }),
    );
    ctx.onInvalidated(
      watchSettings((s) => {
        if (s.enabled === readerOn) return;
        readerOn = s.enabled;
        if (!readerOn && readerStore.get()) readerStore.set(null);
        resetTitle();
        lastPath = null;
        syncPage();
        mounter.schedule();
      }),
    );

    // Читалка — оверлей, відкривається на запит із кнопки/блоку.
    let removeReader: (() => void) | null = null;
    let opening = false;
    const syncReader = async () => {
      const req = readerStore.get();
      if (req && !removeReader && !opening) {
        opening = true;
        removeReader = await mountOverlay(ctx, <Reader />);
        opening = false;
        if (!readerStore.get()) syncReader();
      } else if (!req && removeReader) {
        removeReader();
        removeReader = null;
      }
    };
    const unsub = readerStore.subscribe(() => void syncReader());
    ctx.onInvalidated(() => {
      unsub();
      removeReader?.();
    });
  },
});
