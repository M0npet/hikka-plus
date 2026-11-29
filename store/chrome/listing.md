# Hikka Plus у Chrome Web Store

Тексти й відповіді для Developer Dashboard (chrome.google.com/webstore/devconsole). Оновлено 2026-11-29 під 0.7.1 (свої джерела, «Що нового»)
(перша версія — 2026-11-24, 17d9194). Порядок публікації — «Кроки» внизу.

## Пакет
- **Брати `hikka-plus-<версія>-chrome.zip` із GitHub-релізу** (Releases → v0.7.1 → Assets; тег v0.7.0 стоїть на 167081c — без «Що нового», тож у CWS іде 0.7.1), а не локальну збірку:
  у релізі вшитий клієнт Hikka (`WXT_HIKKA_CLIENT_*` із секретів CI), без нього вхід у Hikka не працює.
  Магазин підписує пакет сам; `.crx` не потрібен.
- Перевірено 2026-11-29 (zip 0.6.1 — 227 КБ, 0.7.0 — локальна збірка): MV3, `default_locale: uk` + `en`, іконки 16/32/48/128 у пакеті,
  немає `eval`/`new Function`, немає віддаленого JS і `.map`. Короткий опис (summary) магазин бере з маніфесту
  (`extDescription`, ≤ 132 символи): uk «Плеєр аніме та читалка манґи й ранобе прямо на сторінках тайтлів hikka.io.
  Неофіційне розширення.», en «Anime player and manga & light-novel reader built right into hikka.io title pages.
  Unofficial extension.»
- Відмінність Chrome від Firefox: фонова перевірка «Нові розділи» в Chrome пропускає Баку (сервіс-воркеру бракує
  DOMParser, `NEEDS_DOM`) — на сторінці тайтлу Бака працює як завжди.

## Вкладка Store listing

| Поле | Значення |
|---|---|
| Мова за замовчуванням | Українська (маніфест `default_locale: uk`); у «Add language» — English (тексти нижче) |
| Категорія | **Entertainment** |
| Store icon 128×128 | `public/icon/128.png` |
| Small promo tile 440×280 | `store/chrome/promo-440x280.png` |
| Marquee 1400×560 | не потрібен |
| Screenshots 1280×800 (до 5) | `store/amo/screenshots/`: **amo-01-player**, **amo-02-player-wide**, **amo-04-manga-chapters**, **amo-05-reader-manga-glow**, **amo-08-list-badges** (підписів у CWS немає) |
| Official URL | — |
| Homepage URL | https://github.com/M0npet/hikka-plus |
| Support URL | https://github.com/M0npet/hikka-plus/issues |
| Mature content | Ні |

### Detailed description — uk (простий текст: CWS не розуміє ні HTML, ні Markdown)

