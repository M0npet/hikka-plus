/*
 * E2E масштабу щипком у стрічці манґи (src/features/reader/pinch-zoom.ts): телефон, манґа «вертикально»,
 * два пальці розводимо (CDP Input.dispatchTouchEvent) → стрічка збільшена; подвійний тап — знову 1×.
 */
import { chromium, expect, test, type BrowserContext, type CDPSession, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { MANGA, installMock } from './mock';

const EXT = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));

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
