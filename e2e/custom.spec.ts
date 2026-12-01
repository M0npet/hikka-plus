/*
 * E2E своїх джерел: свій плеєр аніме (кнопка «+ Свій плеєр», Telegram — кнопкою, шаблон із налаштувань)
 * і свій сайт манґи, описаний селекторами (пошук → розділи → сторінки в читалці).
 * Дозвіл на сайт (optional host permission) у headless Chrome дати не можна — у фоні підміняємо permissions.contains.
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { CUSTOM_CHAPTERS, CUSTOM_SITE, MANGA, NODUB, NODUB_EPS, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const SRC_ID = 'ctest1';

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(
    ([id, site]) => {
      // Дозвіл на сайт користувач дає кліком у налаштуваннях; тут — підміна (headless не показує діалог дозволу).
      const orig = chrome.permissions.contains.bind(chrome.permissions);
      chrome.permissions.contains = ((p: chrome.permissions.Permissions) =>
        p.origins?.every((o) => o.startsWith(site))
          ? Promise.resolve(true)
          : orig(p)) as typeof chrome.permissions.contains;
      return chrome.storage.local.set({
        'hp:custom': {
          u: 1,
          players: [{ id: 'ptpl', name: 'Мій сайт', url: 'https://player.example.com/mal/{mal_id}/{ep}' }],
          sources: [
            {
              id,
              name: 'Мій сайт манґи',
              kind: 'manga',
              format: 'webtoon',
              site,
              search: `${site}/search?q={q}`,
              item: '.res',
              itemTitle: 'a.t',
              itemCover: 'img@src',
              chapter: '.chs a',
              pages: '.reader img',
            },
          ],
        },
        // Своє джерело — найпріоритетніше (стане активним).
        'hp:sources': { off: [], order: [id], u: 1 },
      });
    },
    [SRC_ID, CUSTOM_SITE],
  );
});

test.afterAll(async () => {
  await context?.close();
});

const frame = () => page.locator('hikka-plus-watch iframe');

test('шаблон з налаштувань: плеєр за {mal_id}/{ep} у sandbox', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${NODUB}`);
  await expect(frame()).toHaveAttribute('src', 'https://player.example.com/mal/999/1', { timeout: 20_000 });
  await expect(frame()).toHaveAttribute('sandbox', /allow-scripts/);
  await expect(frame()).not.toHaveAttribute('sandbox', /allow-top-navigation|allow-popups/);
});

test('«+ Свій плеєр»: посилання на серії підряд — першими в «Озвучці»', async () => {
  const block = page.locator('hikka-plus-watch');
  await block.getByRole('button', { name: '+ Свій плеєр' }).click();
  await block.getByPlaceholder('Назва (команда озвучки)').fill('Моя команда');
  await block.locator('textarea').fill('https://player.example.com/a/1\nhttps://player.example.com/a/2');
  await block.getByRole('button', { name: 'Додати', exact: true }).click();
  // Запис у сховище асинхронний: перезавантаження раніше за нього губило плеєр (тест зрідка падав).
  const sw = context.serviceWorkers()[0]!;
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:titlePlayers').then((r) => !!r['hp:titlePlayers'])))
    .toBe(true);
  // Свій плеєр тайтлу — перший, тож при новому заході обирається він.
  await page.reload();
  await expect(frame()).toHaveAttribute('src', 'https://player.example.com/a/1', { timeout: 20_000 });
});

test('Telegram: одне посилання на канал — усі серії кнопкою «Дивитись у Telegram»', async () => {
  const sw = context.serviceWorkers()[0]!;
  await sw.evaluate(
    (slug) =>
      chrome.storage.local.set({
        'hp:titlePlayers': { [slug]: [{ id: 'ttg', name: 'Канал', lines: 'https://t.me/test_channel' }] },
      }),
    NODUB,
  );
  await page.reload();
  const open = page.locator('hikka-plus-watch a', { hasText: 'Дивитись у Telegram' });
  await expect(open).toHaveAttribute('href', 'https://t.me/test_channel', { timeout: 20_000 });
  await expect(frame()).toHaveCount(0);
  // Серій — стільки, скільки в тайтлу на Hikka.
  await expect(page.locator('hikka-plus-watch')).toContainText(`/ ${NODUB_EPS}`);
});

test('посилання на Ashdi — тим самим плеєром Ashdi (без sandbox), змішані — свій плеєр', async () => {
  const sw = context.serviceWorkers()[0]!;
  await sw.evaluate(
    (slug) =>
      chrome.storage.local.set({
        'hp:titlePlayers': {
          [slug]: [
            { id: 'tash', name: 'Команда на Ashdi', lines: 'https://ashdi.vip/vod/1001\nhttps://ashdi.vip/vod/1002' },
            { id: 'tmix', name: 'Змішані', lines: 'https://ashdi.vip/vod/2001\nhttps://player.example.com/x/2' },
          ],
        },
      }),
    NODUB,
  );
  await page.goto(`https://hikka.io/anime/${NODUB}`);
  await expect(frame()).toHaveAttribute('src', 'https://ashdi.vip/vod/1001', { timeout: 20_000 });
  await expect(frame()).not.toHaveAttribute('sandbox', /./);
  // Змішані посилання — свій плеєр: sandbox і на сторінці Ashdi.
  const team = page.locator('hikka-plus-watch [aria-label="Озвучка"]').first();
  await team.click();
  await page.locator('hikka-plus-watch [role=option]', { hasText: 'Змішані' }).click();
  await expect(frame()).toHaveAttribute('src', 'https://ashdi.vip/vod/2001', { timeout: 10_000 });
  await expect(frame()).toHaveAttribute('sandbox', /allow-scripts/);
});

test('свій сайт манґи: автопідбір пошуком, розділи й сторінки в читалці', async () => {
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const items = page.locator('hikka-plus-chapters [role=listitem]');
  await expect(items).toHaveCount(CUSTOM_CHAPTERS, { timeout: 20_000 });
  await expect(page.locator('hikka-plus-chapters')).toContainText('Мій сайт манґи');
  await page.locator('hikka-plus-read-button .hp-read').click();
  // Перша сторінка першого розділу (картинка з data-src, адреса — відносно сторінки розділу).
  const img = page.locator('hikka-plus-reader .hp-page img').first();
  await expect(img).toHaveAttribute('src', `${CUSTOM_SITE}/img/1-1.svg`, { timeout: 20_000 });
  await expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
});
