# Сторінка Hikka Plus на addons.mozilla.org

Тексти для форми AMO (Developer Hub → Hikka Plus → «Edit Product Page»). Мова за замовчуванням
береться з маніфесту: до 0.6.0 включно — English (en-US), **з 0.6.1 — українська** (`default_locale: "uk"`,
`public/_locales/`), тож після завантаження 0.6.1 основний текст — український, англійський — переклад.

**Розмітка опису — Markdown** (`**жирний**`, списки); HTML-теги (`<b>`) AMO тепер виводить як текст.

| Поле | Значення |
|---|---|
| Name | Hikka Plus |
| Add-on URL (slug) | `hikka-plus` |
| Categories (Firefox) | Photos, Music & Videos; Other |
| Categories (Android) | Other |
| Tags | AMO дає вибрати лише з готового списку — взяти, що підходить (якщо нічого — пропустити) |
| Homepage | https://github.com/M0npet/hikka-plus |
| Support site | https://github.com/M0npet/hikka-plus/issues |
| Support email | — (не вказувати; контакт — GitHub Issues) |
| License | MIT |
| Privacy policy | вставити текст `PRIVACY.md` (обидві мови) — або лишити порожнім: з 04.08.2025 AMO не вимагає хостити політику в себе, посилання є в описі й у вікні налаштувань |
| This add-on requires payment… | ні |

---

## Українська (uk) — мова за замовчуванням з 0.6.1

**Summary** (≤ 250 символів):

> Плеєр аніме та читалка манґи й ранобе прямо на сторінках hikka.io: українські озвучки й переклади, прогрес і синхронізація зі списком Hikka. Неофіційне розширення.

**Description:**

```
Hikka Plus додає на сторінки тайтлів hikka.io те, чого там бракує: перегляд і читання — без переходу на інші сайти. Усе вбудовано в саму сторінку й оформлено в стилі Hikka (тема, кольори й заокруглення беруться з вашої теми).

**Аніме — блок «Перегляд»**
• Плеєри українських озвучок прямо на сторінці аніме (дані — з Mikai та AnimeON, плеєри Ashdi, Moon, Fenix).
• Сітка серій із позначками переглянутого, перемикання команд озвучки, «Ширше» на всю ширину сторінки і «На весь екран».
• Опенінг і ендинг видно на смужці під плеєром (мітки самого плеєра, інакше приблизні з AniSkip), кнопка «Пропустити» (або пропуск сам).
• На картках аніме в каталозі, календарі та «Моїх списках» — плашки «▶ N нових» (для «Дивлюсь») і «N серія через X дн.».
• «Вимкнути світло» — затемнити все навколо плеєра.
• Серія зараховується з початку ендингу; за бажанням лічильник у вашому списку Hikka оновлюється сам.
• Підсвітка навколо плеєра з кольорів кадру (як Ambilight) — вимикається, прозорість і яскравість регулюються.
• Експериментально: підсвітка телевізора Philips Ambilight, WLED, Philips Hue, Razer Chroma від відео (вимкнено за замовчуванням).

**Манґа, манхва, ранобе — блок «Розділи» і читалка**
• Розділи з українських сайтів: Zenko, manga.in.ua, Бака, Honey Manga, UAManga, DGManga, Animesvit, Смаколики, Runi, NovelHub, FanVers, Wattpad (лише українською).
• Перемикач джерел і команд перекладу, автопідбір тайтлу, ручна прив'язка.
• Читалка поверх сторінки: стрічка для манхви, посторінково (і справа наліво), налаштування шрифту й теми для ранобе; адреса розділу — в посиланні.
• Підсвітка в читалці манґи й манхви: кольори сторінки м'яко розходяться по фону (вимикається, прозорість і яскравість — у налаштуваннях).
• Прогрес «прочитано N з M», «Продовжити» з місця, де зупинились.
• На картках манґи й ранобе — плашки «▶ N нових розділів» (для «Читаю», якщо тайтл прив'язано до джерела).

**Синхронізація**
• Вхід через Hikka (OAuth, за вашою згодою — Firefox спитає при вході): прочитані розділи й переглянуті серії оновлюють ваш список Hikka.
• Прогрес і налаштування — між вашими пристроями через синхронізацію браузера. Власного сервера в розширення немає.

**Важливо**
• Hikka Plus — неофіційне розширення, не пов'язане з командою Hikka.
• Вміст показується з сайтів-джерел так, як вони його віддають; захист сайтів не обходиться — такі сайти лише посиланням. Плеєри — це iframe їхніх власників (можуть показувати свою рекламу).
• Не заважає Hikka Features і Hikka Forge.

Політика приватності: https://github.com/M0npet/hikka-plus/blob/main/PRIVACY.md
Код: https://github.com/M0npet/hikka-plus
Помилки й пропозиції: https://github.com/M0npet/hikka-plus/issues
```

