/*
 * E2E стрічки манґи на телефоні (манґа «вертикально»):
 * масштаб щипком (pinch-zoom.ts) — два пальці через CDP Input.dispatchTouchEvent → збільшено, подвійний тап — 1×;
 * автопрокрутка (auto-scroll.ts) — стрічка їде сама, «Пауза» — стоїть.
 */
import { chromium, expect, test, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;

test.beforeAll(async () => {
  context = await chromium.launchPersistentContext('', {
    executablePath: process.env.HP_CHROME || undefined,
    channel: process.env.HP_CHROME ? undefined : 'chromium',
    headless: true,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  const sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { modeManga: 'vertical' } } }));
});
test.afterAll(async () => {
  await context?.close();
});

const pinch = async (cdp: CDPSession, cx: number, cy: number, d0: number, d1: number) => {
  const pts = (d: number) => [
    { x: cx - d / 2, y: cy, id: 0 },
    { x: cx + d / 2, y: cy, id: 1 },
  ];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(d0) });
  for (let i = 1; i <= 8; i++)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(d0 + ((d1 - d0) * i) / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};

test('стрічка манґи: щипок збільшує, подвійний тап — 1×', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toBeEnabled({ timeout: 20_000 });
  await btn.tap();
  const reader = page.locator('hikka-plus-reader');
  const scroll = reader.locator('.hp-reader__scroll');
  await expect(scroll).toHaveClass(/hp-reader__scroll--touch/, { timeout: 15_000 });
  await expect(reader.locator('.hp-strip__pg').first()).toBeVisible({ timeout: 15_000 });
  const b = (await scroll.boundingBox())!;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const cdp = await context.newCDPSession(page);
  await pinch(cdp, cx, cy, 80, 240);
  await expect(scroll).toHaveClass(/hp-reader__scroll--zoomed/);
  await page.waitForTimeout(400);
  await page.touchscreen.tap(cx, cy);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(cx, cy);
  await expect(scroll).not.toHaveClass(/hp-reader__scroll--zoomed/);
});

test('стрічка манґи: автопрокрутка їде, «Пауза» — стоїть', async () => {
  const reader = page.locator('hikka-plus-reader');
  const scroll = reader.locator('.hp-reader__scroll');
  const top = () => scroll.evaluate((el) => el.scrollTop);
  // Після щипка панелі могли сховатися (прокрутка ховає) — тап по центру їх повертає.
  const b = (await scroll.boundingBox())!;
  if (await reader.locator('.hp-reader').evaluate((el) => el.classList.contains('hp-bars-hidden'))) {
    await page.waitForTimeout(400);
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  }
  await expect(reader.locator('.hp-reader')).not.toHaveClass(/hp-bars-hidden/);
  await reader.locator('nav.hp-bar--bottom').getByRole('button', { name: 'Автопрокрутка' }).tap({ timeout: 5_000 });
  const t0 = await top();
  await expect.poll(top, { timeout: 5_000 }).toBeGreaterThan(t0 + 20);
  // Дотик під час автопрокрутки — пауза.
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await expect(reader.locator('.hp-auto').getByRole('button', { name: 'Продовжити' })).toBeVisible();
  await page.waitForTimeout(300); // останній кадр до зупинки
  const t1 = await top();
  await page.waitForTimeout(800);
  expect(await top()).toBe(t1);
});