```
Hikka Plus додає на сторінки тайтлів hikka.io перегляд і читання — без переходу на інші сайти. Усе вбудовано в саму сторінку й оформлено в стилі Hikka (тема, кольори й заокруглення беруться з вашої теми).

АНІМЕ — БЛОК «ПЕРЕГЛЯД»
• Плеєри українських озвучок прямо на сторінці аніме (дані — з Mikai та AnimeON, плеєри Ashdi, Moon, Fenix).
• Сітка серій із позначками переглянутого й типами серій (філери), перемикання команд озвучки.
• «Ширше» на всю ширину сторінки, «Розмір плеєра» — на всю ширину вікна або на всю висоту екрана, «На весь екран».
• Опенінг і ендинг на смужці самого плеєра (його мітки, інакше приблизні з AniSkip), кнопка «Пропустити» або пропуск сам.
• «Наступна серія» поверх плеєра наприкінці серії; на останній — наступний сезон або «Далі з «Дивлюсь»».
• «Вимкнути світло» та підсвітка навколо плеєра з кольорів кадру (вимикається, прозорість і яскравість регулюються).
• Серія зараховується з початку ендингу; за бажанням лічильник у вашому списку Hikka оновлюється сам.
• «Нові серії в озвучках»: число на іконці (і за бажанням сповіщення), коли ваша команда випустила нову серію.
• Свій плеєр: посилання на серії з будь-якого сайту для конкретного аніме або шаблон сайту для всіх; канал чи гілка Telegram — кнопкою «Дивитись у Telegram».
• Експериментально: підсвітка Philips Ambilight TV, WLED, Philips Hue, Razer Chroma від відео (вимкнено за замовчуванням).

МАНҐА, МАНХВА, РАНОБЕ — БЛОК «РОЗДІЛИ» І ЧИТАЛКА
• Розділи з українських сайтів: Zenko, manga.in.ua, Бака, Honey Manga, UAManga, DGManga, Animesvit, Смаколики, Runi, NovelHub, FanVers, Wattpad (лише українською).
• Перемикач джерел і команд перекладу, автопідбір тайтлу, ручна прив'язка.
• Читалка поверх сторінки: стрічка для манхви, посторінково (і справа наліво), шрифт і тема для ранобе; адреса розділу — в посиланні; підсвітка сторінок манґи.
• Прогрес «прочитано N з M», «Продовжити» з місця, де зупинились; «Нові розділи» — число на іконці, коли вийшов новий розділ.
• Свої джерела: сайт, якого немає в списку, можна описати CSS-селекторами (пошук, розділи, сторінки) — і читати його в читалці; описом можна поділитися.

КАТАЛОГ І СПИСКИ HIKKA
• Плашки на картках: «▶ N нових» серій і розділів, «N серія через X дн.».
• Українські постери на картках і сторінці тайтлу (кнопка «UA» — повернути оригінал Hikka).

СИНХРОНІЗАЦІЯ
• Вхід через Hikka (OAuth): прочитані розділи й переглянуті серії оновлюють ваш список Hikka.
• Прогрес і налаштування — між вашими пристроями через синхронізацію браузера. Власного сервера в розширення немає, розробнику нічого не надсилається.

ВАЖЛИВО
• Hikka Plus — неофіційне розширення, не пов'язане з командою Hikka.
• Вміст показується з сайтів-джерел так, як вони його віддають; захист сайтів не обходиться — такі сайти лише посиланням. Плеєри — iframe їхніх власників (можуть показувати свою рекламу).
• Не заважає Hikka Features і Hikka Forge.

Політика приватності: https://github.com/M0npet/hikka-plus/blob/main/PRIVACY.md
Код: https://github.com/M0npet/hikka-plus
Помилки й пропозиції: https://github.com/M0npet/hikka-plus/issues
```

### Detailed description — English