**Developer comments** (необов'язково):

```
Знайшли помилку або джерело, якого бракує? Напишіть у GitHub Issues — з назвою тайтлу та посиланням на Hikka.
```

---

## English (en-US) — переклад (до 0.6.0 — мова за замовчуванням)

**Summary:**

> Watch anime and read manga and light novels right on hikka.io title pages: Ukrainian dubs and translations, progress tracking and sync with your Hikka list. Unofficial extension.

**Description:**

```
Hikka Plus brings watching and reading into the title pages of hikka.io, the Ukrainian anime and manga tracker — no need to jump between sites. Everything is embedded into the page itself and follows your Hikka theme.

**Anime — "Watch" block**
• Ukrainian-dub players right on the anime page (episode data from Mikai and AnimeON; Ashdi, Moon and Fenix players).
• Episode grid with watched marks, dub team switching, "Wider" layout and full screen.
• Opening and ending shown on a bar under the player (the player's own marks, otherwise approximate ones from AniSkip), "Skip" button (or auto-skip).
• Badges on anime cards in the catalogue, calendar and "My lists": "▶ N new" (for "Watching") and "Episode N in X days".
• "Lights off" — dim everything around the player.
• An episode counts as watched from the start of the ending; optionally your Hikka list is updated automatically.
• Ambient glow around the player from the video frame — can be turned off, opacity and brightness adjustable.
• Experimental: Philips Ambilight TV, WLED, Philips Hue and Razer Chroma lighting from the video (off by default).

**Manga, manhwa, light novels — "Chapters" block and reader**
• Chapters from Ukrainian sites: Zenko, manga.in.ua, Baka, Honey Manga, UAManga, DGManga, Animesvit, Smakolyky, Runi, NovelHub, FanVers, Wattpad (Ukrainian only).
• Source and translation team switcher, automatic title matching, manual linking.
• Overlay reader: vertical strip for manhwa, paged mode (incl. right-to-left), font and theme settings for novels; the chapter is kept in the page URL.
• Reader glow for manga and manhwa: the page's colours softly spread over the background (can be turned off; opacity and brightness are adjustable).
• "Read N of M" progress, "Continue" from where you stopped.
• Badges on manga and novel cards: "▶ N new chapters" (for "Reading" titles linked to a source).

**Sync**
• Sign in with Hikka (OAuth, with your consent — Firefox asks when you sign in): read chapters and watched episodes update your Hikka list.
• Progress and settings sync across your devices via browser sync. The extension has no server of its own.

**Please note**
• Hikka Plus is unofficial and not affiliated with the Hikka team.
• Content is shown from the source sites as they serve it; site protections are not bypassed — such sites are offered as links only. Players are their owners' iframes and may show their own ads.
• Works alongside Hikka Features and Hikka Forge.

The interface is in Ukrainian.

Privacy policy: https://github.com/M0npet/hikka-plus/blob/main/PRIVACY.md
Source code: https://github.com/M0npet/hikka-plus
Bugs and suggestions: https://github.com/M0npet/hikka-plus/issues
```

---

## Скріншоти

1280×800 (PNG), 9 кадрів (MK 2026-11-29, Firefox, живий hikka.io; 16:9 → 16:10 — обрізка країв або чорні смуги згори/знизу; ніки інших користувачів у «Відстежується» розмиті). Файли — `amo-NN-*.png`, Claude надіслав у чат 2026-11-29. Підпис — у полі під кожним скріншотом.

| # | Файл | Що на кадрі | Підпис |
|---|---|---|---|
| 1 | amo-01-player.png | Сторінка аніме, блок «Перегляд» між «Опис» і «Головні персонажі», український постер | Плеєр з українською озвучкою прямо на сторінці аніме |
| 2 | amo-02-player-wide.png | «Ширше», панелі поверх відео, «Пропустити опенінг» | Режим «Ширше»: серія, озвучка й плеєр — поверх відео |
| 3 | amo-03-player-glow-settings.png | Fenix, підсвітка, мітки OP/ED на полосі, меню налаштувань | Підсвітка навколо плеєра, мітки опенінгу й ендингу |
| 4 | amo-04-manga-chapters.png | Сторінка манґи: блок «Розділи», джерела, прогрес, Hikka | Розділи з українських сайтів, прогрес і синхронізація з Hikka |
| 5 | amo-05-reader-manga-glow.png | Читалка манґи, розворот, підсвітка | Читалка поверх сайту з підсвіткою сторінок |
| 6 | amo-06-reader-manhwa-settings.png | Стрічка манхви з налаштуваннями | Стрічка для манхви: зони кліку, ширина, яскравість |
| 7 | amo-07-reader-novel-settings.png | Ранобе з налаштуваннями тексту | Читалка ранобе: тема, шрифт, розмір і ширина тексту |
| 8 | amo-08-list-badges.png | «Мій список», плашки «▶ N нових», «UA»-постери | Нові серії й українські постери на картках |
| 9 | amo-09-popup-settings.png | Вікно по іконці розширення: плеєр, плашки, «Нові серії в озвучках» | Налаштування й нові серії в озвучках — по кліку на іконку |
