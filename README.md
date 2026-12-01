<div align="center">

<img src=".github/assets/banner.webp" alt="Hikka Plus — плеєр аніме й читалка манґи та ранобе прямо на hikka.io" width="100%">

<br>

[![Версія](https://img.shields.io/github/v/release/M0npet/hikka-plus?style=flat-square&color=d93b8c&label=%D0%B2%D0%B5%D1%80%D1%81%D1%96%D1%8F)](https://github.com/M0npet/hikka-plus/releases)
[![Збірка](https://img.shields.io/github/actions/workflow/status/M0npet/hikka-plus/build.yml?branch=main&style=flat-square&label=%D0%B7%D0%B1%D1%96%D1%80%D0%BA%D0%B0)](https://github.com/M0npet/hikka-plus/actions/workflows/build.yml)
[![Firefox Add-ons](https://img.shields.io/amo/v/hikka-plus?style=flat-square&logo=firefoxbrowser&logoColor=white&color=FF7139&label=Firefox%20Add-ons)](https://addons.mozilla.org/uk/firefox/addon/hikka-plus/)
[![Користувачі](https://img.shields.io/amo/users/hikka-plus?style=flat-square&color=FF7139&label=%D0%BA%D0%BE%D1%80%D0%B8%D1%81%D1%82%D1%83%D0%B2%D0%B0%D1%87%D1%96)](https://addons.mozilla.org/uk/firefox/addon/hikka-plus/)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/amddioopgpkbdmelpfjjbemgcdbbgmic?style=flat-square&logo=googlechrome&logoColor=white&color=4285F4&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/hikka-plus/amddioopgpkbdmelpfjjbemgcdbbgmic)
[![Користувачі Chrome](https://img.shields.io/chrome-web-store/users/amddioopgpkbdmelpfjjbemgcdbbgmic?style=flat-square&color=4285F4&label=%D0%BA%D0%BE%D1%80%D0%B8%D1%81%D1%82%D1%83%D0%B2%D0%B0%D1%87%D1%96)](https://chromewebstore.google.com/detail/hikka-plus/amddioopgpkbdmelpfjjbemgcdbbgmic)
[![Ліцензія MIT](https://img.shields.io/badge/%D0%BB%D1%96%D1%86%D0%B5%D0%BD%D0%B7%D1%96%D1%8F-MIT-3a3a44?style=flat-square)](LICENSE)

**Неофіційне розширення для [hikka.io](https://hikka.io)** — плеєр аніме з українськими озвучками<br>
та читалка манґи, манхви й ранобе, вбудовані прямо в сторінку тайтлу й оформлені в стилі сайту.

**[➕ Встановити для Firefox](https://addons.mozilla.org/uk/firefox/addon/hikka-plus/)** · **[➕ Встановити для Chrome](https://chromewebstore.google.com/detail/hikka-plus/amddioopgpkbdmelpfjjbemgcdbbgmic)** · [Встановлення](#-встановлення) · [Можливості](#-можливості) · [Скріншоти](#-як-це-виглядає) · [Джерела](#-джерела) · [Приватність](PRIVACY.md) · [Повідомити про помилку](https://github.com/M0npet/hikka-plus/issues)

</div>

> [!NOTE]
> Hikka Plus не пов'язане з командою Hikka. Контент береться лише з українських сайтів-джерел,
> їхній захист розширення не обходить. Власного сервера немає — нічого не надсилається розробнику.

<p align="center">
  <img src=".github/assets/screenshots/01-player.webp" alt="Блок «Перегляд» на сторінці аніме: плеєр, озвучка, серії, український постер" width="100%">
</p>

## ✨ Можливості

<table>
<tr>
<td width="50%" valign="top">

### 🎬 Аніме — блок «Перегляд»

- Плеєри українських озвучок **прямо на сторінці аніме**, між «Опис» і «Головні персонажі»
- Команди й серії з **Mikai** та **AnimeON**; плеєри Ashdi, Moon, Fenix
- **«Ширше»** на всю сітку, на ширину вікна або на весь екран — без перезавантаження плеєра
- **Мітки опенінгу й ендингу**, кнопка «Пропустити», автопропуск
- **«Вимкнути світло»** і **підсвітка навколо плеєра** з кольорів кадру
- Серія зараховується в список Hikka з початку ендингу
- Плашка **«▶ N нових»** на картках; у віконці картки — переглянуто, **коли наступна серія** і **«Продовжити»** з того місця; те саме — у трекері «Дивлюсь» на головній
- **Нові серії у вашій озвучці** — число на іконці й сповіщення (Mikai, раз на 3 год) — і «+N в озвучці» у трекері «Дивлюсь» на головній
- **Свій плеєр** — кнопка «+ Свій плеєр»: посилання на серії з будь-якого сайту, шаблон з `{ep}` або канал / гілка Telegram (кнопкою «Дивитись у Telegram»); шаблон сайту для всіх аніме — у налаштуваннях (`{mal_id}`, `{slug}`, `{ep}`…)

</td>
<td width="50%" valign="top">

### 📖 Манґа, манхва, ранобе — читалка

- Блок **«Розділи»** на сторінці тайтлу: джерела, команди перекладу, томи, пошук
- **Читалка поверх сайту** — розділ в адресі, «Назад» і посилання працюють
- Манґа: стрічка або посторінково, справа наліво, **підсвітка** навколо сторінок
- Ранобе: теми, шрифт, розмір, інтервал, ширина
- **Прогрес** за номером розділу — не губиться при зміні джерела
- Лічильник у списку Hikka оновлюється сам
- Плашки **«▶ N нових розділів»** на картках «Читаю»; у віконці картки — прочитано і **«Продовжити»** в читалці; «Продовжити» — і в трекері «Читаю» на головній

</td>
</tr>
</table>

**А ще:** синхронізація прогресу й налаштувань між пристроями (через синхронізацію браузера), сенсорні екрани й Firefox на Android,
кольори й шрифт — з теми Hikka, не заважає Hikka Features і Hikka Forge.

<details>
<summary><b>Усі можливості докладно</b></summary>

#### Аніме

- Сітка серій з позначками переглянутого (лічильник Hikka), перемикання команд і плеєрів, сенсорні екрани.
- «Ширше» на всю ширину сітки; у «Ширше» — «Розмір плеєра»: на всю ширину вікна або на всю висоту екрана; «На весь екран».
- Серія зараховується з початку ендингу (мітки плеєра → AniSkip з перевіркою → приблизно до ендингу: 10 % тривалості до кінця, не більше 2:30); за бажанням — лічильник у списку Hikka.
- Кнопки блоку (налаштування, «Вимкнути світло», «Ширше», розмір, повний екран) — панеллю поверх плеєра справа вгорі; з'являються, коли рухаєте мишею, і ховаються разом із курсором.
- Зліва вгорі поверх плеєра — «◀ Серія N ▶» і вибір озвучки: можна гортати серії й міняти команду навіть у повному екрані; клік на «Серія N» — меню серій по 24 на сторінку (‹ ›, PgUp/PgDn). Назви серій — з Hikka (у меню, під плеєром, на «Наступна серія»); мова назв — як у вашому профілі Hikka.
- На ендингу — кнопка «Наступна серія» поверх плеєра в стилі самого плеєра — Moon, Fenix, Ashdi (за бажанням з відліком 5 с); у плеєрі клавіші **S** — пропустити опенінг/ендинг, **N** — наступна серія. На останній серії — «Наступний сезон» (з франшизи Hikka), у віконці картки переглянутого тайтлу — теж.
- Мітки OP/ED: смужка під плеєром (мітки самого плеєра — Moon, Fenix; інакше приблизні з AniSkip), кнопка «Пропустити», автопропуск.
- Підсвітка навколо плеєра з країв кадру (вимикач, прозорість, яскравість).
- Експериментально: підсвітка пристроїв від відео — Philips Ambilight TV, WLED, Philips Hue, Razer Chroma (за замовчуванням вимкнено).

#### Манґа, манхва, ранобе

- Кнопка **«Читати / Продовжити»** у лівій колонці сторінки тайтлу (під «Додати у список»).
- Перемикач джерел з кількістю розділів на кожному, вибір команди перекладу, пошук за номером, сортування, томи.
- Смужка «прочитано N з M», у кожного розділу — кружечок стану (клік — позначити вручну); «Продовжити» відкриває там, де зупинився.
- Автопідбір тайтлу на джерелах (за посиланням із Hikka, MAL або за назвами, зокрема транслітом японської назви за Коваленком) + ручна прив'язка.
- Ранобе — тема (як Hikka / темна / сепія / світла), шрифт, розмір, інтервал, ширина, відступи, вирівнювання.
- Манґа — стрічка або посторінково, напрям (у т. ч. справа наліво), вписування, ширина, відступи, яскравість, якість, зони кліку.
- Смужка прогресу розділу, місце в кожному розділі запам'ятовується, автопозначка «прочитано», клавіші ← → / F / Esc, повний екран;
  наступний розділ — тієї ж команди.
- **Синхронізація з Hikka** (вхід через OAuth): прочитані розділи оновлюють лічильник у списку Hikka.

</details>

## 📸 Як це виглядає

<table>
<tr>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/02-player-wide.webp" alt="Плеєр «Ширше»" width="100%"><br>
<b>Плеєр «Ширше»</b><br><sub>Серія, озвучка й плеєр — панелями поверх відео, «Пропустити опенінг»</sub>
</td>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/03-player-glow-settings.webp" alt="Підсвітка й налаштування плеєра" width="100%"><br>
<b>Підсвітка й налаштування плеєра</b><br><sub>Кольори кадру навколо плеєра, мітки OP/ED на полосі, автоперехід</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/04-player-window.webp" alt="Плеєр на всю ширину вікна" width="100%"><br>
<b>Плеєр на всю ширину вікна</b><br><sub>«Розмір плеєра» — як на Mikai, без перезавантаження</sub>
</td>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/05-player-screen.webp" alt="Плеєр на весь екран вікна" width="100%"><br>
<b>Плеєр на весь екран вікна</b><br><sub>Керування й панелі лишаються поверх відео</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/06-manga-chapters.webp" alt="Розділи на сторінці манґи" width="100%"><br>
<b>Розділи на сторінці манґи</b><br><sub>Джерела, прогрес, синхронізація з Hikka — у стилі сайту</sub>
</td>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/07-reader-manga-glow.webp" alt="Читалка з підсвіткою" width="100%"><br>
<b>Читалка з підсвіткою</b><br><sub>Розворот сторінок, кольори м'яко розходяться по фону</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/08-reader-manhwa-settings.webp" alt="Стрічка для манхви" width="100%"><br>
<b>Стрічка для манхви</b><br><sub>Зони кліку, ширина, яскравість, безкінечна стрічка</sub>
</td>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/09-reader-novel-settings.webp" alt="Читалка ранобе" width="100%"><br>
<b>Читалка ранобе</b><br><sub>Тема, шрифт, розмір, інтервал, ширина тексту</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/10-list-badges.webp" alt="Плашки й українські постери в списку" width="100%"><br>
<b>Плашки й українські постери в списку</b><br><sub>«▶ N нових» серій на картках «Дивлюсь», кнопка «UA» — постер з Mikai</sub>
</td>
<td width="50%" valign="top" align="center">
<img src=".github/assets/screenshots/11-popup-settings.webp" alt="Вікно розширення" width="100%"><br>
<b>Вікно розширення</b><br><sub>Налаштування по кліку на іконку; нові серії в озвучках — перевірка раз на 3 год</sub>
</td>
</tr>
</table>

## 📚 Джерела

Лише українські сайти. Якщо сайт захищає свою читалку — даємо посилання на нього, а не обходимо захист.

| | Сайти |
|---|---|
| **Манґа й манхва** | Zenko · Manga.in.ua · Honey Manga · UAManga · DGManga · Animesvit |
| **Ранобе** | Бака · Смаколики · Runi · NovelHub · FanVers · Wattpad (лише українською) |
| **Аніме** | Mikai · AnimeON (плеєри Ashdi, Moon, Fenix) |
| **Посиланням** | Mangra · FAUST · Mangarama · Dengeki |
| **Свої** | будь-який сайт: манґа/манхва/ранобе — описом CSS-селекторами (налаштування → «Джерела» → «Свої джерела», можна поділитися JSON); аніме — «+ Свій плеєр» |

## 📦 Встановлення

| Браузер | Як встановити |
|---|---|
| <img src="https://img.shields.io/badge/-Firefox-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white" alt="Firefox"> | **[Встановити з addons.mozilla.org](https://addons.mozilla.org/uk/firefox/addon/hikka-plus/)** — оновлюється сам. Firefox 140+, Android 142+. |
| <img src="https://img.shields.io/badge/-Chrome-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome"> | **[Встановити з Chrome Web Store](https://chromewebstore.google.com/detail/hikka-plus/amddioopgpkbdmelpfjjbemgcdbbgmic)** — оновлюється сам. Також Brave, Edge, Opera, Vivaldi та інші браузери на Chromium. |

Після встановлення відкрийте будь-яке аніме чи манґу на [hikka.io](https://hikka.io) — блоки з'являться самі.
Налаштування — по іконці розширення.

## 🔒 Приватність

Розширення не має власного сервера й нічого не надсилає розробнику: ні аналітики, ні реклами.
Що й куди йде (джерела, Mikai, AniSkip, Hikka після входу) — у [PRIVACY.md](PRIVACY.md).

## 🛠️ Розробка

Потрібні Node.js 22 і npm. Стек: [WXT](https://wxt.dev) · TypeScript · Preact (`preact/compat`) · MV3 для Chrome, MV2 для Firefox.

```bash
git clone https://github.com/M0npet/hikka-plus.git
cd hikka-plus
npm install
npm run dev:firefox   # відкриє Firefox із розширенням (або: npm run dev — Chrome)
```

<details>
<summary><b>Збірка, змінні оточення</b></summary>

```bash
npm run build:firefox   # .output/firefox-mv2
npm run build           # .output/chrome-mv3
npm run zip:firefox && npm run zip   # архіви для магазинів
npm run compile         # перевірка типів
```

Клієнт OAuth Hikka необов'язковий: без змінних `WXT_HIKKA_CLIENT_REFERENCE` / `WXT_HIKKA_CLIENT_SECRET`
(файл `.env.local` або змінні оточення) розширення збирається й працює, лише без синхронізації з Hikka.

Тимчасово встановити зібране:

- **Firefox:** `about:debugging#/runtime/this-firefox` → «Тимчасово завантажити доповнення…» → `.output/firefox-mv2/manifest.json`.
- **Chrome:** `chrome://extensions` → «Режим розробника» → «Завантажити розпаковане» → `.output/chrome-mv3`.

</details>

<details>
<summary><b>Як додати джерело</b></summary>

1. Реалізуй `ReadSource` (`src/sources/types.ts`) у новому файлі, як `src/sources/zenko.ts`.
2. Додай його в `SOURCES` у `src/sources/registry.ts`.
3. Додай API-хост у `src/core/hosts.ts` (звідти будуються дозволи маніфесту).

</details>

<details>
<summary><b>Релізи</b></summary>

Збирає GitHub Actions (`.github/workflows/build.yml`):

- кожен пуш у `main` — перевірка типів і zip-архіви в артефактах запуску (вкладка **Actions**);
- тег `vX.Y.Z` — реліз у **Releases** з архівами для Firefox, Chrome і вихідним кодом (для AMO);
  якщо в секретах репо є `AMO_API_KEY` / `AMO_API_SECRET` (addons.mozilla.org → Developer Hub →
  Manage API Keys), Firefox-версія ще й іде в AMO — канал у файлі `store/amo/channel`:
  `unlisted` (підпис, `.xpi` у реліз), `listed` (нова версія на сторінку AMO; `.xpi` у реліз, якщо AMO встиг перевірити)
  або `web` (CI не підписує — версію завантажують у формі AMO). Тексти сторінки AMO й нотатки рецензенту — `store/amo/`;
  якщо є `CWS_SA_KEY` (JSON-ключ сервісного акаунта Google, доданого в Chrome Web Store Developer Dashboard → Account)
  і `CWS_PUBLISHER_ID`, `…-chrome.zip` іде в Chrome Web Store на перевірку (`scripts/cws-publish.mjs`).

```bash
npm version patch --no-git-tag-version   # або minor / major — оновить package.json
git commit -am "v$(node -p "require('./package.json').version")"
git tag "v$(node -p "require('./package.json').version")"
git push && git push --tags
```

Банер README — `.github/assets/banner.html` (знімок 1280×400 @2x у `banner.webp`); рамка скріншотів — `.github/assets/screenshots/frame.html` (скріншот 1280×800 → 1440×972).

</details>

### Для рецензентів AMO (source code)

Ubuntu 24.04 / Windows 11, Node.js 22, npm 10:

```bash
npm ci
npm run build-for-amo   # = wxt build -b firefox; результат — .output/firefox-mv2 (той самий код, що в підписаному .xpi)
```

Збирає [WXT](https://wxt.dev) (Vite + Rollup); сторонній код — лише npm-залежності з `package-lock.json`.

## 👥 Автори

- **[M0npet](https://github.com/M0npet)** — автор і розробник.
- Claude (Anthropic) — допомога з кодом.

Знайшли помилку чи маєте ідею — [Issues](https://github.com/M0npet/hikka-plus/issues).

## 📄 Ліцензія

[MIT](LICENSE)
