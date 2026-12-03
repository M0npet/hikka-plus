/*
 * E2E «Українською» (каталог VOC-ALL, src/voc/): блок під плеєром, спершу «В процесі», перші 3 + «Показати ще»,
 * назва команди з релізу (`n`), серії «N/всього» з Hikka, посилання на реліз на github.io; Толока (`tl`) — окреме
 * посилання в рядку, кілька роздач — меню «Толока ×N»; файл каталогу тягнемо
 * один раз (далі — зі сховища); тайтлу в каталозі немає — блоку немає; вимикач у «Плеєр» ховає блок.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { LONG, SLUG, hits, installMock, mockState } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
const FILE = 'GET drbryanman.github.io/VOC-ALL/data/fallback/hikka_tiny.json';

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let sw: Worker;

/** Запити до файлу до цієї спеки (лічильник мока спільний для всіх спек; інші бачили 404). */
let before = 0;

const rel = (id: number, t: number[], s: string, extra: Record<string, unknown> = {}) => ({ id, t, s, ...extra });

test.beforeAll(async () => {
  before = hits.get(FILE) ?? 0;
  mockState.voc = {
    v: 1,
    at: '2026-12-03T20:14:16',
    teams: {
      '1': ['Перша команда', null],
      '2': ['Друга команда', null],
      '3': ['Третя', null],
      '4': ['Довідник', null],
    },
    anime: {
      [SLUG]: {
        id: 900,
        r: [
          rel(11, [1], 'Завершено', {
            e: '2',
            d: 1,
            w: ['ТҐ', 'Толока'],
            tor: 2,
            tl: ['https://toloka.to/t111', 'https://toloka.to/t112', 'https://evil.example/t1'],
            u: '2026-04-21',
          }),
          rel(12, [2], 'В процесі', { e: '1', d: 1, vc: 5, w: ['ТҐ', 'Толока'], tl: ['https://toloka.to/t700618'] }),
          rel(13, [3], 'Закинуто', { e: '1', d: 1 }),
          rel(14, [4], 'Завершено', { n: 'Назва з релізу', es: '2', sb: 1, w: ['Анітюб'], u: '2026-01-01' }),
          // Битий запис: без статусу — пропускаємо.
          { id: 15, t: [1] },
          // Посилання не https — відкидаємо.
          rel(16, [1], 'Завершено', { site: 'javascript:alert(1)', u: '2025-01-01' }),
        ],
      },
    },
  };
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
});
test.afterAll(async () => {
  mockState.voc = null;
  await context?.close();
});

const voc = () => page.locator('hikka-plus-voc .hp-voc');
const rows = () => voc().locator('.hp-voc__row');

test('«Українською»: під плеєром, «В процесі» першим, 3 рядки + «Показати ще»', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect(voc()).toBeVisible({ timeout: 20_000 });
  // Одразу після блоку «Перегляд».
  expect(
    await page.evaluate(() => document.querySelector('hikka-plus-watch')?.nextElementSibling?.tagName.toLowerCase()),
  ).toBe('hikka-plus-voc');
  await expect(voc().locator('.hp-header__count')).toHaveText('5');
  await expect(rows()).toHaveCount(3);
  await expect(rows().first()).toContainText('Друга команда');
  await expect(rows().first()).toContainText('В процесі');
  // Серії — з кількістю з Hikka (у моку 2).
  await expect(rows().first()).toContainText('озвучка 1/2');
  await expect(rows().first().locator('.hp-voc__main')).toHaveAttribute(
    'href',
    'https://drbryanman.github.io/VOC-ALL/#/release/12',
  );
  // Одна роздача — окреме посилання «Толока» поруч, не всередині посилання на реліз; у сірому рядку її вже немає.
  const tl = rows().first().locator('a.hp-voc__tl');
  await expect(tl).toHaveText('Толока');
  await expect(tl).toHaveAttribute('href', 'https://toloka.to/t700618');
  expect(await rows().first().locator('.hp-voc__main a').count()).toBe(0);
  await expect(rows().first().locator('.hp-voc__sub')).not.toContainText('Толока');

  await voc().getByRole('button', { name: 'Показати ще 2' }).click();
  await expect(rows()).toHaveCount(5);
  // Закинуте — у кінці; назва команди — як у релізі.
  await expect(rows().last()).toContainText('Закинуто');
  await expect(voc()).toContainText('Назва з релізу');
  await expect(voc()).not.toContainText('Довідник');
  // Кілька роздач — меню; лише посилання toloka.to.
  const done = rows().filter({ hasText: 'Перша команда' }).first();
  await expect(done.locator('.hp-voc__sub')).toContainText('ТҐ');
  await expect(done.locator('.hp-voc__sub')).not.toContainText('Толока');
  await context.route('https://toloka.to/**', (r) => r.fulfill({ contentType: 'text/html', body: 'ok' }));
  const popup = context.waitForEvent('page');
  await done.getByRole('button', { name: 'Толока ×2' }).click();
  const items = done.getByRole('menuitem');
  await expect(items).toHaveCount(2);
  await items.nth(1).click();
  const tab = await popup;
  await expect.poll(() => tab.url()).toBe('https://toloka.to/t112');
  await tab.close();
  await expect(voc().locator('.hp-voc__tl')).toHaveCount(2);
  // Посилання лише https: `javascript:` ніде не з'являється.
  expect(await voc().locator('a[href^="javascript"]').count()).toBe(0);
  await voc().getByRole('button', { name: 'Згорнути' }).click();
  await expect(rows()).toHaveCount(3);
});

test('файл каталогу — один раз; тайтлу в каталозі немає — блоку немає', async () => {
  await page.goto(`https://hikka.io/anime/${LONG}`);
  await expect(page.locator('hikka-plus-watch .hp-section').first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(800);
  await expect(voc()).toHaveCount(0);
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect(voc()).toBeVisible({ timeout: 20_000 });
  expect((hits.get(FILE) ?? 0) - before).toBe(1);
});

test('вимикач «Українською» у «Плеєр» ховає блок', async () => {
  await sw.evaluate(async () => {
    const cur = ((await chrome.storage.local.get('hp:watchPrefs'))['hp:watchPrefs'] ?? {}) as object;
    await chrome.storage.local.set({ 'hp:watchPrefs': { ...cur, voc: false } });
  });
  await expect(voc()).toHaveCount(0, { timeout: 5_000 });
});