```
Hikka Plus brings watching and reading into the title pages of hikka.io, the Ukrainian anime and manga tracker — no need to jump between sites. Everything is embedded into the page itself and follows your Hikka theme.

ANIME — "WATCH" BLOCK
• Ukrainian-dub players right on the anime page (episode data from Mikai and AnimeON; Ashdi, Moon and Fenix players).
• Episode grid with watched marks and episode types (fillers), dub team switching.
• "Wider" layout, player size up to the full window width or full screen height, full screen.
• Opening and ending marked on the player's own progress bar (the player's marks, otherwise approximate ones from AniSkip), "Skip" button or auto-skip.
• "Next episode" over the player at the end of an episode; on the last one — the next season or "Next from Watching".
• "Lights off" and an ambient glow around the player from the video frame (can be turned off; opacity and brightness adjustable).
• An episode counts as watched from the start of the ending; optionally your Hikka list is updated automatically.
• "New dub episodes": a count on the toolbar icon (and optional notifications) when your dub team releases a new episode.
• Your own player: episode links from any site for a specific anime, or a site template for all; a Telegram channel or thread opens with a "Watch in Telegram" button.
• Experimental: Philips Ambilight TV, WLED, Philips Hue and Razer Chroma lighting from the video (off by default).

MANGA, MANHWA, LIGHT NOVELS — "CHAPTERS" BLOCK AND READER
• Chapters from Ukrainian sites: Zenko, manga.in.ua, Baka, Honey Manga, UAManga, DGManga, Animesvit, Smakolyky, Runi, NovelHub, FanVers, Wattpad (Ukrainian only).
• Source and translation team switcher, automatic title matching, manual linking.
• Overlay reader: vertical strip for manhwa, paged mode (incl. right-to-left), font and theme settings for novels; the chapter is kept in the page URL; page glow for manga.
• "Read N of M" progress, "Continue" from where you stopped; "New chapters" count on the icon when a new chapter is out.
• Your own sources: describe a site that isn't on the list with CSS selectors (search, chapters, pages) and read it in the reader; share the description with others.

HIKKA CATALOGUE AND LISTS
• Badges on cards: "▶ N new" episodes and chapters, "Episode N in X days".
• Ukrainian posters on cards and title pages (the "UA" button switches back to Hikka's original).

SYNC
• Sign in with Hikka (OAuth): read chapters and watched episodes update your Hikka list.
• Progress and settings sync across your devices via browser sync. The extension has no server of its own; nothing is sent to the developer.

PLEASE NOTE
• Hikka Plus is unofficial and not affiliated with the Hikka team.
• Content is shown from the source sites as they serve it; site protections are not bypassed — such sites are offered as links only. Players are their owners' iframes and may show their own ads.
• Works alongside Hikka Features and Hikka Forge.

The interface is in Ukrainian.

Privacy policy: https://github.com/M0npet/hikka-plus/blob/main/PRIVACY.md
Source code: https://github.com/M0npet/hikka-plus
Bugs and suggestions: https://github.com/M0npet/hikka-plus/issues
```

## Вкладка Privacy practices

**Single purpose description:**
```
Hikka Plus adds anime watching and manga/light-novel reading to the title pages of hikka.io (a Ukrainian anime and manga tracker): it embeds Ukrainian-dub players and a chapter list with an overlay reader into the page, shows related badges on Hikka's catalogue cards, and keeps the user's watch/read progress in sync with their Hikka list.
```

