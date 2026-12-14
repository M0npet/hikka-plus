/*
 * E2E масштабу манґи на комп'ютері (pinch-zoom.ts):
 * посторінково — Ctrl + колесо збільшує сторінку (плашка «N %», сам hikka.io не масштабується), точка під курсором
 * лишається на місці, перетягування мишею зсуває сторінку й не гортає її, клік по зоні гортає й збільшену, «0» — назад
 * до 100 %, Ctrl + колесо вниз — теж;
 * посторінково — звичайне колесо: висока сторінка спершу прокручується, біля краю колесо вгору збільшує, вниз біля
 * нижнього краю — назад до 100 %; вимикач «Масштаб коліщатком» вертає звичайну прокрутку;
 * стрічка — Ctrl + колесо збільшує, клавіша «+» / «−», клік по зоні прокручує й збільшену, плашка — 100 %;
 * телефон, посторінково — свій щипок (сам hikka.io не збільшується), збільшену сторінку свайп не гортає, а тап по
 * краю гортає, подвійний тап посередині — 100 %, після цього свайп знову гортає.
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
    viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  if (!context.serviceWorkers().length) await context.waitForEvent('serviceworker');
});
test.afterAll(async () => {
  await context?.close();
});

const reader = () => page.locator('hikka-plus-reader');
const scroll = () => reader().locator('.hp-reader__scroll');
const pill = () => reader().locator('.hp-zoompill');

const ctrlWheel = async (x: number, y: number, dy: number, times = 1) => {
  await page.mouse.move(x, y);
  await page.keyboard.down('Control');
  for (let i = 0; i < times; i++) {
    await page.mouse.wheel(0, dy);
    await page.waitForTimeout(40);
  }
  await page.keyboard.up('Control');
};

const open = async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/manga/${MANGA}`);
  const btn = page.locator('hikka-plus-read-button .hp-read');
  await expect(btn).toBeEnabled({ timeout: 20_000 });
  await btn.click();
};

test('посторінково: Ctrl + колесо збільшує біля курсора, тягнемо мишею, «0» — 100 %', async () => {
  await open();
  const img = reader().locator('.hp-page img');
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await expect(reader().locator('.hp-pagenum')).toHaveText('1 / 3');
  const w0 = (await img.boundingBox())!.width;
  await ctrlWheel(700, 450, -100, 3);
  await expect(pill()).toBeVisible();
  // Поки збільшена сторінка вужча за екран, вона по центру; далі точка під курсором тримається по обох осях.
  const b = (await img.boundingBox())!;
  expect(b.width).toBeGreaterThan(1400);
  const x = 900;
  const y = 300;
  const fx = (x - b.x) / b.width;
  const fy = (y - b.y) / b.height;
  await ctrlWheel(x, y, -100, 2);
  const pct = Number((await pill().textContent())!.replace(/\D/g, ''));
  expect(pct).toBeGreaterThan(300);
  const b1 = (await img.boundingBox())!;
  expect(b1.width).toBeGreaterThan(b.width * 1.2);
  expect(Math.abs(b1.x + b1.width * fx - x)).toBeLessThan(4);
  expect(Math.abs(b1.y + b1.height * fy - y)).toBeLessThan(4);
  // Сам hikka.io не масштабувався.
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);

  // Перетягування: сторінка зсувається, клік після нього не гортає й не ховає панелі.
  const bars = () =>
    reader()
      .locator('.hp-reader')
      .evaluate((el) => el.classList.contains('hp-bars-hidden'));
  const hidden = await bars();
  const before = await scroll().evaluate((el) => [el.scrollLeft, el.scrollTop]);
  await page.mouse.move(700, 450);
  await page.mouse.down();
  await page.mouse.move(600, 350, { steps: 6 });
  await page.mouse.up();
  const after = await scroll().evaluate((el) => [el.scrollLeft, el.scrollTop]);
  expect(after[0]! - before[0]!).toBeGreaterThan(50);
  expect(after[1]! - before[1]!).toBeGreaterThan(50);
  await expect(reader().locator('.hp-pagenum')).toHaveText('1 / 3');
  await page.waitForTimeout(200);
  expect(await bars()).toBe(hidden);

  // Зони гортання працюють і на збільшеній сторінці (зони — по екрану); наступна сторінка лишається збільшеною.
  await page.mouse.click(1370, 450);
  await expect(reader().locator('.hp-pagenum')).toHaveText('2 / 3');
  await expect(pill()).toBeVisible();
  await expect.poll(async () => (await img.boundingBox())!.width).toBeGreaterThan(w0 * 1.5);

  await page.keyboard.press('0');
  await expect(pill()).toHaveCount(0);
  await expect.poll(async () => Math.round((await img.boundingBox())!.width)).toBe(Math.round(w0));

  // Ctrl + колесо вниз повертає до 100 % (менше не буває).
  await ctrlWheel(700, 450, -100, 2);
  await expect(pill()).toBeVisible();
  await ctrlWheel(700, 450, 100, 6);
  await expect(pill()).toHaveCount(0);
  await page.close();
});

test('посторінково: звичайне колесо масштабує, коли прокручувати нікуди; вимикач', async () => {
  const sw = context.serviceWorkers()[0]!;
  const wheel = async (dy: number, times = 1) => {
    await page.mouse.move(700, 450);
    for (let i = 0; i < times; i++) {
      await page.mouse.wheel(0, dy);
      await page.waitForTimeout(60);
    }
  };
  const top = () => scroll().evaluate((el) => el.scrollTop);
  await open();
  const img = reader().locator('.hp-page img');
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  // Перший тест лишив прогрес на іншій сторінці — колесо сторінку не гортає, тож вона та сама до кінця.
  const pg0 = await reader().locator('.hp-pagenum').textContent();
  // Сторінка 800×1200 за шириною вища за екран — колесо вниз спершу прокручує, а не масштабує.
  expect(await scroll().evaluate((el) => el.scrollHeight > el.clientHeight + 50)).toBe(true);
  await wheel(100);
  await expect.poll(top).toBeGreaterThan(0);
  await expect(pill()).toHaveCount(0);
  // Згори прокручувати вгору нікуди — колесо вгору збільшує.
  await wheel(-100, 4);
  await expect.poll(top).toBe(0);
  await wheel(-100, 2);
  await expect(pill()).toBeVisible();
  expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);
  // Збільшену колесо вниз прокручує до низу, а там повертає до 100 %.
  await wheel(100, 40);
  await expect(pill()).toHaveCount(0);
  await expect(reader().locator('.hp-pagenum')).toHaveText(pg0!);
  await page.close();

  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { wheelZoom: false } } }));
  await open();
  const img2 = reader().locator('.hp-page img');
  await expect.poll(() => img2.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await wheel(-100, 3);
  await page.waitForTimeout(200);
  await expect(pill()).toHaveCount(0);
  await ctrlWheel(700, 450, -100, 2);
  await expect(pill()).toBeVisible();
  await page.close();
  await sw.evaluate(() => chrome.storage.local.remove('hp:settings'));
});

test('стрічка: Ctrl + колесо, «+» / «−», плашка — 100 %', async () => {
  const sw = context.serviceWorkers()[0]!;
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:settings': { manga: { modeManga: 'vertical' } } }));
  await open();
  const pg = reader().locator('.hp-strip__pg').first();
  await expect(pg).toBeVisible({ timeout: 15_000 });
  const w0 = (await pg.boundingBox())!.width;
  await ctrlWheel(700, 450, -100, 3);
  await expect(scroll()).toHaveClass(/hp-reader__scroll--zoomed/);
  const w1 = (await pg.boundingBox())!.width;
  expect(w1).toBeGreaterThan(w0 * 1.3);
  await page.keyboard.press('+');
  await expect.poll(async () => (await pg.boundingBox())!.width).toBeGreaterThan(w1 * 1.1);
  await page.keyboard.press('-');
  await expect.poll(async () => Math.round((await pg.boundingBox())!.width)).toBe(Math.round(w1));
  // Клік по нижній зоні збільшеної стрічки прокручує вниз, як і без масштабу.
  const top0 = await scroll().evaluate((el) => el.scrollTop);
  await page.mouse.click(700, 720);
  await expect.poll(() => scroll().evaluate((el) => el.scrollTop)).toBeGreaterThan(top0 + 200);
  await pill().click();
  await expect(scroll()).not.toHaveClass(/hp-reader__scroll--zoomed/);
  await expect.poll(async () => Math.round((await pg.boundingBox())!.width)).toBe(Math.round(w0));
  // Підказка в налаштуваннях читалки — для миші.
  await reader().getByRole('button', { name: 'Налаштування', exact: true }).dispatchEvent('click');
  const help = reader().locator('[data-help]');
  await expect(help).toHaveAttribute('data-help', 'mouse');
  await expect(help).toContainText('Ctrl + коліщатко');
});

test.describe('телефон', () => {
  let phone: BrowserContext;
  test.beforeAll(async () => {
    phone = await chromium.launchPersistentContext('', {
      executablePath: process.env.HP_CHROME || undefined,
      channel: process.env.HP_CHROME ? undefined : 'chromium',
      headless: true,
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    });
    await installMock(phone);
    if (!phone.serviceWorkers().length) await phone.waitForEvent('serviceworker');
  });
  test.afterAll(async () => {
    await phone?.close();
  });

  const touch = async (cdp: CDPSession, type: string, pts: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
  const pinch = async (cdp: CDPSession, cx: number, cy: number, d0: number, d1: number) => {
    const pts = (d: number) => [
      { x: cx - d / 2, y: cy },
      { x: cx + d / 2, y: cy },
    ];
    await touch(cdp, 'touchStart', pts(d0));
    for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', pts(d0 + ((d1 - d0) * i) / 8));
    await touch(cdp, 'touchEnd', []);
  };
  const swipe = async (cdp: CDPSession, x0: number, x1: number, y: number) => {
    await touch(cdp, 'touchStart', [{ x: x0, y }]);
    for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [{ x: x0 + ((x1 - x0) * i) / 6, y }]);
    await touch(cdp, 'touchEnd', []);
  };

  test('посторінково: щипок збільшує, свайп не гортає, тап по краю гортає, подвійний тап — 100 %', async () => {
    page = await phone.newPage();
    await page.goto(`https://hikka.io/manga/${MANGA}`);
    const btn = page.locator('hikka-plus-read-button .hp-read');
    await expect(btn).toBeEnabled({ timeout: 20_000 });
    await btn.tap();
    const img = reader().locator('.hp-page img');
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await expect(reader().locator('.hp-pagenum')).toHaveText('1 / 3');
    const w0 = (await img.boundingBox())!.width;
    const cdp = await phone.newCDPSession(page);
    await pinch(cdp, 195, 420, 80, 260);
    await expect(pill()).toBeVisible();
    expect((await img.boundingBox())!.width).toBeGreaterThan(w0 * 2);
    expect(await page.evaluate(() => window.visualViewport?.scale ?? 1)).toBe(1);

    await page.waitForTimeout(400);
    await swipe(cdp, 320, 60, 420);
    await page.waitForTimeout(300);
    await expect(reader().locator('.hp-pagenum')).toHaveText('1 / 3');

    // Тап по правому краю збільшеної сторінки гортає, масштаб лишається.
    await page.waitForTimeout(400);
    await page.touchscreen.tap(375, 420);
    await expect(reader().locator('.hp-pagenum')).toHaveText('2 / 3');
    await expect(pill()).toBeVisible();

    await page.waitForTimeout(400);
    await page.touchscreen.tap(195, 420);
    await page.waitForTimeout(120);
    await page.touchscreen.tap(195, 420);
    await expect(pill()).toHaveCount(0);

    await page.waitForTimeout(400);
    await swipe(cdp, 320, 60, 420);
    await expect(reader().locator('.hp-pagenum')).toHaveText('3 / 3');

    // Підказка в налаштуваннях читалки — жести, без Ctrl.
    await reader().getByRole('button', { name: 'Налаштування', exact: true }).dispatchEvent('click');
    const help = reader().locator('[data-help]');
    await expect(help).toHaveAttribute('data-help', 'touch');
    await expect(help).toContainText('два пальці');
  });
});
