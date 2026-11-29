/*
 * E2E «Що нового» (MK 2026-11-29): після оновлення — плашка на hikka.io (одна, до «×») і картка у вікні по іконці
 * (до «Зрозуміло»). Оновлення імітуємо записом, який робить фон на runtime.onInstalled (noteUpdate).
 */
import { chromium, expect, test, type BrowserContext, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let sw: Worker;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:whatsNew': { from: '0.6.1', to: '0.7.0', seen: false } }));
});

test.afterAll(async () => {
  await context?.close();
});

const state = () => sw.evaluate(() => chrome.storage.local.get('hp:whatsNew').then((r) => r['hp:whatsNew']));

test('hikka.io: плашка «оновлено до 0.7.0» і «×» — більше не показується', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  const toast = page.locator('hikka-plus-news .hp-news-toast');
  await expect(toast).toContainText('Hikka Plus оновлено до 0.7.0', { timeout: 20_000 });
  await expect(toast.locator('li')).toHaveCount(3);
  await toast.getByRole('button', { name: 'Закрити' }).click();
  await expect(toast).toHaveCount(0);
  await expect.poll(state).toMatchObject({ toast: true, seen: false });
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.locator('hikka-plus-news .hp-news-toast')).toHaveCount(0);
  await page.close();
});

test('вікно по іконці: картка «що нового» до «Зрозуміло»', async () => {
  const id = new URL(sw.url()).host;
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const card = popup.locator('.hp-news-card');
  await expect(card).toContainText('Оновлено до 0.7.0');
  await expect(card).toContainText('Свій плеєр');
  await card.getByRole('button', { name: 'Зрозуміло' }).click();
  await expect(card).toHaveCount(0);
  await expect.poll(state).toMatchObject({ seen: true });
  await popup.close();
});
