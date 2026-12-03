/*
 * E2E підсвітки зон кліку в читалці манґи: при відкритті читалки її немає; зміна схеми зон чи
 * «Де працюють зони» — підсвітка на ~2 с поверх сторінки; «Вимкнено» — одразу ховається.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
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

const reader = () => page.locator('hikka-plus-reader');
const zones = () => reader().locator('.hp-zones');
/** Змінити налаштування манґи так, як це робить вікно налаштувань (через сховище). */
const setManga = (patch: Record<string, unknown>) =>
  sw.evaluate(async (p) => {
    const cur = ((await chrome.storage.local.get('hp:settings'))['hp:settings'] ?? {}) as {
      manga?: Record<string, unknown>;
    };
    await chrome.storage.local.set({ 'hp:settings': { ...cur, manga: { ...cur.manga, ...p } } });
  }, patch);

test('зони кліку: при відкритті не підсвічуються, після зміни схеми — на ~2 с', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toBeEnabled({ timeout: 20_000 });
  await btn.click();
  await expect(reader().locator('.hp-page img').first()).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(600);
  await expect(zones()).toHaveCount(0);

  await setManga({ tapScheme: 'lr' });
  await expect(zones()).toBeVisible({ timeout: 3_000 });
  // Підсвітка над сторінкою: не ширша за картинку («На сторінці»).
  const z = (await zones().boundingBox())!;
  const img = (await reader().locator('.hp-page img').first().boundingBox())!;
  expect(Math.abs(z.width - img.width)).toBeLessThan(3);
  await expect(zones()).toHaveCount(0, { timeout: 4_000 });

  await setManga({ clickArea: 'screen' });
  await expect(zones()).toBeVisible({ timeout: 3_000 });
  await setManga({ tapScheme: 'off' });
  await expect(zones()).toHaveCount(0, { timeout: 1_000 });
});
