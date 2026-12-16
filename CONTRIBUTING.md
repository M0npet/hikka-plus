# Як долучитися до Hikka Plus

Дякуємо, що зазирнули! Hikka Plus — неофіційне розширення для [hikka.io](https://hikka.io): плеєр, читалка й дрібниці,
вбудовані просто в сайт і в його стилі. Тут — усе, що треба, щоб зібрати проєкт, щось змінити й не зламати.

Помилки й ідеї — в [Issues](https://github.com/M0npet/hikka-plus/issues). Перед великою зміною краще спершу коротко
описати задум в issue: деякі речі свідомо не робимо (див. «Правила проєкту»).

## Швидкий старт

Потрібні Node.js 22 і npm.

```bash
git clone https://github.com/M0npet/hikka-plus.git
cd hikka-plus
npm ci
npm run dev:firefox   # Firefox із розширенням і перезавантаженням на льоту (npm run dev — Chrome)
```

Збірка без dev-сервера: `npm run build:firefox` → `.output/firefox-mv2`, `npm run build` → `.output/chrome-mv3`.
Як тимчасово встановити зібране — у розділі «Розробка» [README](README.md).

Вхід у Hikka (OAuth) необов'язковий: без `WXT_HIKKA_CLIENT_REFERENCE` / `WXT_HIKKA_CLIENT_SECRET` розширення працює,
лише без синхронізації списку з Hikka.

## Стек

- [WXT](https://wxt.dev) 0.21 (Vite) + TypeScript. Chrome — Manifest V3, Firefox — Manifest V2.
- Інтерфейс пишемо як під React 19 (типи `@types/react`), але в збірці його підміняє **Preact** через `preact/compat`
  (alias у `wxt.config.ts`) — так content script удвічі менший. Тож лише API, які є в compat: хуки, `createRoot`,
  `useId`, `useSyncExternalStore`.
- Тести — Playwright (E2E, справжнє розширення в Chromium, мережа замокана).

## Команди

| Команда                                    | Що робить                                         |
| ------------------------------------------ | ------------------------------------------------- |
| `npm run dev` / `dev:firefox`              | dev-сервер із браузером                           |
| `npm run build` / `build:firefox`          | збірка в `.output/`                               |
| `npm run compile`                          | перевірка типів (`tsc --noEmit`)                  |
| `npm run lint`                             | ESLint                                            |
| `npm run format` / `format:check`          | Prettier: виправити / лише перевірити             |
| `npm run e2e`                              | збірка Chrome + усі E2E-тести                     |
| `npm run perf`                             | замір продуктивності: з розширенням і без (мок)   |
| `npm run textures`                         | перезібрати растр текстур `public/tex/` (іній…)   |
| `npm run zip` / `zip:firefox`              | архіви для магазинів                              |

### Перед комітом

```bash
npm run format && npm run lint && npm run compile && npm run build && npm run build:firefox
npm run e2e
```

CI (`.github/workflows/build.yml`) на кожен пуш перевіряє типи, лінтер, форматування й гоняє E2E — зелений CI
обов'язковий.

### E2E

```bash
npx playwright install chromium   # один раз
npm run e2e                       # або свій Chrome: HP_CHROME=/usr/bin/google-chrome npm run e2e
```

Тести — `e2e/*.spec.ts`, підміна відповідей Hikka, Mikai і джерел — `e2e/mock.ts`. Нова поведінка — новий тест поруч
із схожими. Звіти й трейси падінь — у `.output/e2e/`.

## Код-стайл

- **Prettier** (`.prettierrc.json`: 120 символів, одинарні лапки, коми в кінці) і **ESLint** (`eslint.config.js`:
  typescript-eslint + react-hooks). Не сперечаємося про формат — просто `npm run format`.
- Масове переформатування — окремим комітом, і його хеш — у `.git-blame-ignore-revs`
  (`git config blame.ignoreRevsFile .git-blame-ignore-revs`, щоб `git blame` його пропускав).
- Лінтер без попереджень (`--max-warnings 0`, CI падає). `react-hooks/exhaustive-deps`: стабільний `ref` чи сеттер, що
  прийшов параметром, — просто в залежності. Якщо ефект має спрацьовувати лише на певні зміни, а решту значень брати
  свіжими, — ці значення через `ref` (`xRef.current = …` під час рендеру); нових `eslint-disable` не додавати.
- **Коментарі — українською і лише «чому так»**, не «що робить рядок». Без дат рішень, імен і цитат з обговорень —
  історія живе в комітах. Дата доречна лише як «перевірено YYYY-MM-DD» біля поведінки чужого сайту чи API.
- **Тексти інтерфейсу — українською.** У текстах для користувачів не згадуємо інші розширення.
- Спільні дрібниці UI (`cx`, кнопки, поля) — з `src/ui/kit.tsx`, не дублювати.

## Структура

```
entrypoints/
  background.ts            фон: запити до сайтів за allowlist (src/core/hosts.ts), OAuth, будильники
  content/                 content script hikka.io: монтування блоків, style.css
  hikka-bridge.ts          скрипт у контексті сторінки: зв'язок із кешем запитів самої Hikka
  player-frame.content.ts  скрипт у фреймі плеєра (Ashdi, Moon, Fenix), частини — src/frame/
  popup/, options/         вікно налаштувань (по іконці / вкладкою)
src/
  core/      мережа (net.ts), сховище (store.ts), синхронізація, OAuth Hikka, «Що нового», dom-watch.ts
  sources/   джерела читання (ReadSource) і автопідбір (match.ts)
  features/  сторінка тайтлу манґи/ранобе: блок «Розділи», стан тайтлу, читалка (reader/), сповіщення
  watch/     плеєр аніме: блок «Перегляд», команди, мітки OP/ED, «Наступна серія», нові серії в озвучках
  frame/     модулі скрипту у фреймі плеєра (підсвітка, мітки на смузі, клавіші, курсор)
  cards/     плашки й українські постери на картках
  lights/    підсвітка пристроїв від відео (експериментально)
  settings/  вікно налаштувань: оболонка app.tsx + бічне меню nav.tsx, розділи — sections/ (один файл на розділ)
  ui/        спільні компоненти й іконки
e2e/         Playwright-тести й мок мережі
store/       тексти й нотатки для AMO / Chrome Web Store
scripts/     допоміжні скрипти CI (публікація в Chrome Web Store)
```

Докладна карта модулів і їхніх тонкощів — у [CLAUDE.md](CLAUDE.md) (нотатки, якими користується і людина, і ШІ-помічник).

## Правила проєкту

Це не примхи — від них залежить, чи пропустять розширення магазини і чи не зламає воно сайт та інші розширення.

1. **Усе вбудовано в сайт і в його стилі.** Блоки — на сторінці тайтлу, читалка — оверлей поверх сайту.
2. **Не заважати сайту й іншим розширенням** (Hikka Features, Hikka Forge): лише свій Shadow DOM з тегами
   `hikka-plus-*`, класи `hp-*`, чужий DOM не змінюємо, клавіші перехоплюємо лише у відкритій читалці.
3. **Один `MutationObserver` на весь content script** — `src/core/dom-watch.ts` (`onBodyMutations`). Нових
   спостерігачів і слухачів на весь документ не додаємо.
4. **Без власного сервера.** Віддалено можна оновлювати лише дані (JSON), не код — так вимагають AMO і Chrome Web Store.
5. **Джерела читання — тільки українські.** Захист сайтів (токени, nonce, Referer) не обходимо: такі сайти — лише
   посиланням (`src/sources/links.ts`).
6. **Неофіційне.** Не видаємо себе за Hikka; код фронтенду Hikka (AGPL) не копіюємо.
7. **Приватність.** Запити з фону — `credentials: 'omit'`. Змінюєте, які дані куди йдуть, — оновіть `PRIVACY.md`,
   `data_collection_permissions` у `wxt.config.ts` і нотатки рецензенту в `store/amo/`.
8. **SPA.** Зміну сторінки перевіряйте за `location.pathname` ідемпотентно: подія `wxt:locationchange` приходить
   до оновлення адреси.

## Як додати джерело читання

1. Реалізуйте `ReadSource` (`src/sources/types.ts`) у новому файлі — зразок `src/sources/zenko.ts`.
2. Додайте його в `SOURCES` у `src/sources/registry.ts`.
3. Додайте API-хост у `src/core/hosts.ts` (звідти будуються дозволи маніфесту).
4. Тест — у `e2e/sources.spec.ts`, відповіді сайту — у `e2e/mock.ts`.

Лише українські сайти без обходу захисту (правило 5).

## Коміти й релізи

- Повідомлення коміту — коротко, що й навіщо (`feat(watch): …`, `fix(reader): …`, `docs: …`).
- Нова версія для користувачів — запис **нагору** `CHANGELOG` у `src/core/whats-new.ts`, інакше після оновлення
  «Що нового» нічого не покаже.
- Релізи робить автор: `npm version X --no-git-tag-version`, тег `vX.Y.Z` → CI збирає, публікує реліз і відправляє
  в AMO та Chrome Web Store. Номер, що вже пішов в AMO, удруге не використовується.