**Permission justification** (по полю на кожен дозвіл; поле з'являється лише для дозволів, що є в маніфесті):

- `storage`
```
Stores the user's settings, reading/watching progress, title-to-source links, cached chapter counts and the Hikka sign-in token locally (storage.local), and syncs progress and settings across the user's devices (storage.sync). Nothing is sent to the developer.
```
- `alarms`
```
Schedules two optional background checks every 3 hours: "New dub episodes" (asks api.mikai.me whether the dub team the user watches has released a new episode) and "New chapters" (asks the linked Ukrainian manga/novel site for its newest chapter number). The result is shown as a count on the toolbar icon. Both can be turned off in the settings.
```
- `notifications` (optional — у маніфесті `optional_permissions`, поле може не з'явитися)
```
Optional, never requested at install. Asked only when the user turns on system notifications for new dub episodes or new chapters; clicking a notification opens the title on hikka.io.
```
- Host permissions
```
hikka.io: the content script embeds the player, chapter list, reader and card badges into hikka.io pages. api.hikka.io: reads the opened title's public data and the airing schedule and, only after the user signs in with Hikka, updates their read/watch counter. Ukrainian manga/novel sites (api.zenko.online, manga.in.ua, baka.in.ua, data/search.api.honey-manga.com.ua, uamanga.com, back.animesvit.com, dgmanga.app, runi.ink, api.smakolykytl.site, novel.org.ua, fan-vers.com, www.wattpad.com; for link search only: mangra.app, faust-web.com, mangarama.com.ua, manga.valsky.org): search the opened title and load its chapter list, cover and the chapter the user opens. api.mikai.me, animeon.club: list of Ukrainian dubs, episodes and Ukrainian posters. api.aniskip.com: opening/ending times. animefillerlist.com: filler/canon episode types. A small content script runs inside the Ashdi, Moon and Fenix player iframes only when the extension embedded them, to read the player's opening/ending marks and progress and a 32×18 px frame for the ambient glow; that data stays on the device. Requests go only to this fixed list of hosts and without the sites' cookies.
```
- Optional host permissions `http://*/*`, `https://*/*`
```
Optional, never requested at install; each time only one origin is requested, after a click. Used by two user-initiated features: (1) the experimental "device lighting" (off by default): when the user adds a Philips Ambilight TV, WLED controller, Philips Hue bridge or Razer Chroma on their local network, the extension asks for permission for that one address and sends it the colours of the video edges; (2) user-defined reading sources: the user describes a manga/novel website with its address and CSS selectors (plain data, no code) in the settings; the extension asks for permission for that one site and then loads its search results, chapter list and chapter pages for the reader, without cookies. Both addresses are typed by the user, so they cannot be listed in the manifest.
```

**Are you using remote code?** — **No, I am not using remote code.**
(Плеєри Ashdi/Moon/Fenix і свої плеєри користувача — звичайні iframe; `hikka-bridge.js` — файл із самого пакета; віддалено вантажимо лише дані JSON/HTML, не код. Свої джерела — лише CSS-селектори, які йдуть у querySelectorAll, нічого не виконується.)

**Data usage — що позначити** (як у `PRIVACY.md` і в декларації Firefox):

| Категорія | Позначити | Чому |
|---|---|---|
| Personally identifiable information | ні | ім'я, пошту не читаємо й не передаємо (нік Hikka лише для свого списку «Дивлюсь», лишається на пристрої й іде тільки на api.hikka.io) |
| Health / Financial / Personal communications / Location | ні | — |
| **Authentication information** | **так** | токен доступу Hikka (OAuth), зберігається локально, йде лише на api.hikka.io |
| **Web history** | **так** | назва/ID тайтлу, відкритого на hikka.io, іде джерелам, Mikai, AnimeON, AniSkip, AnimeFillerList |
| User activity | ні | кліки, клавіші, прокрутку не записуємо й не передаємо |
| **Website content** | **так** | читаємо дані сторінки Hikka й кадр відео (для підсвітки; кольори країв ідуть лише на пристрої підсвітки, які користувач додав сам) |

Три сертифікати внизу — **поставити всі** (не продаємо дані; не використовуємо поза єдиною метою;
не для кредитоспроможності).

**Privacy policy URL:** `https://github.com/M0npet/hikka-plus/blob/main/PRIVACY.md`

## Вкладка Distribution
- Payments: Free. Visibility: **Public** (або спершу Unlisted — сторінка лише за посиланням). Regions: усі.

## Вкладка Test instructions (для рецензента)
```
No account is needed. Open https://hikka.io and any anime page with Ukrainian dubs (e.g. https://hikka.io/anime/sousou-no-frieren-ad4e3e) — the "Перегляд" (Watch) block with the player appears between the description and the characters. Open any manga or light-novel page — the "Розділи" (Chapters) block and the "Читати" (Read) button appear. Settings: click the extension icon. Hikka sign-in (OAuth) is optional and only needed for list sync. The interface is in Ukrainian.
```

## Кроки (MK, один раз)
1. https://chrome.google.com/webstore/devconsole → увійти Google-акаунтом, з яким буде пов'язане розширення
   (Google радить окрему пошту) → прийняти умови → **реєстраційний внесок $5** (разово).
2. Account: ім'я розробника **M0npet**, підтвердити контактну пошту; статус **Non-trader** (не продаєте товари/послуги —
   розширення безкоштовне); у Google-акаунті має бути ввімкнена двоетапна перевірка.
3. **New item** → завантажити `hikka-plus-0.7.1-chrome.zip` із релізу v0.7.1.
4. Заповнити вкладки за цим файлом (Store listing uk + Add language → English, Privacy practices, Distribution,
   Test instructions) → **Submit for review**. Перевірка — зазвичай від кількох днів до кількох тижнів.
5. Після публікації — надіслати Claude адресу сторінки (з ID розширення): кнопка «Встановити для Chrome» у README
   і за бажанням — автопублікація нових тегів у CWS з CI (потрібні OAuth-клієнт і refresh token — Claude розпише).
