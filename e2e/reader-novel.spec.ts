/*
 * E2E місця в ранобе (Zenko, текст): прокрутили розділ до середини — позиція зберігається;
 * «Продовжити» (і після перезавантаження сторінки) повертає до того самого абзацу, а не на початок.
 * Дочитаний до кінця розділ — прочитаний, «Продовжити» веде на наступний.
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { NOVEL, NOVEL_PARAS, installMock } from './mock';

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
const scroll = () => reader().locator('.hp-reader__scroll');
const hash = () => new URL(page.url()).hash;
const readBtn = () => page.locator('hikka-plus-read-button .hp-read');
/** Збережений прогрес розділу (ключ — номер розділу). */
const saved = (key: string) =>
  sw.evaluate(
    async ([slug, k]) => {
      const v = await chrome.storage.local.get(`hp:progress2:novel:${slug}`);
      const p = v[`hp:progress2:novel:${slug}`] as { chapters: Record<string, { read: boolean; pos: number }> };
      return p?.chapters?.[k] ?? null;
    },
    [NOVEL, key] as const,
  );
/** Прокрутити так, щоб верх абзацу `n` був біля верху екрана. */
const scrollToPara = (n: number) =>
  scroll().evaluate((el, i) => {
    const p = el.querySelector<HTMLElement>(`[data-p="${i}"]`);
    if (!p) return false;
    el.scrollTop += p.getBoundingClientRect().top - el.getBoundingClientRect().top;
    el.dispatchEvent(new Event('scroll'));
    return true;
  }, n);
/** Відстань верху абзацу `n` від верху екрана читалки. */
const paraTop = (n: number) =>
  scroll().evaluate((el, i) => {
    const p = el.querySelector<HTMLElement>(`[data-p="${i}"]`);
    return p ? p.getBoundingClientRect().top - el.getBoundingClientRect().top : null;
  }, n);

const MID = Math.floor(NOVEL_PARAS / 2);

async function openFromButton(text: RegExp) {
  await expect(readBtn()).toBeEnabled({ timeout: 20_000 });
  await expect(readBtn()).toContainText(text);
  await readBtn().click();
  await expect(reader().locator('[data-p]')).toHaveCount(NOVEL_PARAS, { timeout: 15_000 });
}

test('ранобе: прокрутили до середини — «Продовжити» повертає до того самого абзацу', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/novel/${NOVEL}`);
  await openFromButton(/Читати/);
  expect(hash()).toBe('#read=zenko%3A500');
  await expect.poll(() => scrollToPara(MID)).toBe(true);
  // Позиція записується із затримкою після прокрутки.
  await expect.poll(async () => (await saved('1'))?.pos ?? 0, { timeout: 5_000 }).toBeGreaterThan(0.3);
  const pos = (await saved('1'))!;
  expect(pos.read).toBe(false);
  expect(pos.pos).toBeLessThan(0.7);

  await page.keyboard.press('Escape');
  await expect(reader()).toHaveCount(0);
  await openFromButton(/Продовжити/);
  await expect.poll(hash).toBe('#read=zenko%3A500');
  await expect.poll(async () => Math.abs((await paraTop(MID)) ?? 1e9), { timeout: 5_000 }).toBeLessThan(60);
});

test('ранобе: місце те саме після перезавантаження сторінки', async () => {
  await page.goto(`https://hikka.io/novel/${NOVEL}`);
  await expect(reader()).toHaveCount(0);
  await openFromButton(/Продовжити/);
  await expect.poll(async () => Math.abs((await paraTop(MID)) ?? 1e9), { timeout: 5_000 }).toBeLessThan(60);
});

test('ранобе: дочитали до кінця — розділ прочитаний, «Продовжити» веде на розділ 2', async () => {
  await scroll().evaluate((el) => {
    el.scrollTop = el.scrollHeight;
    el.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(async () => (await saved('1'))?.read, { timeout: 5_000 }).toBe(true);
  await page.keyboard.press('Escape');
  await expect(reader()).toHaveCount(0);
  await openFromButton(/Продовжити/);
  await expect.poll(hash).toBe('#read=zenko%3A501');
  // Новий розділ — з початку.
  await expect.poll(async () => (await paraTop(0)) ?? -1e9).toBeGreaterThan(-5);
});
