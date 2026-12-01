/*
 * E2E: браузер стирає дані hikka.io при закритті (LibreWolf тощо, MK 2026-12-01) — src/core/data-wipe.ts.
 * Мітка `hikka-plus:alive` у localStorage hikka.io зникла, хоча ставили (`hp:siteSeen`) → плашка з кроками;
 * «Готово» ховає; мітка з минулого сеансу пережила перезапуск → попередження знімається саме.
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
});

test.afterAll(async () => {
  await context?.close();
});

const wipe = () => sw.evaluate(() => chrome.storage.local.get('hp:wipe').then((r) => r['hp:wipe'] ?? null));

test('перший захід — мітка ставиться, попередження немає', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('hikka-plus:alive'))).not.toBeNull();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:siteSeen').then((r) => r['hp:siteSeen'])))
    .toBe(true);
  await page.waitForTimeout(800);
  await expect(page.locator('hikka-plus-news .hp-wipe')).toHaveCount(0);
  expect(await wipe()).toBeNull();
  await page.close();
});

test('дані hikka.io стерто — плашка з кроками, «Готово» ховає', async () => {
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  // Імітуємо закриття браузера з очищенням: мітки сайту немає, а розширення пам'ятає, що ставило.
  await page.evaluate(() => localStorage.removeItem('hikka-plus:alive'));
  await page.reload();
  const toast = page.locator('hikka-plus-news .hp-wipe');
  await expect(toast).toContainText('Браузер видаляє дані hikka.io при закритті', { timeout: 20_000 });
  await expect(toast).toContainText('[*.]hikka.io');
  await expect.poll(wipe).toMatchObject({ site: 1 });
  await toast.getByRole('button', { name: 'Готово' }).click();
  await expect(toast).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.locator('hikka-plus-news .hp-wipe')).toHaveCount(0);
  await page.close();
});

test('вікно по іконці: та сама картка', async () => {
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:wipe': { site: 1, at: Date.now() } }));
  const id = new URL(sw.url()).host;
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const card = popup.locator('.hp-news-card.hp-wipe');
  await expect(card).toContainText('Браузер видаляє дані hikka.io');
  await card.getByRole('button', { name: 'Готово' }).click();
  await expect(card).toHaveCount(0);
  await popup.close();
});

test('мітка пережила перезапуск (виняток додали) — попередження знімається', async () => {
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:wipe': { site: 1, at: Date.now() }, 'hp:alive': { s: 222 } }));
  const page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await page.evaluate(() => localStorage.setItem('hikka-plus:alive', '111'));
  await page.reload();
  await expect.poll(wipe).toBeNull();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('hikka-plus:alive'))).toBe('222');
  await page.close();
});
