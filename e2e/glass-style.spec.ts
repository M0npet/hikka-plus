/*
 * Стиль скла (src/core/glass-style.ts): типово на не-Apple — акрил (є зерно --hp-noise, немає змінних скла
 * --hp-lq-*), «Скло Apple» вмикає --hp-lq-*, «Акрил» — прибирає; рядок «Стиль скла» у вікні налаштувань.
 * І віконце картки Hikka (src/cards/popup.ts): кнопку на постерах вимкнули — там є «Повернути кнопку на постери».
 */
import { chromium, expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { SLUG, installMock } from './mock';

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
    viewport: { width: 1300, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await installMock(context);
  sw = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
});

test.afterAll(async () => {
  await context?.close();
});

const rootVar = (name: string) =>
  page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

test('стиль скла: типово акрил, «Скло Apple» і назад', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await expect.poll(() => rootVar('--hp-noise'), { timeout: 10_000 }).toContain('/tex/noise.webp');
  expect(await rootVar('--hp-lq-pop-a')).toBe('');
  // Акрил — лінзи (два SVG-документи карт у кожному хості) ніде немає.
  await expect(page.locator('hikka-plus-watch .hp-watch')).toBeAttached({ timeout: 10_000 });
  await expect(page.locator('hikka-plus-watch filter#hp-lq')).toHaveCount(0);
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:glass': 'liquid' }));
  await expect.poll(() => rootVar('--hp-lq-pop-a')).toBe('58%');
  // Chromium: лінза по краю (SVG-фільтр у backdrop-filter) — і фільтр лежить у Shadow DOM наших блоків.
  expect(await rootVar('--hp-lq-refract')).toContain('url(#hp-lq)');
  await expect(page.locator('hikka-plus-watch filter#hp-lq')).toHaveCount(1, { timeout: 10_000 });
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:glass': 'acrylic' }));
  await expect.poll(() => rootVar('--hp-lq-refract')).toBe('');
  await expect.poll(() => rootVar('--hp-lq-pop-a')).toBe('');
  await expect(page.locator('hikka-plus-watch filter#hp-lq')).toHaveCount(0);
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:glass': 'auto' }));

  // У вікні налаштувань — рядок «Стиль скла»; вибір пишеться в сховище.
  const id = sw.url().split('/')[2];
  const opt = await context.newPage();
  await opt.goto(`chrome-extension://${id}/options.html#hikka`);
  const row = opt.locator('[data-k="Стиль скла"]');
  await expect(row).toBeVisible({ timeout: 10_000 });
  await row.getByRole('radio', { name: 'Скло Apple' }).click();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:glass').then((x) => x['hp:glass'])))
    .toBe('liquid');
  await expect.poll(() => rootVar('--hp-lq-pop-a')).toBe('58%');
  await opt.close();
  await sw.evaluate(() => chrome.storage.local.set({ 'hp:glass': 'auto' }));
});

test('віконце картки: вимкнена кнопка на постерах — «Повернути кнопку на постери»', async () => {
  await sw.evaluate(() =>
    chrome.storage.local.set({
      'hp:cards': { on: true, next: true, read: true, ua: false, pop: true, trk: true, btn: false },
    }),
  );
  // Розмітка як у hover card Hikka (Base UI): відкритий тригер-картка і віконце.
  await page.evaluate((slug) => {
    const d = document.createElement('div');
    d.innerHTML =
      `<div data-slot="hover-card-trigger" data-popup-open><a href="/anime/${slug}">Картка</a></div>` +
      `<div data-slot="hover-card-content" id="hc"><h3>Тайтл</h3></div>`;
    document.body.append(d);
  }, SLUG);
  const back = page.locator('#hc hikka-plus-pop .back');
  await expect(back).toHaveText('Повернути кнопку на постери', { timeout: 10_000 });
  await back.click();
  await expect
    .poll(() => sw.evaluate(() => chrome.storage.local.get('hp:cards').then((x) => x['hp:cards']?.btn)))
    .toBe(true);
  // Кнопку повернули — рядка більше немає.
  await expect(back).toHaveCount(0);
});

test('тема Hikka для вікна налаштувань: зберігається після зміни стилів сторінки', async () => {
  page = await context.newPage();
  await page.goto(`https://hikka.io/anime/${SLUG}`);
  await page.addStyleTag({ content: ':root { --background: oklch(20% 0 0); --primary: oklch(60% 0.2 340); }' });
  await expect
    .poll(
      () =>
        sw.evaluate(() => chrome.storage.local.get('hp:siteTheme').then((x) => x['hp:siteTheme']?.vars?.['--primary'])),
      { timeout: 10_000 },
    )
    .toBe('oklch(60% 0.2 340)');
  await page.close();
});
